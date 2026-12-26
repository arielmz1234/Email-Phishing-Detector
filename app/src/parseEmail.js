import PostalMime from "postal-mime";
import { parseDocument, DomUtils, ElementType } from "htmlparser2";

// Without attachments. Gmail cuts messages after 0.1 MB, and huge ones would fill the memory.
const MAX_TEXT = 2 * 1024 * 1024;

const HEADER = /^(from|to|subject|date|received|return-path|mime-version):/im;

// Starts with http://, https:// or www., with a name and a dot after the www.
const WRITTEN_LINK = /(?:https?:\/\/|\bwww\.(?=[^\s.<>"']+\.[^\s.<>"']))[^\s<>"']+/gi;

// These can sit in the middle of a word. Any other tag separates what's before it from what's after it.
const INSIDE_WORDS = new Set(["b", "em", "font", "i", "mark", "small", "span", "strong", "sub", "sup", "u", "wbr"]);

export async function parseEmail(rawEmail) {
  const email = rawEmail.trim();
  const firstBlock = email.split(/\r?\n\r?\n/)[0];

  // Pasted text has no headers. An empty line at the top tells the parser that it's all body.
  const mail = await PostalMime.parse(HEADER.test(firstBlock) ? email : "\n" + email);
  if ((mail.html?.length ?? 0) + (mail.text?.length ?? 0) > MAX_TEXT) {
    throw Object.assign(new Error("The email has too much text"), { code: "EMAXTEXT" });
  }

  const html = parseDocument(mail.html ?? "");
  // An email can have a plain version and an HTML one. Mail apps show only one of them, and a scammer
  // can make them different, so both are checked.
  const texts = [mail.text ?? "", readHtml(html)].map((text) => text.trim()).filter(Boolean);

  return {
    senderName: mail.from?.name ?? "",
    senderAddress: mail.from?.address?.toLowerCase() ?? "",
    senderCheck: readSenderCheck(mail.headers),
    subject: mail.subject ?? "",
    texts,
    links: findLinks(html, texts),
    attachments: mail.attachments.map((file) => ({
      filename: file.filename ?? "unnamed",
      type: file.mimeType,
      size: file.content.byteLength,
    })),
  };
}

// The text as a person sees it, so two table cells don't become one word.
function readHtml(node) {
  if (node.type === ElementType.Text) return node.data;
  if (node.type === ElementType.Script || node.type === ElementType.Style) return "";
  const text = (node.children ?? []).map(readHtml).join("");
  return INSIDE_WORDS.has(node.name) ? text : ` ${text} `;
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

function findLinks(html, texts) {
  const links = DomUtils.getElementsByTagName("a", html)
    .filter((a) => a.attribs.href)
    .map((a) => ({ url: a.attribs.href, label: DomUtils.innerText(a).trim() }));

  const seen = new Set(links.flatMap((link) => [link.url, link.label]));

  for (const match of texts.flatMap((text) => text.match(WRITTEN_LINK) ?? [])) {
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
