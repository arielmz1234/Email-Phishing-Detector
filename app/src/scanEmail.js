import { parseEmail } from "./parseEmail.js";
import { checkSender } from "./checkSender.js";
import { checkLinks } from "./checkLinks.js";
import { checkWording } from "./checkWording.js";
import { checkAttachments } from "./checkAttachments.js";
import POINTS from "./data/points.json" with { type: "json" };

export async function scanEmail(rawEmail) {
  const email = await parseEmail(rawEmail);
  const provenSite =
    email.senderCheck.dmarc === "pass" ? email.senderAddress.split("@").at(-1) : null;

  const findings = [
    ...checkSender(email),
    ...checkLinks(email.links, provenSite),
    ...checkWording(email),
    ...checkAttachments(email.attachments),
  ];
  const score = calculateScore(findings);

  return {
    sender: email.senderAddress,
    subject: email.subject,
    score,
    verdict: verdictFor(score),
    findings: findings.slice(0, 50), // enough to read, and keeps the answer small
    isPartial: email.senderAddress === "",
  };
}

// Each kind of finding counts once, and the total stops at 100.
function calculateScore(findings) {
  const types = new Set(findings.map((finding) => finding.type));
  const total = [...types].reduce((sum, type) => sum + POINTS[type], 0);
  return Math.min(total, 100);
}

function verdictFor(score) {
  if (score >= 60) return "Likely phishing";
  if (score >= 30) return "Suspicious";
  return "No strong signs of phishing";
}
