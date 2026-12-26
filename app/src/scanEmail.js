import { parseEmail } from "./parseEmail.js";
import { checkSender } from "./checkSender.js";
import { checkLinks } from "./checkLinks.js";
import { checkWording } from "./checkWording.js";
import { checkAttachments } from "./checkAttachments.js";
import { findClues } from "./findClues.js";
import { addPoints, rate } from "./score.js";

export async function scanEmail(rawEmail) {
  const email = await parseEmail(rawEmail);
  const provenSite =
    email.senderCheck.dmarc === "pass" ? email.senderAddress.split("@").at(-1) : null;
  const linkFindings = checkLinks(email.links, provenSite);

  const findings = addPoints({
    sender: checkSender(email),
    links: linkFindings,
    wording: checkWording(email),
    attachments: checkAttachments(email.attachments),
  });
  const { score, verdict } = rate(findings);

  return {
    sender: email.senderAddress,
    subject: email.subject,
    score,
    verdict,
    findings: findings.slice(0, 50), // enough to read, and keeps the answer small
    isPartial: email.senderAddress === "",
    clues: findClues(rawEmail, email, linkFindings, score),
  };
}
