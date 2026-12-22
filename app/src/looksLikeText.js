// These start with readable characters, so they need their own check.
const OTHER_FORMATS = ["%PDF-", "{\\rtf"];

// An email is plain text. Images, zip, Word and program files have a zero character near the
// start, which plain text never has. The file's name can lie, so we look at the content.
export function looksLikeText(content) {
  const start = content.slice(0, 1000).trimStart();
  return !start.includes("\0") && !OTHER_FORMATS.some((format) => start.startsWith(format));
}
