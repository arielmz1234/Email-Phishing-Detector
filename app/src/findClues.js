import { createHash } from "node:crypto";
import { sameSite, siteOf } from "./checkLinks.js";
import { isLikelyPhishing } from "./score.js";
import BRANDS from "./data/brands.json" with { type: "json" };
import COMMON_SITES from "./data/commonSites.json" with { type: "json" };

const TRUSTED = [...Object.values(BRANDS).flat(), ...COMMON_SITES];

// Collects what the history needs in order to compare this email with others.
export function findClues(rawEmail, { links, senderAddress, senderCheck }, linkFindings, score) {
  const isSenderProven = senderCheck.dmarc === "pass";
  const sites = [...new Set(links.map(({ url }) => siteOf(url)).filter(Boolean))].slice(0, 100);
  const alreadyCaught = new Set(linkFindings.map(({ url }) => siteOf(url)));

  // Scam emails also link to honest sites, so never learn a well-known one. An unproven sender
  // may be a fake copy of an honest company, so its site isn't learned either.
  const honest = isSenderProven ? TRUSTED : [...TRUSTED, senderAddress.split("@").at(-1)];
  const isHonest = (site) => honest.some((name) => sameSite(site, name));

  const wasPhishing = isLikelyPhishing(score);
  return {
    // The same email always gives the same fingerprint, and the email can't be rebuilt from it.
    fingerprint: createHash("sha256").update(rawEmail.trim().replaceAll("\r\n", "\n")).digest("hex"),
    wasPhishing,
    isSenderProven,
    sites,
    newBadSites: wasPhishing
      ? sites.filter((site) => !alreadyCaught.has(site) && !isHonest(site))
      : [],
  };
}
