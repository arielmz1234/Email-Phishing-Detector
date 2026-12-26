import test from "node:test";
import assert from "node:assert/strict";
import { checkWording } from "../src/checkWording.js";

const types = (subject, text) => checkWording({ subject, texts: [text] }).map((f) => f.type);

test("finds each kind of pressure", () => {
  assert.deepEqual(
    types("URGENT", "Your account will be suspended. Verify your\n password. You have won"),
    ["urgency", "threat", "asks_secrets", "money_bait"]
  );
});

test("works in Hebrew", () => {
  assert.deepEqual(types("דחוף", "החשבון ננעל, הזן סיסמה"), ["urgency", "threat", "asks_secrets"]);
});

test("words between and other languages", () => {
  assert.deepEqual(types("", "Please confirm the details of your bank account"), ["asks_secrets"]);
  assert.deepEqual(types("", "Ihr Konto wurde gesperrt"), ["threat"]);
  assert.deepEqual(types("", "Sua conta foi bloqueada. Confirme seus dados"), ["threat", "asks_secrets"]);
  assert.deepEqual(types("", "Votre compte est suspendu"), ["threat"]);
  assert.deepEqual(types("", "והחשבון שלך ייחסם בתוך 24 שעות"), ["urgency", "threat"]);
});

test("greetings without a name", () => {
  assert.deepEqual(types("", "Dear customer, thank you"), ["generic_greeting"]);
  assert.deepEqual(types("", "לקוח יקר, תודה"), ["generic_greeting"]);
  assert.deepEqual(types("", "Dear Dana, thank you"), []);
});

test("words from different sentences are not joined", () => {
  assert.deepEqual(types("", "Please confirm. The account manager will call you."), []);
});

test("a very long email is quick", () => {
  const start = performance.now();
  types("", "verify your ".repeat(150_000));
  types("", "a ".repeat(1_000_000));
  assert.ok(performance.now() - start < 1500);
});

test("a normal email is not flagged", () => {
  assert.deepEqual(types("Lunch", "Hi, are you free on Sunday? The menu is attached."), []);
  assert.deepEqual(types("", ""), []);
});

test("invisible characters cannot hide a phrase", () => {
  assert.deepEqual(types("", "ur\u200cgent, act\u200b now"), ["urgency"]);
});
