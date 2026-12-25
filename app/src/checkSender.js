import { domainToUnicode } from "node:url";
import { parse } from "tldts";
import BRANDS from "./data/brands.json" with { type: "json" };
import COMMON_SITES from "./data/commonSites.json" with { type: "json" };
import REAL_BRAND_SITES from "./data/realBrandSites.json" with { type: "json" };

// Honest sites with a brand in their name, like google.co.il: from the 100,000 most popular websites
// (the Tranco list), without known phishing sites, and checked by hand.
const REAL_SITES = [...Object.values(BRANDS).flat(), ...COMMON_SITES, ...REAL_BRAND_SITES];

const LOOKALIKES = {
  0: "o", 1: "l", 3: "e", 5: "s", rn: "m", vv: "w",
  а: "a", е: "e", о: "o", р: "p", с: "c", і: "i", // Cyrillic letters
};

// Ordinary words that are one letter away from a brand.
const NORMAL_WORDS = [
  "cloud", "gcloud", "mcloud", "pcloud", "qcloud", "scloud", "ucloud", "vcloud", "xcloud",
  "finance", "telephone", "unwind", "papal",
];

export function checkSender({ senderName, senderAddress, senderCheck }) {
  if (!senderAddress) return [];

  const findings = checkForgery(senderAddress, senderCheck);
  // Real domains are at most 253 characters, so anything longer is cut.
  const rawDomain = senderAddress.split("@").at(-1).slice(-253);
  const domain = domainToUnicode(rawDomain) || rawDomain;
  const name = senderName.toLowerCase().slice(0, 200);

  // Companies write from their own address. These are free ones, like name.onmicrosoft.com.
  const isShared = domain.endsWith(".onmicrosoft.com") || parse(domain, { allowPrivateDomains: true }).isPrivate;
  if (isShared) {
    findings.push({
      type: "shared_sender",
      message: `Sender writes from ${domain}, a service where anyone can open an address`,
      details: [domain],
    });
  }

  const copied = imitatedBrand(domain);
  const parts = partsOf(domain);
  if (copied) {
    findings.push({
      type: "lookalike_sender",
      message: `Sender address ${senderAddress} imitates ${copied}`,
      details: [senderAddress, copied],
    });
  }
  for (const [brand, realDomains] of Object.entries(BRANDS)) {
    // A copy was already reported above, and google.co.il may call itself Google.
    const isExpected = realDomains.some((real) => isPartOf(domain, real)) || (!isShared && imitates(parts, brand));
    if (!isExpected && name.split(/[^\p{L}\p{N}]+/u).includes(brand)) {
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

// Which brand does this website's name copy, if any?
export function imitatedBrand(domain) {
  const parts = partsOf(domain);
  const brand = Object.keys(BRANDS).find((name) => imitates(parts, name));
  return brand && !REAL_SITES.some((real) => isPartOf(domain, real)) ? brand : null;
}

const isPartOf = (domain, real) => domain === real || domain.endsWith("." + real);

// The words in a domain, as written and with imitating letters turned into the real ones.
function partsOf(domain) {
  const plain = domain.replace(/rn|vv|[0135аеорсі]/g, (found) => LOOKALIKES[found]);
  return [...new Set([...domain.split(/[.-]/), ...plain.split(/[.-]/)])];
}

function imitates(parts, brand) {
  return parts.some((part) => {
    if (part === brand) return true;
    if (NORMAL_WORDS.includes(part)) return false;
    return brand.length >= 6 && (part.includes(brand) || almostSame(part, brand));
  });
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
