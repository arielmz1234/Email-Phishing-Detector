import GROUPS from "./data/phrases.json" with { type: "json" };

// "verify|confirm ... account|password" means one of the first words, up to four words in
// between, and then one of the last ones. So one line covers hundreds of sentences.
const PATTERNS = Object.entries(GROUPS).map(([type, { message, patterns }]) => ({
  type,
  message,
  regex: new RegExp(patterns.map(toRegex).join("|"), "gu"),
}));

// Nobody reads further: Gmail itself hides everything after the first 102 KB of an email.
const READ_LENGTH = 100_000;

export function checkWording({ subject, texts }) {
  const content = [subject, ...texts.map((text) => text.slice(0, READ_LENGTH))]
    .join(" . ")
    .replace(/\p{Cf}/gu, "") // invisible characters, sometimes used to hide words
    .normalize("NFKC") // turns decorative letters into normal ones
    .replace(/\s+/g, " ")
    .toLowerCase();

  return PATTERNS.flatMap(({ type, message, regex }) => {
    const found = [...new Set(content.match(regex))].slice(0, 3);
    if (found.length === 0) return [];
    const quoted = `"${found.map((words) => words.trim().slice(0, 80)).join('", "')}"`;
    return [{ type, message: `${message}: ${quoted}`, details: [quoted] }];
  });
}

function toRegex(pattern) {
  const words = pattern.split(" ").map((part) => (part === "..." ? "(?:[^ .,;:!?]+ ){0,4}" : `(?:${part}) `));
  // Whole words only. A Hebrew word may start with a letter like "the" or "and".
  return `(?<![\\p{L}\\p{N}])[והבלכמש]?${words.join("").slice(0, -1)}(?![\\p{L}\\p{N}'’])`;
}
