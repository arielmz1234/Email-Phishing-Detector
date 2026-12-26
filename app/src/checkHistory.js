import { addPoints, rate } from "./score.js";

// Runs after the other checks, because only this one needs the database.
export function addHistoryCheck(result, past) {
  const findings = addPoints({ history: checkHistory(past) });
  return { ...result, ...rate(findings, result.score), findings: [...result.findings, ...findings] };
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
