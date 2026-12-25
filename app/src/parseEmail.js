import PostalMime from "postal-mime";
import { parseDocument, DomUtils } from "htmlparser2";

// Without attachments. Gmail cuts messages after 0.1 MB, and huge ones would fill the memory.
const MAX_TEXT = 2 * 1024 * 1024;

const HEADER = /^(from|to|subject|date|received|return-path|mime-version):/im;

// Starts with http://, https:// or www., with a name and a dot after the www.
const WRITTEN_LINK = /(?:https?:\/\/|\bwww\.(?=[^\s.<>"']+\.[^\s.<>"']))[^\s<>"']+/gi;

export async function parseEmail(rawEmail) {
  const email = rawEmail.trim();
  const firstBlock = email.split(/\r?\n\r?\n/)[0];

  let input;
  if (HEADER.test(firstBlock)) {
    input = email;
  } else {
    // An empty line at the top means "no headers, this is all body".
    input = "\n" + email;
  }
  const mail = await PostalMime.parse(input);
  if ((mail.html?.length ?? 0) + (mail.text?.length ?? 0) > MAX_TEXT) {
    throw Object.assign(new Error("The email has too much text"), { code: "EMAXTEXT" });
  }

  const html = parseDocument(mail.html ?? "");
  const text = mail.text?.trim() || DomUtils.innerText(html).trim();

  return {
    senderName: mail.from?.name ?? "",
    senderAddress: mail.from?.address?.toLowerCase() ?? "",
    senderCheck: readSenderCheck(mail.headers),
    subject: mail.subject ?? "",
    text,
    links: findLinks(html, text),
    attachments: mail.attachments.map((file) => ({
      filename: file.filename ?? "unnamed",
      type: file.mimeType,
      size: file.content.byteLength,
    })),
  };
}

// The mail provider writes its forgery checks in this header. The first one is the newest.
function readSenderCheck(headers) {
  const header = headers.find(({ key }) => key === "authentication-results")?.value ?? "";
  const parts = header.replace(/\([^()]*\)/g, "").toLowerCase().split(";");

  const resultOf = (check) => {
    const results = parts
      .map((part) => part.trim())
      .filter((part) => part.startsWith(check + "="))
      .map((part) => part.slice(check.length + 1).split(/\s/)[0]);
    return results.includes("pass") ? "pass" : (results[0] ?? "missing");
  };

  return { spf: resultOf("spf"), dkim: resultOf("dkim"), dmarc: resultOf("dmarc") };
}

function findLinks(html, text) {
  const links = DomUtils.getElementsByTagName("a", html)
    .filter((a) => a.attribs.href)
    .map((a) => ({ url: a.attribs.href, label: DomUtils.innerText(a).trim() }));

  const seen = new Set(links.flatMap((link) => [link.url, link.label]));

  for (const match of text.match(WRITTEN_LINK) ?? []) {
    const written = removeEndPunctuation(match);
    if (seen.has(written)) continue;
    seen.add(written);
    // Mail apps make www.example.com clickable too, and open it as http://www.example.com.
    links.push({ url: /^www\./i.test(written) ? "http://" + written : written, label: written });
  }

  return links;
}

function removeEndPunctuation(url) {
  let end = url.length;
  while (".,;:!?)]".includes(url[end - 1])) end--;
  return url.slice(0, end);
}
