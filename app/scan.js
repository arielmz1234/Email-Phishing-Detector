import { readFile } from "node:fs/promises";
import { looksLikeText } from "./src/looksLikeText.js";
import { scanEmail } from "./src/scanEmail.js";

const path = process.argv[2];

if (!path) {
  console.error("Usage: node scan.js <email file>");
  process.exit(1);
}

let rawEmail;
try {
  rawEmail = await readFile(path, "utf8");
} catch {
  console.error(`Could not read the file: ${path}`);
  process.exit(1);
}

if (!looksLikeText(rawEmail)) {
  console.error("This file isn't supported. Please use an .eml or .txt file.");
  process.exit(1);
}

try {
  printResult(await scanEmail(rawEmail));
} catch (error) {
  if (!error.code?.startsWith("EMAX")) throw error;
  console.error(`This email is too complex to check: ${error.message}`);
  process.exit(1);
}

function printResult({ sender, subject, score, verdict, findings, isPartial }) {
  print(`Verdict: ${verdict} (${score}/100)`);
  print(`From:    ${sender || "unknown"}`);
  print(`Subject: ${subject || "none"}`);

  print(`\nIndicators found: ${findings.length}`);
  for (const { message } of findings) print(`  - ${message}`);

  if (isPartial) {
    print("\nSender and attachments not checked: this file has only the message text.");
    print("Recommended: scan the original email. In Gmail on a computer, open the email,");
    print("click the three dots at the top right, then Download message.");
  }
}

// An email can contain hidden characters that control the terminal, so remove them.
function print(line) {
  console.log(line.replace(/[^\P{C}\n]/gu, ""));
}
