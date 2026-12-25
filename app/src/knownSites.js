import { parse } from "tldts";
import BRANDS from "./data/brands.json" with { type: "json" };
import COMMON_SITES from "./data/commonSites.json" with { type: "json" };
import { sumPoints, addPoints, isLikelyPhishing, verdictFor } from "./score.js";

// About 128,000 phishing sites that are online right now, updated every day (destroylist, MIT).
const LIST =
  "https://raw.githubusercontent.com/phishdestroy/destroylist/main/rootlist/formats/primary_active/domains.txt";
const SIX_HOURS = 6 * 60 * 60 * 1000;
const HONEST = new Set([...Object.values(BRANDS).flat(), ...COMMON_SITES]);

// Keeps the list in memory and compares links with it here, so no address from an email is ever
// sent to anyone.
export function createKnownSites(log, url = LIST) {
  let sites = new Set();

  async function refresh() {
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(30_000) });
      if (!response.ok) throw new Error(`status ${response.status}`);
      const lines = (await response.text()).split("\n").map((line) => line.trim().toLowerCase());
      const names = lines.filter((line) => line && !line.startsWith("#") && !HONEST.has(line));
      if (names.length < 10_000) throw new Error("the list is too short");
      sites = new Set(names);
      log("info", "phishing sites updated", { sites: sites.size });
    } catch (error) {
      // The old list stays, and all the other checks work without it.
      log("warn", "phishing sites not updated", { reason: error.cause?.message ?? error.message });
    }
  }

  return {
    refresh,
    start() {
      refresh();
      setInterval(refresh, SIX_HOURS).unref();
    },
    find: (hosts) => hosts.filter((host) => withParents(host).some((name) => sites.has(name))),
  };
}

export function addKnownSiteCheck({ clues, ...result }, knownBadSites) {
  const findings = addPoints({
    links: knownBadSites.slice(0, 10).map((site) => ({
      type: "known_phishing_site",
      message: `Link goes to a known phishing site: ${site}`,
      details: [site],
    })),
  });
  const score = Math.min(result.score + sumPoints(findings), 100);

  return {
    ...result,
    score,
    verdict: verdictFor(score),
    findings: [...findings, ...result.findings],
    clues: { ...clues, wasPhishing: isLikelyPhishing(score) },
  };
}

// login.evil.example.com -> login.evil.example.com, evil.example.com, example.com
function withParents(host) {
  const owner = parse(host, { allowPrivateDomains: true }).domain ?? host;
  const names = [host];
  while (names.at(-1).length > owner.length) names.push(names.at(-1).slice(names.at(-1).indexOf(".") + 1));
  return names;
}
