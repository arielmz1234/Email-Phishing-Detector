import { createHash } from "node:crypto";
import { sameSite, siteOf } from "./checkLinks.js";
import { isLikelyPhishing } from "./score.js";
import { TRUSTED_SITES } from "./trustedSites.js";

// Collects what the history needs in order to compare this email with others.
export function findClues(rawEmail, { links, senderAddress, senderCheck }, linkFindings, score) {
  const isSenderProven = senderCheck.dmarc === "pass";
  const sites = [...new Set(links.map(({ url }) => siteOf(url)).filter(Boolean))].slice(0, 100);
  const alreadyCaught = new Set(linkFindings.map(({ url }) => siteOf(url)));

  // Scam emails also link to honest sites, so well-known ones are never remembered as bad. Neither is
  // the site of an unproven sender, because the email may only pretend to come from there.
  const honest = [...TRUSTED_SITES, ...(isSenderProven ? [] : [senderAddress.split("@").at(-1)])];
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
