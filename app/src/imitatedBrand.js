import BRANDS from "./data/brands.json" with { type: "json" };
import COMMON_SITES from "./data/commonSites.json" with { type: "json" };
import REAL_BRAND_SITES from "./data/realBrandSites.json" with { type: "json" };
import REAL_WORDS from "./data/realWords.json" with { type: "json" };

const LOOKALIKES = {
  0: "o", 1: "l", 3: "e", 5: "s", rn: "m", vv: "w",
  а: "a", е: "e", о: "o", р: "p", с: "c", і: "i", // Cyrillic letters
};

// These names are also ordinary words, parts of them (stripes, revolution, multicloud), or common in
// the names of honest sites (youtubers), so only the exact word counts.
const EXACT_ONLY = new Set([
  "booking", "calonline", "citrix", "electrum", "etrade", "hostinger", "interac", "intuit",
  "medicare", "minecraft", "nintendo", "norton", "revolut", "samsung", "schwab", "stripe", "twitch",
  "usbank", "youtube",
]);

const ALL_NAMES = new Set(Object.keys(BRANDS));
const SHORTEST = Math.min(...[...ALL_NAMES].map((name) => name.length));
// Short names are too easy to find by accident: "visa" is inside "advisable".
const LONG_NAMES = [...ALL_NAMES].filter((name) => name.length >= 6 && !EXACT_ONLY.has(name));
const REAL_SITES = new Set([...Object.values(BRANDS).flat(), ...COMMON_SITES, ...REAL_BRAND_SITES]);
const KNOWN_WORDS = new Set([...REAL_WORDS, ...ALL_NAMES]);

const LETTERS_OF_NAMES = LONG_NAMES.map(lettersOf);

// Which brand does this website's name copy, if any?
export function imitatedBrand(domain) {
  return isRealSite(domain) ? null : brandIn(wordsOf(domain));
}

export const isRealSite = (domain) => withAllParents(domain).some((name) => REAL_SITES.has(name));

// First a brand's exact name, then a name inside a longer word (paypalhelp), then a misspelled one.
export function brandIn(words) {
  const text = words.join(" ");
  return (
    words.find((word) => ALL_NAMES.has(word)) ??
    LONG_NAMES.find((brand) => text.includes(brand)) ??
    words.map(misspelledBrand).find(Boolean) ??
    null
  );
}

// The words in a site's name, as written, with imitating letters turned into the real ones,
// and without dashes: login.wells-fargo.example -> login, wells, fargo, wellsfargo.
// The ending isn't included: only Barclays can open sites that end with .barclays.
export function wordsOf(domain) {
  const name = domain.replace(/\.[^.]*$/, "");
  const words = [name, withoutDisguise(name)].flatMap((text) => [
    ...text.split(/[.-]/),
    ...text.replaceAll("-", "").split("."),
  ]);
  return [...new Set(words)].filter((word) => word.length >= SHORTEST);
}

// paypa1 -> paypal
export const withoutDisguise = (text) => text.replace(/rn|vv|[0135аеорсі]/g, (found) => LOOKALIKES[found]);

// A mistake is one letter changed, added or removed, or two neighbours swapped. Long names may have two.
export function misspelledBrand(word) {
  if (KNOWN_WORDS.has(word)) return undefined; // finance is a real word, and not a bad copy of binance
  const letters = lettersOf(word);
  return LONG_NAMES.find((brand, i) => {
    const allowed = brand.length >= 8 && word[0] === brand[0] ? 2 : 1;
    if (Math.abs(word.length - brand.length) > allowed) return false;
    // One mistake takes away one letter and adds one, so with more differences there's no need to count.
    if (countBits(letters ^ LETTERS_OF_NAMES[i]) > allowed * 2) return false;
    return countMistakes(word, brand, allowed) <= allowed;
  });
}

// Which letters a word has, as one number: a turns on the first bit, b the second, and so on.
function lettersOf(word) {
  let letters = 0;
  for (let i = 0; i < word.length; i++) letters |= 1 << word.charCodeAt(i) % 32;
  return letters;
}

function countBits(number) {
  let count = 0;
  for (let rest = number; rest !== 0; rest &= rest - 1) count++;
  return count;
}

// The Damerau-Levenshtein distance: the fewest mistakes that turn one word into the other.
// It stops as soon as there are more than allowed, because then the exact number doesn't matter.
function countMistakes(a, b, allowed) {
  let twoBack = [];
  let previous = Array.from({ length: b.length + 1 }, (_, j) => j);

  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    let fewest = i;
    for (let j = 1; j <= b.length; j++) {
      const changed = previous[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1);
      row[j] = Math.min(previous[j] + 1, row[j - 1] + 1, changed);
      const isSwapped = i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1];
      if (isSwapped) row[j] = Math.min(row[j], twoBack[j - 2] + 1);
      fewest = Math.min(fewest, row[j]);
    }
    if (fewest > allowed) return Infinity;
    [twoBack, previous] = [previous, row];
  }
  return previous[b.length];
}

// login.example.com -> login.example.com, example.com, com
export function withAllParents(domain) {
  const parts = domain.split(".");
  return parts.map((_, i) => parts.slice(i).join("."));
}
