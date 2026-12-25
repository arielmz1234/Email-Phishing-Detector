import test from "node:test";
import assert from "node:assert/strict";
import { parseEmail } from "../src/parseEmail.js";

test("reads sender, subject, link and attachment", async () => {
  const email = await parseEmail(`From: "PayPal Support" <Support@paypa1.example>
Subject: Urgent
MIME-Version: 1.0
Content-Type: multipart/mixed; boundary="X"

--X
Content-Type: text/html

<p>Log in:</p><a href="http://192.0.2.7/login">https://www.paypal.com</a>
--X
Content-Type: application/octet-stream
Content-Disposition: attachment; filename="invoice.pdf.exe"
Content-Transfer-Encoding: base64

aGVsbG8=
--X--`);

  assert.equal(email.senderName, "PayPal Support");
  assert.equal(email.senderAddress, "support@paypa1.example");
  assert.equal(email.subject, "Urgent");
  assert.match(email.text, /Log in:/);
  assert.deepEqual(email.links, [
    { url: "http://192.0.2.7/login", label: "https://www.paypal.com" },
  ]);
  assert.equal(email.attachments[0].filename, "invoice.pdf.exe");
  assert.equal(email.attachments[0].size, 5);
});

test("finds www addresses without http, once each", async () => {
  const email = await parseEmail("Go to www.shop.example/sale, (WWW.other.example) or http://www.third.example. www. is not one. www.shop.example/sale");
  assert.deepEqual(email.links, [
    { url: "http://www.shop.example/sale", label: "www.shop.example/sale" },
    { url: "http://WWW.other.example", label: "WWW.other.example" },
    { url: "http://www.third.example", label: "http://www.third.example" },
  ]);
});

test("keeps all the text when there are no headers", async () => {
  const email = await parseEmail("Your account is locked: visit http://192.0.2.7/login.\n\nThanks");
  assert.equal(email.senderAddress, "");
  assert.match(email.text, /^Your account is locked/);
  assert.equal(email.links[0].url, "http://192.0.2.7/login");
});

test("reads Hebrew", async () => {
  const email = await parseEmail("From: a@example.com\nSubject: =?UTF-8?B?16nXnNeV150=?=\n\nhi");
  assert.equal(email.subject, "שלום");
});

test("an empty file does not crash it", async () => {
  assert.deepEqual((await parseEmail("")).links, []);
});

test("a hostile email cannot keep it busy", async () => {
  const start = performance.now();
  await parseEmail("From: a@example.com\n\nhttp://e.example/" + ".".repeat(100000) + "x");
  assert.ok(performance.now() - start < 1000);
});

test("reads the newest result from the mail provider", async () => {
  const email = await parseEmail(`Authentication-Results: mx.example.net;
 dkim=fail header.i=@a.example;
 dkim=pass header.i=@b.example;
 spf=softfail (note: dmarc=pass) smtp.mailfrom=x.example;
 dmarc=fail (p=NONE) header.from=x.example
Authentication-Results: older.example; dmarc=pass
From: a@x.example

hi`);
  assert.deepEqual(email.senderCheck, { spf: "softfail", dkim: "pass", dmarc: "fail" });
});

test("says when the mail provider's result is missing", async () => {
  const email = await parseEmail("From: a@example.com\n\nhi");
  assert.deepEqual(email.senderCheck, { spf: "missing", dkim: "missing", dmarc: "missing" });
});
