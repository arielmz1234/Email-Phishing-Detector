import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import pg from "pg";
import { createHistory } from "../src/history.js";

// These tests need a real PostgreSQL, so they run only when its address is set.
const skip = !process.env.PGHOST && "PGHOST is not set";
const result = {
  sender: "a@example.com",
  subject: "שלום 👋",
  score: 45,
  verdict: "Suspicious",
  findings: [{ type: "ip_link", check: "links", message: "A link goes to 192.0.2.7", points: 25 }],
  isPartial: false,
};
const clues = {
  fingerprint: "email-1",
  wasPhishing: true,
  isSenderProven: false,
  sites: ["evil.example"],
  newBadSites: ["evil.example"],
};
const nothing = { emailsFromSender: 0, badSites: [] };

function openHistory(t) {
  const history = createHistory(() => {});
  t.after(() => history.close());
  return history;
}

test("a saved scan comes back the same", { skip }, async (t) => {
  const history = openHistory(t);
  const visitor = randomUUID();
  await history.save(visitor, result, clues);

  const [{ checkedAt, ...row }] = await history.list(visitor);
  assert.deepEqual(row, result);
  assert.ok(Date.now() - checkedAt < 60_000);
});

test("only the visitor's last 20 scans are listed, newest first", { skip }, async (t) => {
  const history = openHistory(t);
  const visitor = randomUUID();
  for (let i = 1; i <= 21; i++) await history.save(visitor, { ...result, subject: `${i}` }, clues);
  await history.save(randomUUID(), result, clues);

  const rows = await history.list(visitor);
  assert.equal(rows.length, 20);
  assert.equal(rows[0].subject, "21");
});

test("text that PostgreSQL refuses is cleaned, and SQL in an email is only text", { skip }, async (t) => {
  const history = openHistory(t);
  const visitor = randomUUID();
  const halfEmoji = "👋".slice(0, 1);
  const attack = "'); DROP TABLE scans; --";
  await history.save(visitor, {
    ...result,
    sender: attack,
    subject: `a\0b${halfEmoji}`,
    findings: [{ message: `c\0d${halfEmoji}` }],
  }, clues);

  const [row] = await history.list(visitor);
  assert.equal(row.sender, attack);
  assert.equal(row.subject, "ab\uFFFD");
  assert.equal(row.findings[0].message, "cd\uFFFD");
});

test("PostgreSQL studies few rows, in every column", { skip }, async (t) => {
  await openHistory(t).list(randomUUID());
  const database = new pg.Client();
  await database.connect();
  t.after(() => database.end());
  const { rows } = await database.query(
    "SELECT DISTINCT attstattarget FROM pg_attribute WHERE attrelid = 'scans'::regclass AND attnum > 0 AND NOT attisdropped"
  );
  assert.deepEqual(rows, [{ attstattarget: 10 }]);

  const table = await database.query("SELECT reloptions FROM pg_class WHERE oid = 'scans'::regclass");
  assert.deepEqual(table.rows[0].reloptions, [
    "autovacuum_vacuum_insert_scale_factor=0",
    "autovacuum_vacuum_insert_threshold=5000",
  ]);
});

test("two servers can start at the same moment and share one history", { skip }, async (t) => {
  const [one, two] = [openHistory(t), openHistory(t)];
  const visitor = randomUUID();
  await Promise.all([one.save(visitor, result, clues), two.save(visitor, result, clues)]);
  assert.equal((await two.list(visitor)).length, 2);
});

test("a later email is compared with the visitor's phishing emails", { skip }, async (t) => {
  const history = openHistory(t);
  const visitor = randomUUID();
  const past = (changes, sender = result.sender, who = visitor) =>
    history.findPast(who, sender, { ...clues, fingerprint: "email-9", ...changes });

  assert.deepEqual(await past(), nothing);
  await history.save(visitor, result, clues);
  await history.save(visitor, result, clues); // the same email again
  await history.save(visitor, result, { ...clues, fingerprint: "email-2", newBadSites: [] });

  assert.deepEqual(await past(), { emailsFromSender: 2, badSites: ["evil.example"] });
  assert.deepEqual(await past({ sites: ["other.example"] }, "other@example.com"), nothing);
  // The real sender isn't blamed for a forged email.
  assert.equal((await past({ isSenderProven: true })).emailsFromSender, 0);
  // Another visitor's emails don't count.
  assert.deepEqual(await past({}, result.sender, randomUUID()), nothing);
});

test("an email isn't compared with itself, or with emails that weren't phishing", { skip }, async (t) => {
  const history = openHistory(t);
  const visitor = randomUUID();
  await history.save(visitor, result, clues);
  assert.deepEqual(await history.findPast(visitor, result.sender, clues), nothing);

  const other = randomUUID();
  await history.save(other, result, { ...clues, wasPhishing: false });
  const later = { ...clues, fingerprint: "email-2" };
  assert.deepEqual(await history.findPast(other, result.sender, later), nothing);
});

test("pasted emails without a sender aren't treated as one sender", { skip }, async (t) => {
  const history = openHistory(t);
  const visitor = randomUUID();
  await history.save(visitor, { ...result, sender: "" }, { ...clues, newBadSites: [] });
  const later = { ...clues, fingerprint: "email-2" };
  assert.deepEqual(await history.findPast(visitor, "", later), nothing);
});
