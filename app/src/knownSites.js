import { parse } from "tldts";
import { addPoints, isLikelyPhishing, rate } from "./score.js";
import { TRUSTED_SITES } from "./trustedSites.js";

// About 128,000 phishing sites that are online now (destroylist, MIT License).
const LIST =
  "https://raw.githubusercontent.com/phishdestroy/destroylist/main/rootlist/formats/primary_active/domains.txt";
const SIX_HOURS = 6 * 60 * 60 * 1000;

// Keeps the list in memory and compares links locally, so no address from an email is sent anywhere.
export function createKnownSites(log, url = LIST) {
  let sites = new Set();

  async function refresh() {
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(30_000) });
      if (!response.ok) throw new Error(`status ${response.status}`);
      const lines = (await response.text()).split("\n").map((line) => line.trim().toLowerCase());
      const names = lines.filter((line) => line && !line.startsWith("#") && !TRUSTED_SITES.has(line));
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
  const { score, verdict } = rate(findings, result.score);

  return {
    ...result,
    score,
    verdict,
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
