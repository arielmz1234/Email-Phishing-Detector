import { domainToUnicode } from "node:url";
import { parse } from "tldts";
import BRANDS from "./data/brands.json" with { type: "json" };
import FREE_MAIL from "./data/freeMail.json" with { type: "json" };
import { brandIn, imitatedBrand, isRealSite, misspelledBrand, withoutDisguise, wordsOf } from "./imitatedBrand.js";

// "Claude Martin" is probably a person, and every WordPress site sends its emails as "WordPress".
const NOT_CLAIMS = ["chase", "claude", "norton", "schwab", "wordpress"];
// People also choose these as nicknames, like phantom22@gmail.com.
const NICKNAMES = [
  "apple", "discord", "exodus", "fortnite", "kraken", "ledger", "minecraft", "nintendo", "phantom",
  "playstation", "roblox", "slack", "stripe", "uber", "zoom",
];

export function checkSender({ senderName, senderAddress, senderCheck }) {
  if (!senderAddress) return [];

  const findings = checkForgery(senderAddress, senderCheck);
  // Real domains are at most 253 characters, so anything longer is cut.
  const rawDomain = senderAddress.split("@").at(-1).slice(-253);
  // Mailing lists add ".invalid" to some addresses, so that nobody answers them by mistake.
  const domain = (domainToUnicode(rawDomain) || rawDomain).replace(/\.invalid$/, "");
  const name = senderName.toLowerCase().slice(0, 200);

  // Companies write from their own address. These are free ones, like name.onmicrosoft.com.
  // service.gov.uk is shared too, but only by the government.
  const { isPrivate, publicSuffix } = parse(domain, { allowPrivateDomains: true });
  const isShared = domain.endsWith(".onmicrosoft.com") || (isPrivate && !/\.gov(\.|$)/.test("." + publicSuffix));
  if (isShared) {
    findings.push({
      type: "shared_sender",
      message: `Sender writes from ${domain}, a service where anyone can open an address`,
      details: [domain],
    });
  }

  const copied = imitatedBrand(domain);
  if (copied) {
    findings.push({
      type: "lookalike_sender",
      message: `Sender address ${senderAddress} imitates ${copied}`,
      details: [senderAddress, copied],
    });
  }

  const claimed = brandsNamedIn(name);
  // Anyone can open netflix.help@gmail.com, so there the part before the @ is also only a name.
  const isFree = isShared || FREE_MAIL.includes(domain);
  const claimedByAddress = isFree
    ? brandsNamedIn(senderAddress.slice(0, 200).split("@")[0]).filter((brand) => !NICKNAMES.includes(brand))
    : [];

  const domainBrand = isShared ? null : brandIn(wordsOf(domain));
  const isExpected = (brand) =>
    BRANDS[brand].some((real) => domain === real || domain.endsWith("." + real)) ||
    domain.endsWith("." + brand) || // only Microsoft has addresses that end with .microsoft
    (!isShared && isRealSite(domain) && domain.includes(brand)) ||
    // A copy was already reported above, and google.co.il may call itself Google.
    brand === domainBrand;

  const isFalse = (brand) => !isExpected(brand);
  if (claimed.some(isFalse) || claimedByAddress.some(isFalse)) {
    const shownName = claimed.some(isFalse) ? senderName : senderAddress.split("@")[0];
    findings.push({
      type: "false_name",
      message: `Sender is named "${shownName}" but writes from ${domain}`,
      details: [shownName, domain],
    });
  }

  return findings;
}

// The brands in a sender's name: PayPal, PaypaI Support, Bank of America, netfilx.
function brandsNamedIn(name) {
  const words = withoutDisguise(name).split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  // Names of up to three words are also joined: "bank of america" -> bankofamerica.
  const joined = words.flatMap((_, i) => [words.slice(i, i + 2).join(""), words.slice(i, i + 3).join("")]);
  // bet365 is found as written, and paypal2024 without its digits.
  const asWritten = [...name.split(/[^\p{L}\p{N}]+/u), ...name.split(/[^\p{L}]+/u)];
  const all = new Set([...asWritten, ...words, ...joined]);

  const brands = [...[...all].filter((word) => Object.hasOwn(BRANDS, word)), ...words.map(misspelledBrand).filter(Boolean)];
  return brands.filter((brand) => !NOT_CLAIMS.includes(brand));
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
