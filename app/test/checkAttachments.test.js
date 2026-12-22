import test from "node:test";
import assert from "node:assert/strict";
import { checkAttachments } from "../src/checkAttachments.js";

const cases = [
  ["invoice.pdf.exe", ["disguised_program"]],
  ["setup.EXE", ["program_file"]],
  ["report.docm", ["macro_file"]],
  ["login.html", ["web_page_file"]],
  ["photos.zip", ["archive_file"]],
  ["invoice.pdf", []],
  ["report.v2.docx", []],
  ["unnamed", []],
];

for (const [filename, expected] of cases) {
  test(filename, () => {
    assert.deepEqual(checkAttachments([{ filename }]).map((f) => f.type), expected);
  });
}
