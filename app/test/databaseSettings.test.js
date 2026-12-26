import test from "node:test";
import assert from "node:assert/strict";
import { databaseSettings } from "../src/databaseSettings.js";

test("without a secret there are no special settings", () => {
  assert.deepEqual(databaseSettings(""), {});
});

test("on AWS the connection is encrypted, and a changed password is noticed", async () => {
  let current = "first";
  const aws = {
    async send(command) {
      assert.equal(command.input.SecretId, "secret-address");
      return { SecretString: JSON.stringify({ username: "a", password: current }) };
    },
  };
  const { ssl, password } = databaseSettings("secret-address", aws);
  assert.match(ssl.ca, /BEGIN CERTIFICATE/);

  assert.equal(await password(), "first");
  current = "second";
  assert.equal(await password(), "second");
});
