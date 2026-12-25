import test from "node:test";
import assert from "node:assert/strict";
import { checkSender } from "../src/checkSender.js";

const missing = { spf: "missing", dkim: "missing", dmarc: "missing" };

const cases = [
  // [name, address, expected findings]
  ["PayPal Support", "support@paypa1.example", ["lookalike_sender"]],
  ["", "a@paypal-security.example", ["lookalike_sender"]],
  ["", "a@paypal.com.evil.example", ["lookalike_sender"]],
  ["", "a@payapl.example", ["lookalike_sender"]],
  ["", "a@rnicrosoft.example", ["lookalike_sender"]],
  ["", "a@m1crosoft.example", ["lookalike_sender"]],
  ["", "a@аpple.example", ["lookalike_sender"]],
  ["", "a@xn--pple-43d.example", ["lookalike_sender"]],
  ["", "a@paypal.example", ["lookalike_sender"]],
  ["PayPal", "someone@example.com", ["false_name"]],
  ["", "a@paypal support.example", ["lookalike_sender"]],

  ["", "a@paypaaal.example", []],
  ["", "a@micorsotf.example", ["lookalike_sender"]],
  ["", "a@wells-fargo.example", ["lookalike_sender"]],
  ["", "a@coinbase.cm", ["lookalike_sender"]],
  ["", "a@zalando.fr", []],
  ["", "a@capital.example", []],
  ["", "a@revolution.example", []],
  ["", "a@group.barclays", []],

  ["Netfilx", "someone@example.com", ["false_name"]],
  ["Neltflx", "someone@example.com", []],
  ["PaypaI PayPa1", "someone@example.com", ["false_name"]],
  ["Bank of America", "someone@example.com", ["false_name"]],
  ["", "netfilx@gmail.com", ["false_name"]],
  ["Dana", "paypal.help2024@gmail.com", ["false_name"]],
  ["Dana", "paypal@dana.example", []],
  ["Dana", "phantom22@gmail.com", []],
  ["Chase Bank", "someone@example.com", ["false_name"]],
  ["Trevor Morton", "trevor.morton@gmail.com", []],
  ["Claude Martin", "claude.martin@gmail.com", []],
  ["WordPress", "wordpress@example.com", []],
  ["Microsoft Teams", "a@teams.mail.microsoft", []],
  ["Samsung", "a@innovations.samsungusa.com", []],
  ["Cash App", "cash@square.com", []],
  ["", "a@notifications.service.gov.uk", []],
  ["", "dana@yahoo.com.invalid", []],

  ["", "a@winner.onmicrosoft.com", ["shared_sender"]],
  ["Microsoft", "a@winner.onmicrosoft.com", ["shared_sender", "false_name"]],
  ["", "a@winner.firebaseapp.com", ["shared_sender"]],

  ["PayPal", "service@paypal.com", []],
  ["Google", "no-reply@google.co.il", []],
  ["PayPal", "service@mail.paypal.com", []],
  ["Google", "no-reply@accounts.google.com", []],
  ["Bank Leumi", "info@leumi.co.il", []],
  ["Dana", "dana@example.com", []],
  ["Dana", "dana@pineapple.example", []],
  ["Dana Applebaum", "dana@example.com", []],
  ["", "a@finance.example", []],
  ["", "a@cloud.example", []],
  ["Amazon Web Services", "no-reply-aws@amazon.com", []],
  ["", "", []],
];

for (const [name, address, expected] of cases) {
  test(`${name} <${address}>`, () => {
    const findings = checkSender({ senderName: name, senderAddress: address, senderCheck: missing });
    assert.deepEqual(findings.map((f) => f.type), expected);
  });
}

const forgery = [
  // [the mail provider's results, expected findings]
  [{ spf: "pass", dkim: "pass", dmarc: "pass" }, []],
  [{ spf: "fail", dkim: "fail", dmarc: "fail" }, ["forged_sender"]],
  [{ spf: "pass", dkim: "pass", dmarc: "fail" }, ["forged_sender"]],
  [{ spf: "softfail", dkim: "none", dmarc: "none" }, ["unproven_sender"]],
  [{ spf: "fail", dkim: "pass", dmarc: "missing" }, []],
  [{ spf: "fail", dkim: "pass", dmarc: "pass" }, []],
  [missing, []],
];

for (const [senderCheck, expected] of forgery) {
  test(`real-looking address with ${JSON.stringify(senderCheck)}`, () => {
    const findings = checkSender({ senderName: "PayPal", senderAddress: "service@paypal.com", senderCheck });
    assert.deepEqual(findings.map((f) => f.type), expected);
  });
}

test("a hostile sender cannot keep it busy", () => {
  const start = performance.now();
  checkSender({ senderName: "a ".repeat(300000), senderAddress: "a@" + "a.".repeat(300000), senderCheck: missing });
  assert.ok(performance.now() - start < 1000);
});
