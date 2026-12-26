// Turns the README into a page with the website's design: npm run build, then open site/index.html
// through a local server. Every push to main builds and publishes it, see .github/workflows/page.yml.
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { Marked } from "marked";
import { scanEmail } from "../../app/src/scanEmail.js";

const ROOT = join(import.meta.dirname, "../..");
const WEBSITE = join(ROOT, "app/public");
const SITE = join(import.meta.dirname, "site");
const GITHUB = "https://github.com/arielmz1234/Email-Phishing-Detector";
const CHECKS = { sender: "red", links: "purple", wording: "indigo", attachments: "blue", history: "amber" };

const anchors = new Set();
const internalLinks = new Set();

const marked = new Marked({
  renderer: {
    heading({ tokens, depth }) {
      const words = this.parser.parseInline(tokens);
      const id = anchorOf(words);
      anchors.add(id);
      return `<h${depth} id="${id}" class="rise reveal">${words}</h${depth}>\n`;
    },
    link({ href, tokens }) {
      return `<a href="${addressOf(href)}">${this.parser.parseInline(tokens)}</a>`;
    },
    image({ href, text }) {
      return picture(href, escape(text));
    },
    paragraph({ tokens }) {
      const content = this.parser.parseInline(tokens);
      return content.startsWith("<figure") ? content : `<p>${content}</p>\n`;
    },
    code({ text }) {
      return `<div class="code-box"><pre tabindex="0"><code>${escape(text)}</code></pre><button type="button">Copy</button></div>\n`;
    },
    hr: () => "",
  },
  hooks: {
    postprocess: (html) =>
      html
        .replace(/<table>/g, '<div class="table" tabindex="0"><table>')
        .replace(/<\/table>/g, "</table></div>"),
  },
});

const readme = readFileSync(join(ROOT, "README.md"), "utf8").replace(/\r\n/g, "\n");
const [opening, ...chapters] = readme.split(/^(?=## )/m);

// The page has its own title, menu and result, so these parts of the README aren't repeated.
// Neither is the README's link to this page.
const [, introduction, contents] = opening.match(/^# .+\n\n([\s\S]+?)\n\n([\s\S]+)$/m);
const [menu] = contents.match(/^\*\*Contents:\*\*.+$/m);
const summary = contents.replace(menu, "").replace(/^!\[.+\n/m, "").replace(/^\*\*\[Read this as a web page\].+\n/m, "");
const menuLinks = [...menu.matchAll(/\[(?:\d+\. )?(.+?)\]\((#.+?)\)/g)];

const email = readFileSync(join(ROOT, "app/samples/phishing.eml"), "utf8");
const page = readFileSync(join(import.meta.dirname, "template.html"), "utf8")
  .replaceAll("{{github}}", GITHUB)
  .replace("{{menu}}", () => menuLinks.map(([, name, link]) => `<a href="${addressOf(link)}">${name}</a>`).join("\n"))
  .replace("{{introduction}}", () => marked.parseInline(introduction))
  .replace("{{result}}", result(await scanEmail(email)))
  .replace("{{summary}}", () => marked.parse(summary))
  .replace("{{chapters}}", () => chapters.map(chapter).join("\n"));

for (const link of internalLinks) {
  if (!anchors.has(link)) throw new Error(`The README links to #${link}, and there's no such heading`);
}

rmSync(SITE, { recursive: true, force: true });
mkdirSync(SITE);
writeFileSync(join(SITE, "index.html"), page);
for (const file of ["style.css", "frame.svg", "fonts", "motion.js", "followMouse.js"]) {
  cpSync(join(WEBSITE, file), join(SITE, file), { recursive: true });
}
for (const file of ["page.css", "page.js"]) cpSync(join(import.meta.dirname, file), join(SITE, file));
cpSync(join(ROOT, "docs/screenshots"), join(SITE, "docs/screenshots"), { recursive: true });
console.log(`Built: ${chapters.length} chapters, ${internalLinks.size} links inside the page`);

function chapter(markdown) {
  const [, id, words] = marked.parse(markdown.split("\n", 1)[0]).match(/id="(.+?)".*?>(.+?)</);
  const rest = marked.parse(markdown.slice(markdown.indexOf("\n")));
  return `<section class="chapter" id="${id}">\n<h2 class="rise reveal">${words}</h2>\n${rest}</section>`;
}

// The same anchors that GitHub gives the headings, so the README's links work here too.
function anchorOf(html) {
  const words = html.replace(/<[^>]+>/g, "").replace(/&#39;|&quot;|&amp;/g, "");
  return words.toLowerCase().replace(/[^\p{L}\p{N}\s_-]/gu, "").trim().replace(/\s/g, "-");
}

// Links to files lead to GitHub.
function addressOf(href) {
  if (href.startsWith("#")) {
    internalLinks.add(href.slice(1));
    return href;
  }
  if (/^https?:/.test(href)) return href;
  const isFolder = statSync(join(ROOT, href.split("#")[0])).isDirectory();
  return `${GITHUB}/${isFolder ? "tree" : "blob"}/main/${href}`;
}

// The drawings go into the page itself, so their parts can move. A screenshot gets the website's frame.
function picture(file, description) {
  const drawing = join(ROOT, file.replace(".png", ".svg"));
  if (existsSync(drawing)) {
    const name = file.match(/(\w+)\.png$/)[1];
    const svg = readFileSync(drawing, "utf8").replace('id="arrow"', `id="arrow-${name}"`).replaceAll("url(#arrow)", `url(#arrow-${name})`);
    return `<figure class="drawing reveal" role="img" aria-label="${description}" tabindex="0">${svg}</figure>\n`;
  }
  const png = readFileSync(join(ROOT, file));
  const [width, height] = [png.readUInt32BE(16), png.readUInt32BE(20)];
  return `<figure class="frame reveal"><a href="${file}"><img src="${file}" alt="${description}" width="${width}" height="${height}" loading="lazy"></a></figure>\n`;
}

// What the detector really answers for the sample email, drawn like on the website.
function result({ score, verdict, sender, subject, findings }) {
  const rows = Object.entries(CHECKS).map(([check, color], row) => {
    const points = findings.filter((finding) => finding.check === check).reduce((sum, finding) => sum + finding.points, 0);
    const dots = Array.from({ length: 10 }, (_, i) => `<span class="dot${i < Math.ceil(points / 10) ? " on" : ""}" style="--i: ${i}"></span>`);
    return `<div class="chart-row" style="--row: ${row}">
      <div class="dots-row ${color}" role="img" aria-label="${check}: ${points} points">${dots.join("")}</div>
      <span class="tag ${color}">${check[0].toUpperCase() + check.slice(1)}</span>
    </div>`;
  });
  return `<div class="frame"><div class="chart" id="chart">${rows.join("")}</div></div>
    <div class="side">
      <p class="score"><span id="score">${score}</span>/100</p>
      <h2 id="verdict">${verdict}</h2>
      <dl><dt>From</dt><dd>${escape(sender)}</dd><dt>Subject</dt><dd>${escape(subject)}</dd></dl>
      <p class="small">A made-up email with ${findings.length} warning signs</p>
    </div>`;
}

function escape(text) {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}
