import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createApp } from "../src/app.js";
import { runScan, TooComplexError } from "../src/runScan.js";

const logs = [];
let server;
let address;

before(async () => {
  server = createApp((level, message, fields) => logs.push({ level, message, ...fields })).listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  address = `http://localhost:${server.address().port}`;
});
after(() => server.close());

const scan = (body, headers = {}) => fetch(`${address}/scan`, { method: "POST", body, headers });

test("/health answers ok and is not logged", async () => {
  const response = await fetch(`${address}/health`);
  assert.equal(response.status, 200);
  assert.equal(await response.text(), "ok");
  assert.ok(!logs.some((line) => line.path === "/health"));
});

test("/scan returns the verdict", async () => {
  const response = await scan(await readFile(new URL("../samples/phishing.eml", import.meta.url)));
  assert.equal(response.status, 200);
  assert.equal((await response.json()).verdict, "Likely phishing");
});

test("the log has the result but nothing from the email itself", async () => {
  await scan("From: secret.person@example.com\nSubject: private subject\n\nprivate text", {
    "x-amzn-trace-id": "Root=1-test",
  });
  const lines = logs.filter((line) => line.requestId === "Root=1-test");
  assert.deepEqual(lines.map((line) => line.message), ["email scanned", "request"]);
  assert.doesNotMatch(JSON.stringify(lines), /secret|private/);
});

test("an empty email is refused", async () => {
  assert.equal((await scan("  \n")).status, 400);
  assert.equal((await scan(undefined)).status, 400);
});

test("a file that isn't text is refused, whatever its name is", async () => {
  const files = {
    pdf: "%PDF-1.7\nFrom: a@example.com",
    "zip or Word": Buffer.from([0x50, 0x4b, 3, 4, 0x14, 0, 6, 0]),
    png: Buffer.from([0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10, 0, 0, 0, 13]),
    rtf: "{\\rtf1 hello}",
  };
  for (const [name, content] of Object.entries(files)) {
    const response = await scan(content);
    assert.equal(response.status, 415, name);
    assert.match((await response.json()).error, /isn't supported/);
  }
});

test("Hebrew, symbols and a mention of PDF are still normal text", async () => {
  for (const text of ["שלום, מצורף קובץ", "Price: 5€ 🙂", "See the file %PDF-1.7", "caf\u00e9\ttab"]) {
    assert.equal((await scan(text)).status, 200, text);
  }
});

test("a file over 10 MB is refused", async () => {
  const response = await scan("a".repeat(11 * 1024 * 1024));
  assert.equal(response.status, 413);
  assert.match((await response.json()).error, /too big/);
});

test("an unknown address gives 404", async () => {
  assert.equal((await fetch(`${address}/nothing`)).status, 404);
});

test("a scan that takes too long is stopped", async () => {
  const hostile = "From: a@example.com\nContent-Type: text/html\n\n" + "<div>".repeat(400_000);
  await assert.rejects(runScan(hostile, 300), TooComplexError);
});

test("the answer never lists more than 50 findings", async () => {
  const links = Array.from({ length: 200 }, (_, i) => `http://site${i}.top/`).join(" ");
  const response = await scan(`From: a@example.com\n\n${links}`);
  assert.equal((await response.json()).findings.length, 50);
});

test("an email with too many parts is the file's fault, not a server error", async () => {
  const response = await scan(
    "From: a@example.com\nContent-Type: multipart/mixed; boundary=X\n\n" + "--X\n\n\n".repeat(20000)
  );
  assert.equal(response.status, 422);
});

test("the page and its files load", async () => {
  for (const path of ["/", "/style.css", "/guide.css", "/page.js", "/dropArt.js", "/followMouse.js", "/guide.js", "/motion.js", "/result.js", "/frame.svg", "/fonts/geist-mono.woff2"]) {
    assert.equal((await fetch(address + path)).status, 200);
  }
});

test("the page shows the same version as package.json", async () => {
  const { version } = JSON.parse(await readFile(new URL("../package.json", import.meta.url)));
  const page = await (await fetch(address)).text();
  assert.ok(page.includes(`v${version} · Made by Ariel M.`));
});
