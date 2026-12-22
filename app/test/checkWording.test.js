import test from "node:test";
import assert from "node:assert/strict";
import { checkWording } from "../src/checkWording.js";

const types = (subject, text) => checkWording({ subject, text }).map((f) => f.type);

test("finds each kind of pressure", () => {
  assert.deepEqual(
    types("URGENT", "Your account will be suspended. Verify your\n password. You have won"),
    ["urgency", "threat", "asks_secrets", "money_bait"]
  );
});
test("works in Hebrew", () => {
  assert.deepEqual(types("דחוף", "החשבון ננעל, הזן סיסמה"), ["urgency", "threat", "asks_secrets"]);
});
test("a normal email is not flagged", () => {
  assert.deepEqual(types("Lunch", "Hi, are you free on Sunday? The menu is attached."), []);
  assert.deepEqual(types("", ""), []);
});
test("invisible characters cannot hide a phrase", () => {
  assert.deepEqual(types("", "ur\u200cgent, act\u200b now"), ["urgency"]);
});
