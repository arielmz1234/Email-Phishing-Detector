import PHRASES from "./data/phrases.json" with { type: "json" };

export function checkWording({ subject, text }) {
  const content = `${subject} ${text}`
    .replace(/\p{Cf}/gu, "") // invisible characters, sometimes used to hide words
    .replace(/\s+/g, " ")
    .toLowerCase();
  const findings = [];

  for (const [type, { message, phrases }] of Object.entries(PHRASES)) {
    const found = phrases.filter((phrase) => content.includes(phrase));
    if (found.length > 0) {
      const quoted = `"${found.join('", "')}"`;
      findings.push({ type, message: `${message}: ${quoted}`, details: [quoted] });
    }
  }

  return findings;
}
