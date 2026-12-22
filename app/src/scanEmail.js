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

  const findings = addPoints({
    sender: checkSender(email),
    links: checkLinks(email.links, provenSite),
    wording: checkWording(email),
    attachments: checkAttachments(email.attachments),
  });
  const total = findings.reduce((sum, finding) => sum + finding.points, 0);
  const score = Math.min(total, 100);

  return {
    sender: email.senderAddress,
    subject: email.subject,
    score,
    verdict: verdictFor(score),
    findings: findings.slice(0, 50), // enough to read, and keeps the answer small
    isPartial: email.senderAddress === "",
  };
}

// Joins the four lists into one. Each kind of finding gets its points only once.
function addPoints(findingsByCheck) {
  const counted = new Set();

  return Object.entries(findingsByCheck).flatMap(([check, findings]) =>
    findings.map((finding) => {
      const points = counted.has(finding.type) ? 0 : POINTS[finding.type];
      counted.add(finding.type);
      return { ...finding, check, points };
    })
  );
}

function verdictFor(score) {
  if (score >= 60) return "Likely phishing";
  if (score >= 30) return "Suspicious";
  return "No strong signs of phishing";
}
