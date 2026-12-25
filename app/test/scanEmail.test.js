import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { scanEmail } from "../src/scanEmail.js";

const scanSample = async (name) =>
  scanEmail(await readFile(new URL(`../samples/${name}`, import.meta.url), "utf8"));

test("the phishing sample is caught", async () => {
  const result = await scanSample("phishing.eml");
  assert.equal(result.verdict, "Likely phishing");
  assert.equal(result.score, 100);
  assert.equal(result.isPartial, false);
});

test("the normal sample gets no points", async () => {
  const result = await scanSample("normal.eml");
  assert.equal(result.score, 0);
  assert.deepEqual(result.findings, []);
});

test("pasted text is scanned but marked as partial", async () => {
  const result = await scanSample("pasted-text.txt");
  assert.equal(result.verdict, "Likely phishing");
  assert.equal(result.isPartial, true);
});

test("the same kind of finding counts once", async () => {
  const result = await scanEmail("From: a@example.com\n\nhttp://192.0.2.1/ http://192.0.2.2/");
  assert.equal(result.findings.length, 2);
  assert.equal(result.score, 25);
});

test("one weak sign alone is not called suspicious", async () => {
  const result = await scanEmail("From: a@example.com\nSubject: Urgent\n\nCall me");
  assert.equal(result.score, 20);
  assert.equal(result.verdict, "No strong signs of phishing");
});
