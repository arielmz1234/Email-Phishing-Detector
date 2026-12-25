// Runs the Gmail add-on outside Google.
const test = require("node:test");
const assert = require("node:assert/strict");
const { existsSync, readFileSync } = require("node:fs");
const { runInNewContext } = require("node:vm");

const FOLDER = `${__dirname}/../public/gmail-addon`;
const code = readFileSync(`${FOLDER}/Code.gs`, "utf8");
const POINTS = require("../src/data/points.json");

const openIn = (userLocale) => ({
  commonEventObject: { userLocale },
  gmail: { accessToken: "token", messageId: "message-1" },
});
const event = openIn("en-US");

const result = (score, findings = []) => ({ body: JSON.stringify({ score, findings }) });

// Stands in for Google's card builder. It only remembers every text and picture it was given.
function openAddOn({ server = "http://server.example/", copiedFrom = "", answer }) {
  const shown = [];
  const builder = new Proxy({}, {
    get: (_, name) => (...values) => {
      if (/^set(Text|TopLabel|Header|ImageUrl|IconUrl|Url)$/.test(name)) shown.push(values[0]);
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
        const { status = 200, body = "" } = answer();
        return { getResponseCode: () => status, getContentText: () => body };
      },
    },
    Utilities: { getUuid: () => "3f2a0000-0000-4000-8000-000000000001" },
    console: { error() {} },
  };
  runInNewContext(code.replace('SERVER_URL = ""', `SERVER_URL = "${copiedFrom}"`), google);
  return { ...google, shown, requests, shows: (text) => shown.some((item) => item.includes(text)) };
}

test("opening an email sends nothing", () => {
  const addOn = openAddOn({ answer: () => result(0) });
  addOn.showStart(event);
  assert.equal(addOn.requests.length, 0);
});

test("without an open email, the panel says to open one", () => {
  for (const [locale, words] of [["en", "Open an email first"], ["he", "קודם צריך לפתוח מייל"]]) {
    const addOn = openAddOn({ answer: () => result(0) });
    const cards = addOn.showHome(openIn(locale));
    assert.equal(cards.length, 1);
    assert.ok(addOn.shows(words));
    assert.equal(addOn.requests.length, 0);
  }
});

test("every page of the panel links to the website", () => {
  const pages = {
    home: [(addOn) => addOn.showHome(event), () => result(0)],
    start: [(addOn) => addOn.showStart(event), () => result(0)],
    result: [(addOn) => addOn.checkEmail(event), () => result(80)],
    problem: [(addOn) => addOn.checkEmail(event), () => ({ status: 500 })],
  };
  for (const [name, [open, answer]] of Object.entries(pages)) {
    const addOn = openAddOn({ copiedFrom: "https://new.example", answer });
    open(addOn);
    assert.ok(addOn.shown.includes("https://new.example/"), name);
  }
});

test("the original email goes to the server with a visitor ID that stays the same", () => {
  const addOn = openAddOn({ answer: () => result(0) });
  addOn.checkEmail(event);
  addOn.checkEmail(event);
  const [first, second] = addOn.requests;
  assert.equal(first.url, "http://server.example/scan");
  assert.equal(first.payload, "raw message-1");
  assert.match(first.headers.Cookie, /^visitor=[0-9a-f-]{36}$/);
  assert.equal(first.headers.Cookie, second.headers.Cookie);
});

test("text from a scammer can't become a link in the card, in both languages", () => {
  const name = "<a href=https://evil.example>Click</a>";
  const finding = { check: "sender", type: "false_name", message: `Sender is named "${name}"`, details: [name, "x.example"] };
  for (const locale of ["en", "he"]) {
    const addOn = openAddOn({ answer: () => result(30, [finding]) });
    addOn.checkEmail(openIn(locale));
    assert.ok(addOn.shows("&lt;a href"));
    assert.ok(!addOn.shows("<a "));
  }
});

test("the result says whose email was checked, in both languages", () => {
  const checked = (sender, locale) => {
    const addOn = openAddOn({ answer: () => ({ body: JSON.stringify({ sender, score: 0, findings: [] }) }) });
    addOn.checkEmail(openIn(locale));
    return addOn;
  };
  for (const [locale, words] of [["en", "Checked the email from"], ["he", "נבדק המייל מאת"]]) {
    assert.ok(checked("dana@example.com", locale).shown.some((text) => text.includes(words) && text.includes("dana@example.com")));
    assert.ok(!checked("<a href=x>", locale).shows("<a "));
    assert.ok(!checked("", locale).shows(words)); // no sender was found
  }
});

test("the language follows Gmail, and other languages get English", () => {
  for (const [locale, verdict] of [["he", "כנראה פישינג"], ["iw-IL", "כנראה פישינג"], ["en-GB", "Likely phishing"], ["fr", "Likely phishing"], [undefined, "Likely phishing"]]) {
    const addOn = openAddOn({ answer: () => result(80) });
    addOn.checkEmail(openIn(locale));
    assert.ok(addOn.shows(verdict), String(locale));
  }
});

test("every kind of warning sign has a Hebrew message with its details", () => {
  for (const type of Object.keys(POINTS)) {
    const finding = { check: "links", type, message: "ENGLISH", details: ["first.example", "second.example"] };
    const addOn = openAddOn({ answer: () => result(50, [finding]) });
    addOn.checkEmail(openIn("he"));
    assert.ok(addOn.shows("first.example"), type);
    assert.ok(!addOn.shows("ENGLISH"), type);
  }
});

test("every picture that the panel can ask for exists", () => {
  const checks = ["sender", "links", "wording", "attachments", "history"];
  for (let score = 0; score <= 100; score += 5) {
    const addOn = openAddOn({ answer: () => result(score, checks.map((check) => ({ check, message: "x" }))) });
    addOn.showStart(event);
    addOn.checkEmail(event);
    for (const address of addOn.shown.filter((text) => text.endsWith(".png"))) {
      assert.ok(existsSync(`${FOLDER}/${address.split("/gmail-addon/")[1]}`), address);
    }
  }
  // The pictures are for every fifth score, so all points have to be multiples of 5.
  for (const points of Object.values(POINTS)) assert.equal(points % 5, 0);
});

test("every problem shows a clear message instead of a crash", () => {
  const cases = [
    [{ answer: () => ({ status: 413 }) }, "too big"],
    [{ answer: () => ({ status: 502, body: "<html>502</html>" }) }, "Could not check this email"],
    [{ answer: () => ({ body: "<html>" }) }, "Could not check this email"],
    [{ answer: () => { throw new Error("no connection"); } }, "Could not check this email"],
    [{ server: null, answer: () => result(0) }, "address is missing"],
  ];
  for (const [setup, message] of cases) {
    const addOn = openAddOn(setup);
    addOn.checkEmail(event);
    assert.ok(addOn.shows(message), message);
  }
});

test("the address filled in by the website wins over an old setting", () => {
  const addOn = openAddOn({ copiedFrom: "https://new.example", answer: () => result(0) });
  addOn.checkEmail(event);
  assert.equal(addOn.requests[0].url, "https://new.example/scan");
});
