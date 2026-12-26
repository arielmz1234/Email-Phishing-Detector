import test from "node:test";
import assert from "node:assert/strict";
import { addHistoryCheck } from "../src/checkHistory.js";
import { scanEmail } from "../src/scanEmail.js";

const clean = { score: 0, verdict: "No strong signs of phishing", findings: [] };
const add = (past, result = clean) =>
  addHistoryCheck(result, { emailsFromSender: 0, badSites: [], ...past });

test("without a past, nothing changes", () => {
  assert.deepEqual(add({}), clean);
});

test("a known bad link or sender makes an email suspicious", () => {
  assert.equal(add({ badSites: ["evil.example"] }).verdict, "Suspicious");
  const result = add({ emailsFromSender: 2 });
  assert.equal(result.verdict, "Suspicious");
  assert.match(result.findings[0].message, /^2 earlier emails/);
});

test("both together are likely phishing, and the score stops at 100", () => {
  const past = { emailsFromSender: 1, badSites: ["evil.example", "bad.example"] };
  assert.equal(add(past).score, 65); // two bad links still count once
  assert.equal(add(past, { ...clean, score: 90 }).score, 100);
});

const phishing = (links, from = "help@paypa1.example", dmarc = "none") =>
  scanEmail(
    `From: PayPal <${from}>\nSubject: Urgent\nAuthentication-Results: mx; dmarc=${dmarc}\n\n` +
      `Your account will be suspended. Verify your password now: ${links}`
  );

test("the unnoticed links of a likely phishing email are remembered", async () => {
  const { score, clues } = await phishing("https://evil.example/a https://evil.example/b http://192.0.2.7/");
  assert.ok(score >= 60);
  assert.deepEqual(clues.newBadSites, ["evil.example"]); // the IP address was already caught
});

test("honest sites in a phishing email are never remembered", async () => {
  const links = "https://www.paypal.com/ https://m.facebook.com/x https://youtube.com/";
  assert.deepEqual((await phishing(links)).clues.newBadSites, []);

  // This sender may be a forged copy of a real shop, so the shop's site isn't blamed.
  const { clues } = await phishing("https://shop.example/", "paypal@news.shop.example", "fail");
  assert.ok(clues.wasPhishing);
  assert.deepEqual(clues.newBadSites, []);
});

test("nothing is remembered from an email that isn't likely phishing", async () => {
  const { clues } = await scanEmail("From: a@example.com\n\nhttps://menu.example/");
  assert.deepEqual(clues.sites, ["menu.example"]);
  assert.deepEqual(clues.newBadSites, []);
});

test("the fingerprint is the same for the same email with other line endings", async () => {
  const email = "From: a@example.com\n\nhello\n";
  const [one, two, other] = await Promise.all(
    [email, email.replaceAll("\n", "\r\n"), email + "you"].map(scanEmail)
  );
  assert.equal(one.clues.fingerprint, two.clues.fingerprint);
  assert.notEqual(one.clues.fingerprint, other.clues.fingerprint);
});
