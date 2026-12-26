import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { connect } from "node:net";
import { createApp } from "../src/app.js";
import { runScan, TooComplexError } from "../src/runScan.js";

const logs = [];
const saved = [];
let databaseIsDown = false;
// Stands in for the real database, which has its own tests in history.test.js.
const history = {
  async findPast() {
    if (databaseIsDown) throw new Error("no connection");
    return { emailsFromSender: 0, badSites: [] };
  },
  async save(visitorId, result) {
    saved.unshift({ visitorId, ...result });
  },
  async list(visitorId) {
    if (databaseIsDown) throw new Error("no connection");
    return saved.filter((row) => row.visitorId === visitorId);
  },
};
const knownSites = { find: (hosts) => hosts.filter((host) => host === "known.example") };
let server;
let address;

before(async () => {
  server = createApp((level, message, fields) => logs.push({ level, message, ...fields }), history, knownSites).listen(0);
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

test("/scan reports a link to a known phishing site", async () => {
  const result = await (await scan("From: a@example.com\n\nhttps://known.example/ and https://fine.example/")).json();
  assert.equal(result.verdict, "Suspicious");
  assert.deepEqual(result.findings.map((f) => [f.type, f.details]), [["known_phishing_site", ["known.example"]]]);
  assert.equal(result.clues, undefined);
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

test("an email with too much text is refused, but a big attachment is fine", async () => {
  const text = "a normal line\n".repeat(200_000); // 2.8 MB
  const file = "QUJD\n".repeat(600_000); // 3 MB
  assert.equal((await scan(`From: a@example.com\n\n${text}`)).status, 422);
  assert.equal((await scan(`From: a@example.com\nContent-Type: application/pdf; name=a.pdf\nContent-Disposition: attachment\nContent-Transfer-Encoding: base64\n\n${file}`)).status, 200);
});

test("after stuck and broken scans, the next emails are scanned as usual", async () => {
  const stuck = "From: a@example.com\nContent-Type: text/html\n\n" + "<div>".repeat(400_000);
  const broken = "From: a@example.com\nContent-Type: multipart/mixed; boundary=X\n\n" + "--X\n\n\n".repeat(20000);
  const problems = await Promise.allSettled([stuck, stuck, broken, stuck].map((email) => runScan(email, 300)));
  assert.ok(problems.every(({ reason }) => reason instanceof TooComplexError));

  const senders = Array.from({ length: 20 }, (_, i) => `person${i}@example.com`);
  const results = await Promise.all(senders.map((sender) => runScan(`From: ${sender}\n\nhello`)));
  assert.deepEqual(results.map((result) => result.sender), senders); // each email got its own answer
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
  for (const path of ["/", "/style.css", "/guide.css", "/page.js", "/dropArt.js", "/followMouse.js", "/historyList.js", "/guide.js", "/copyAddOn.js", "/gmail-addon/Code.gs", "/gmail-addon/appsscript.json", "/motion.js", "/result.js", "/frame.svg", "/fonts/geist-mono.woff2"]) {
    assert.equal((await fetch(address + path)).status, 200);
  }
});

test("the add-on's code has the place where the website fills in its address", async () => {
  const code = await (await fetch(`${address}/gmail-addon/Code.gs`)).text();
  assert.equal(code.split('SERVER_URL = ""').length, 2);

  const settings = await (await fetch(`${address}/gmail-addon/appsscript.json`)).json();
  assert.deepEqual(settings.addOns.common.openLinkUrlPrefixes, ["https://website.example/"]);
});

test("the page shows the same version as package.json", async () => {
  const { version } = JSON.parse(await readFile(new URL("../package.json", import.meta.url)));
  const page = await (await fetch(address)).text();
  assert.ok(page.includes(`v${version} · Made by Ariel M.`));
});

const getHistory = (cookie) => fetch(`${address}/history`, { headers: cookie ? { cookie } : {} });

test("each browser sees only its own history", async () => {
  const first = await scan("From: a@example.com\nSubject: first\n\nhello");
  const second = await scan("From: b@example.com\nSubject: second\n\nhello");
  const answer = await first.json();
  assert.equal(answer.isSaved, true);
  assert.equal(answer.clues, undefined); // these are only for the server
  assert.match(first.headers.get("set-cookie"), /HttpOnly; SameSite=Strict/);

  const cookie = first.headers.get("set-cookie").split(";")[0];
  assert.notEqual(cookie, second.headers.get("set-cookie").split(";")[0]);

  await scan("From: a@example.com\nSubject: again\n\nhello", { cookie });
  const rows = await (await getHistory(cookie)).json();
  assert.deepEqual(rows.map((row) => row.subject), ["again", "first"]);
});

test("a visitor without a valid ID gets an empty history", async () => {
  for (const cookie of [undefined, "visitor=1' OR '1'='1", "visitor=", "other=1"]) {
    const response = await getHistory(cookie);
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), []);
  }
});

test("when the database is down, scanning still works and the history says so", async (t) => {
  databaseIsDown = true;
  t.after(() => (databaseIsDown = false));

  const response = await scan("From: a@example.com\n\nhello");
  assert.equal(response.status, 200);
  assert.equal((await response.json()).isSaved, false);
  assert.ok(logs.some((line) => line.level === "error" && line.message === "history not saved"));

  const cookie = response.headers.get("set-cookie").split(";")[0];
  assert.equal((await getHistory(cookie)).status, 500);
  assert.equal((await fetch(`${address}/health`)).status, 200);
});

test("a crowd gets answers or a busy message, and then everything is back to normal", async () => {
  const email = "From: a@example.com\n\nhello";
  const answers = await Promise.all(Array.from({ length: 60 }, () => scan(email)));
  const count = (status) => answers.filter((answer) => answer.status === status).length;

  assert.ok(count(200) >= 40);
  assert.equal(count(200) + count(503), 60);
  assert.equal((await scan(email)).status, 200);
});

test("slow uploads of big emails don't stop other people", async (t) => {
  for (let i = 0; i < 5; i++) {
    const socket = connect(server.address().port);
    t.after(() => socket.destroy());
    const start = "POST /scan HTTP/1.1\r\nHost: localhost\r\nContent-Length: 10000000\r\n\r\nHi";
    await new Promise((resolve) => socket.write(start, resolve));
  }
  assert.equal((await scan("hello")).status, 200);
});

test("a compressed request is refused, because a small one can hide a huge email", async () => {
  assert.equal((await scan("x", { "content-encoding": "gzip" })).status, 415);
});
