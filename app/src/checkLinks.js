import { BlockList, isIP } from "node:net";
import { parse } from "tldts";
import { imitatedBrand, withAllParents } from "./imitatedBrand.js";
import BRANDS from "./data/brands.json" with { type: "json" };
import SHORT_LINKS from "./data/shortLinks.json" with { type: "json" }; // from Apache SpamAssassin

// At least 4 times more common in a list of 393,000 phishing sites than in the top million websites.
// "zip" and "mov" are here because they look like files.
const RARE_ENDINGS = [
  "gq", "tk", "cf", "ga", "ml", "icu", "sbs", "top", "cyou", "cfd", "click", "buzz", "vip", "xyz", "cam", "zip", "mov",
];
// Without Facebook: honest newsletters often show their own Facebook page.
const BRAND_SITES = new Set(Object.values(BRANDS).flat().filter((site) => !site.startsWith("facebook.")));
const SHARED = { allowPrivateDomains: true }; // one.web.app and two.web.app have different owners

// Addresses inside a home or an office, which can't lead to a stranger's website.
const HOME_ADDRESSES = new BlockList();
for (const [start, bits] of [["0.0.0.0", 8], ["10.0.0.0", 8], ["127.0.0.0", 8], ["172.16.0.0", 12], ["192.168.0.0", 16]]) {
  HOME_ADDRESSES.addSubnet(start, bits);
}

const LOOKS_LIKE_ADDRESS = /^(https?:\/\/|www\.)|\.(com|org|net|gov|edu|io|il)(\/|$)/i;

export function checkLinks(links, provenSite = null) {
  const findings = new Map();

  for (const { url, label } of links) {
    const host = siteOf(url);
    if (!host) continue;
    const add = (type, message, details = [host]) =>
      findings.set(type + host, { type, message, details, url });

    if (isIP(host.replace(/[\[\]]/g, "")) && !HOME_ADDRESSES.check(host)) {
      add("ip_link", `Link goes to a bare IP address (${host}) instead of a website name`);
    }
    if (RARE_ENDINGS.includes(host.split(".").at(-1))) {
      add("rare_ending", `Website ending is often used in scams: ${host}`);
    }
    if (SHORT_LINKS.includes(host)) {
      add("short_link", `Shortened link hides where it really goes: ${host}`);
    }
    if (isSharedService(host)) {
      add("free_hosting", `Link goes to a service where anyone can open a page: ${host}`);
    }
    const brand = provenSite && sameSite(host, provenSite) ? null : imitatedBrand(host);
    if (brand) {
      add("lookalike_link", `Website name imitates ${brand}: ${host}`, [host, brand]);
    }
    if (host.includes("xn--")) {
      add("odd_letters", `Website name uses special letters that can imitate others: ${host}`);
    }
    // In paypal.com@evil.com the first part looks like a website. In admin@example.com it doesn't.
    if (URL.parse(url).username.includes(".")) {
      add("at_sign", `Everything before the @ is a disguise, the link really goes to ${host}`);
    }

    const shownHost = hostInLabel(label);
    // A proven sender may show its own site while using a tracking link.
    const isOwnSite = provenSite && shownHost && sameSite(shownHost, provenSite);
    if (shownHost && !sameSite(shownHost, host) && !isOwnSite) {
      // Newsletters do this too, to count clicks, but rarely with a brand's name.
      const isBrand = withAllParents(shownHost).some((name) => BRAND_SITES.has(name));
      add(isBrand ? "brand_mismatch" : "link_mismatch", `Link shows ${shownHost} but goes to ${host}`, [shownHost, host]);
    }
  }

  return [...findings.values()];
}

// The website's name, or null when it isn't a web link (such as "mailto:").
export function siteOf(url) {
  const address = URL.parse(url);
  const isWeb = address && ["http:", "https:"].includes(address.protocol);
  // Real names are at most 253 characters, so a longer one can't lead anywhere.
  return isWeb && address.hostname.length <= 253 ? withoutWww(address.hostname) : null;
}

// Services where anyone can open a page or an address, like name.web.app. They come from the Public
// Suffix List inside tldts. Governments have a few too, like service.gov.uk, and those are safe.
export function isSharedService(domain) {
  const { isPrivate, publicSuffix } = parse(domain, SHARED);
  return isPrivate && !/\.gov(\.|$)/.test("." + publicSuffix);
}

function hostInLabel(label) {
  if (/\s/.test(label) || !LOOKS_LIKE_ADDRESS.test(label)) return null;
  const address = URL.parse(/^https?:/i.test(label) ? label : "http://" + label);
  return address && withoutWww(address.hostname);
}

// The same site, or two parts of it, like shop.example.co.il and mail.example.co.il.
export function sameSite(a, b) {
  const owner = parse(a, SHARED).domain;
  return a === b || a.endsWith("." + b) || b.endsWith("." + a) || (owner && owner === parse(b, SHARED).domain);
}

function withoutWww(host) {
  return host.replace(/^www\./, "");
}
