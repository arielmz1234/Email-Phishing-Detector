import test from "node:test";
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { createEmailReceiver } from "../src/receiveEmail.js";

const MB = 1024 * 1024;

// Stands in for a request that arrives in parts.
function upload(receive, headers = {}) {
  const res = Object.assign(new EventEmitter(), {
    status(code) {
      email.status = code;
      return res;
    },
    json() {},
  });
  const req = Object.assign(new EventEmitter(), { get: (name) => headers[name], resume() {} });
  const email = {
    req,
    status: "arriving",
    send: (part) => req.emit("data", Buffer.from(part)),
    end: () => req.emit("end"),
    leave: () => res.emit("close"),
  };
  receive(req, res, (error) => (email.status = error?.status ?? "received"));
  return email;
}

test("puts the parts together, also in the middle of a letter", () => {
  const email = upload(createEmailReceiver());
  const bytes = Buffer.from("שלום");
  email.send(bytes.subarray(0, 3));
  email.send(bytes.subarray(3));
  email.end();
  assert.equal(email.status, "received");
  assert.equal(email.req.body, "שלום");
});

test("counts what arrived, and not the size that was promised", () => {
  const receive = createEmailReceiver();
  const slow = Array.from({ length: 10 }, () => upload(receive, { "content-length": 10 * MB }));
  for (const email of slow) email.send("Hi");

  const other = upload(receive);
  other.send("hello");
  other.end();
  assert.equal(other.status, "received");
});

test("refuses the email that doesn't fit in the memory, and only that one", () => {
  const receive = createEmailReceiver();
  const first = upload(receive);
  const second = upload(receive);
  const third = upload(receive);
  first.send("a".repeat(9 * MB));
  second.send("a".repeat(9 * MB));
  third.send("a".repeat(3 * MB));
  assert.deepEqual([first.status, second.status, third.status], ["arriving", "arriving", 503]);

  first.leave();
  const next = upload(receive);
  next.send("a".repeat(9 * MB));
  next.end();
  assert.equal(next.status, "received");
});

test("accepts 40 emails at once, and a place that was freed twice counts once", () => {
  const receive = createEmailReceiver();
  const emails = Array.from({ length: 40 }, () => upload(receive));
  assert.equal(upload(receive).status, 503);

  emails[0].req.freePlace();
  emails[0].leave();
  assert.equal(upload(receive).status, "arriving");
  assert.equal(upload(receive).status, 503);
});

test("stops at 10 MB, whether the size was promised or not", () => {
  assert.equal(upload(createEmailReceiver(), { "content-length": 11 * MB }).status, 413);

  const email = upload(createEmailReceiver());
  email.send("a".repeat(10 * MB));
  assert.equal(email.status, "arriving");
  email.send("a");
  assert.equal(email.status, 413);
});
