import { domainToUnicode } from "node:url";
import BRANDS from "./data/brands.json" with { type: "json" };

const LOOKALIKES = {
  0: "o", 1: "l", 3: "e", 5: "s", rn: "m", vv: "w",
  а: "a", е: "e", о: "o", р: "p", с: "c", і: "i", // Cyrillic letters
};

// Ordinary words that are one letter away from a brand.
const NORMAL_WORDS = ["cloud", "finance", "telephone", "unwind", "papal"];

export function checkSender({ senderName, senderAddress, senderCheck }) {
  if (!senderAddress) return [];

  const findings = checkForgery(senderAddress, senderCheck);
  // Real domains are at most 253 characters, so anything longer is cut.
  const rawDomain = senderAddress.split("@").at(-1).slice(-253);
  const domain = domainToUnicode(rawDomain) || rawDomain;
  const name = senderName.toLowerCase().slice(0, 200);

  for (const [brand, realDomains] of Object.entries(BRANDS)) {
    const isReal = realDomains.some((real) => domain === real || domain.endsWith("." + real));
    if (isReal) continue;

    if (imitates(domain, brand)) {
      findings.push({
        type: "lookalike_sender",
        message: `Sender address ${senderAddress} imitates ${brand}`,
        details: [senderAddress, brand],
      });
    } else if (name.split(/[^\p{L}\p{N}]+/u).includes(brand)) {
      findings.push({
        type: "false_name",
        message: `Sender is named "${senderName}" but writes from ${domain}`,
        details: [senderName, domain],
      });
    }
  }

  return findings;
}

function checkForgery(senderAddress, { spf, dkim, dmarc }) {
  if (dmarc === "fail") {
    return [{
      type: "forged_sender",
      message: `The mail provider says ${senderAddress} is probably forged (DMARC failed)`,
      details: [senderAddress],
    }];
  }

  const unproven = ["fail", "softfail"].includes(spf) && dkim !== "pass";
  if (dmarc !== "pass" && unproven) {
    return [{
      type: "unproven_sender",
      message: `The mail provider could not confirm that ${senderAddress} is real`,
      details: [senderAddress],
    }];
  }

  return [];
}

function imitates(domain, brand) {
  const plain = domain.replace(/rn|vv|[0135аеорсі]/g, (found) => LOOKALIKES[found]);

  return [domain, plain].some((version) =>
    version.split(/[.-]/).some((part) => {
      if (part === brand) return true;
      if (NORMAL_WORDS.includes(part)) return false;
      return brand.length >= 6 && (part.includes(brand) || almostSame(part, brand));
    })
  );
}

// True when one letter was changed, added, removed, or swapped with its neighbour.
function almostSame(a, b) {
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;

  const changed = a.slice(i + 1) === b.slice(i + 1);
  const added = a.slice(i + 1) === b.slice(i);
  const removed = a.slice(i) === b.slice(i + 1);
  const swapped =
    a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2);

  return changed || added || removed || swapped;
}
