import test from "node:test";
import assert from "node:assert/strict";
import { checkLinks } from "../src/checkLinks.js";

const types = (url, label = url) => checkLinks([{ url, label }]).map((finding) => finding.type).sort();

const cases = [
  // suspicious
  ["http://192.0.2.7/login", undefined, ["ip_link"]],
  ["http://3221225991/login", undefined, ["ip_link"]],
  ["http://[2001:db8::1]/", undefined, ["ip_link"]],
  ["http://192.0.2.7/login", "https://www.paypal.com", ["brand_mismatch", "ip_link"]],
  ["https://prize.example.top/", undefined, ["rare_ending"]],
  ["https://bit.ly/abc", undefined, ["short_link"]],
  ["https://pаypal.com/", "Login", ["lookalike_link", "odd_letters"]],
  ["https://paypal.com@evil.example/", "Login", ["at_sign"]],
  ["https://paypal.com.evil.example/", "paypal.com", ["brand_mismatch", "lookalike_link"]],
  ["https://notpaypal.com/", "paypal.com", ["brand_mismatch", "lookalike_link"]],
  ["https://winner.web.app/", undefined, ["free_hosting"]],
  ["https://paypal-help.example/", undefined, ["lookalike_link"]],
  ["https://rebrand.ly/abc", undefined, ["short_link"]],
  ["https://notshop.example/", "shop.example.com", ["link_mismatch"]],
  // normal, must stay quiet
  ["http://admin@example.com/", undefined, []],
  ["http://192.168.1.1/", undefined, []],
  ["http://localhost:3000/", undefined, []],
  ["https://click.example.co.uk/", "shop.example.co.uk", []],
  ["https://www.google.co.il/maps", undefined, []],
  ["https://example.com/menu", undefined, []],
  ["https://www.paypal.com/x", "paypal.com", []],
  ["https://help.paypal.com/x", "www.paypal.com", []],
  ["https://example.com/f", "invoice.pdf", []],
  ["https://example.com/f", "Click here to visit paypal.com now", []],
  ["https://EXAMPLE.com/", "Example.COM", []],
  ["https://example.co.il/", "example.co.il", []],
  ["mailto:dana@example.com", "dana@example.com", []],
  ["#top", "Top", []], ["", "", []], ["http://", "x", []],
];

for (const [url, label, expected] of cases) {
  test(`${url} [${label ?? "same"}]`, () => assert.deepEqual(types(url, label), expected));
}

test("the same problem on the same site is reported once", () => {
  const links = Array.from({ length: 500 }, (_, i) => ({ url: "http://192.0.2.7/" + i, label: "x" }));
  assert.equal(checkLinks(links).length, 1);
});

test("hostile input is handled quickly", () => {
  const start = performance.now();
  checkLinks([
    { url: "http://a.example/", label: "a.".repeat(200_000) },
    { url: "http://" + "a.".repeat(200_000), label: "www." + "-".repeat(200_000) },
    ...Array.from({ length: 20_000 }, (_, i) => ({ url: `http://h${i}.top/`, label: "x" })),
  ]);
  assert.ok(performance.now() - start < 1000);
});

test("a proven sender may use tracking links for its own site only", () => {
  const link = (label) => [{ url: "https://tracking.example/abc", label }];
  assert.equal(checkLinks(link("www.shop.example.com"), "example.com").length, 0);
  assert.equal(checkLinks(link("www.paypal.com"), "example.com").length, 1);
  assert.equal(checkLinks(link("www.example.com")).length, 1);
});
