import { isIP } from "node:net";

const RARE_ENDINGS = ["zip", "mov", "top", "xyz", "tk", "click", "icu", "gq", "cam", "buzz"];
const SHORTENERS = ["bit.ly", "tinyurl.com", "t.co", "goo.gl", "is.gd", "cutt.ly", "ow.ly"];
const LOOKS_LIKE_ADDRESS = /^(https?:\/\/|www\.)|\.(com|org|net|gov|edu|io|il)(\/|$)/i;

export function checkLinks(links, provenSite = null) {
  const findings = new Map();

  for (const { url, label } of links) {
    const host = siteOf(url);
    if (!host) continue;
    const add = (type, message, details = [host]) =>
      findings.set(type + host, { type, message, details, url });

    if (isIP(host.replace(/[\[\]]/g, ""))) {
      add("ip_link", `Link goes to a bare IP address (${host}) instead of a website name`);
    }
    if (RARE_ENDINGS.includes(host.split(".").at(-1))) {
      add("rare_ending", `Website ending is often used in scams: ${host}`);
    }
    if (SHORTENERS.includes(host)) {
      add("short_link", `Shortened link hides where it really goes: ${host}`);
    }
    if (host.includes("xn--")) {
      add("odd_letters", `Website name uses special letters that can imitate others: ${host}`);
    }
    if (URL.parse(url).username) {
      add("at_sign", `Everything before the @ is a disguise, the link really goes to ${host}`);
    }

    const shownHost = hostInLabel(label);
    // A proven sender may show its own site while using a tracking link.
    const isOwnSite = provenSite && shownHost && sameSite(shownHost, provenSite);
    if (shownHost && !sameSite(shownHost, host) && !isOwnSite) {
      add("link_mismatch", `Link shows ${shownHost} but goes to ${host}`, [shownHost, host]);
    }
  }

  return [...findings.values()];
}

// The website's name, or null when it isn't a web link (such as "mailto:").
export function siteOf(url) {
  const address = URL.parse(url);
  const isWeb = address && ["http:", "https:"].includes(address.protocol);
  return isWeb ? withoutWww(address.hostname) : null;
}

function hostInLabel(label) {
  if (/\s/.test(label) || !LOOKS_LIKE_ADDRESS.test(label)) return null;
  const address = URL.parse(/^https?:/i.test(label) ? label : "http://" + label);
  return address && withoutWww(address.hostname);
}

export function sameSite(a, b) {
  return a === b || a.endsWith("." + b) || b.endsWith("." + a);
}

function withoutWww(host) {
  return host.replace(/^www\./, "");
}
