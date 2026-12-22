// Runs the add-on outside Google: node --test gmail-addon
const test = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { runInNewContext } = require("node:vm");

const code = readFileSync(`${__dirname}/Code.gs`, "utf8");
const event = { gmail: { accessToken: "token", messageId: "message-1" } };

// Stands in for Google's card builder. It only remembers every text it was given.
function openAddOn({ server = "http://server.example/", answer }) {
  const shown = [];
  const builder = new Proxy({}, {
    get: (_, name) => (...values) => {
      if (/^set(Text|Title|TopLabel)$/.test(name)) shown.push(values[0]);
      return builder;
    },
  });
  const requests = [];
  const saved = new Map();
  const properties = (map) => ({
    getProperty: (key) => map.get(key) ?? null,
    setProperty: (key, value) => map.set(key, value),
  });

  const google = {
    CardService: builder,
    GmailApp: {
      setCurrentMessageAccessToken: (token) => assert.equal(token, "token"),
      getMessageById: (id) => ({ getRawContent: () => `raw ${id}` }),
    },
    PropertiesService: {
      getScriptProperties: () => properties(new Map(server ? [["SERVER_URL", server]] : [])),
      getUserProperties: () => properties(saved),
    },
    UrlFetchApp: {
      fetch(url, options) {
        requests.push({ url, ...options });
        return { getContentText: () => answer(url, options) };
      },
    },
    Utilities: { getUuid: () => "3f2a0000-0000-4000-8000-000000000001" },
    console: { error() {} },
  };
  runInNewContext(code, google);
  return { ...google, shown, requests };
}

test("opening an email sends nothing", () => {
  const addOn = openAddOn({ answer: () => "{}" });
  addOn.showStart();
  assert.equal(addOn.requests.length, 0);
});

test("the original email goes to the server with a visitor ID that stays the same", () => {
  const answer = () => JSON.stringify({ score: 0, verdict: "No strong signs", findings: [] });
  const addOn = openAddOn({ answer });
  addOn.checkEmail(event);
  addOn.checkEmail(event);
  const [first, second] = addOn.requests;
  assert.equal(first.url, "http://server.example/scan");
  assert.equal(first.payload, "raw message-1");
  assert.match(first.headers.Cookie, /^visitor=[0-9a-f-]{36}$/);
  assert.equal(first.headers.Cookie, second.headers.Cookie);
});

test("text from a scammer can't become a link in the card", () => {
  const message = 'Sender is named "<a href=https://evil.example>Click</a>"';
  const finding = { check: "sender", message, points: 30 };
  const addOn = openAddOn({
    answer: () => JSON.stringify({ score: 30, verdict: "Suspicious", findings: [finding] }),
  });
  addOn.checkEmail(event);
  assert.ok(addOn.shown.some((text) => text.includes("&lt;a href")));
  assert.ok(!addOn.shown.some((text) => text.includes("<a ")));
});

test("every problem shows a clear message instead of a crash", () => {
  const cases = [
    [{ answer: () => '{"error":"The file is too big"}' }, "The file is too big"],
    [{ answer: () => "<html>502</html>" }, "Could not check this email. Please try again."],
    [{ answer: () => { throw new Error("no connection"); } }, "Could not check this email. Please try again."],
    [{ server: null, answer: () => "{}" }, "The server's address is missing. Set SERVER_URL in the project settings."],
  ];
  for (const [setup, message] of cases) {
    const addOn = openAddOn(setup);
    addOn.checkEmail(event);
    assert.ok(addOn.shown.includes(message), message);
  }
});
