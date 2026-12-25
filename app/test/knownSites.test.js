import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { addKnownSiteCheck, createKnownSites } from "../src/knownSites.js";

const many = Array.from({ length: 10_000 }, (_, i) => `site${i}.example`).join("\n");
let answer;
let server;
let url;
const logs = [];
const log = (level, message) => logs.push(`${level}: ${message}`);

before(async () => {
  server = createServer((req, res) => res.writeHead(answer.status).end(answer.body)).listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  url = `http://localhost:${server.address().port}`;
});
after(() => server.close());

test("finds listed sites and everything under them, but not honest ones", async () => {
  answer = { status: 200, body: `# a comment\nevil.example.com\r\nmine.web.app\ngoogle.com\n${many}` };
  const known = createKnownSites(log, url);
  assert.deepEqual(known.find(["evil.example.com"]), []); // before the first download
  await known.refresh();
  const sites = ["evil.example.com", "login.evil.example.com", "example.com", "notevil.example.com",
    "mine.web.app", "yours.web.app", "google.com", "192.0.2.7", "[2001:db8::1]", "localhost"];
  assert.deepEqual(known.find(sites), ["evil.example.com", "login.evil.example.com", "mine.web.app"]);
});

test("a failed or broken download keeps the old list", async () => {
  answer = { status: 200, body: `evil.example.com\n${many}` };
  const known = createKnownSites(log, url);
  await known.refresh();
  for (const bad of [{ status: 500, body: many }, { status: 200, body: "<html>" }]) {
    answer = bad;
    await known.refresh();
    assert.equal(logs.at(-1), "warn: phishing sites not updated");
  }
  assert.equal(known.find(["evil.example.com"]).length, 1);

  const offline = createKnownSites(log, "http://localhost:1");
  await offline.refresh();
  assert.deepEqual(offline.find(["evil.example.com"]), []);
});

test("a known site can turn an email into likely phishing", () => {
  const result = { score: 15, verdict: "", findings: [], clues: { wasPhishing: false, sites: [] } };
  const checked = addKnownSiteCheck(result, ["evil.example.com", "bad.example.com"]);
  assert.equal(checked.score, 65); // two known sites count once
  assert.equal(checked.verdict, "Likely phishing");
  assert.equal(checked.clues.wasPhishing, true);
  assert.equal(addKnownSiteCheck(result, []).score, 15);
});
