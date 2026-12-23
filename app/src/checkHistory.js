import { addPoints, sumPoints, verdictFor } from "./score.js";

// The fifth check. It runs last, because it needs the database and the other four don't.
export function addHistoryCheck(result, past) {
  const findings = addPoints({ history: checkHistory(past) });
  const score = Math.min(result.score + sumPoints(findings), 100);

  return {
    ...result,
    score,
    verdict: verdictFor(score),
    findings: [...result.findings, ...findings],
  };
}

function checkHistory({ emailsFromSender, badSites }) {
  const findings = badSites.slice(0, 10).map((site) => ({
    type: "past_bad_site",
    message: `${site} was also in an earlier email you checked that was likely phishing`,
    details: [site],
  }));

  if (emailsFromSender > 0) {
    const emails = emailsFromSender === 1 ? "An earlier email" : `${emailsFromSender} earlier emails`;
    findings.push({
      type: "past_bad_sender",
      message: `${emails} you checked from this sender looked like phishing`,
      details: [emailsFromSender],
    });
  }

  return findings;
}
