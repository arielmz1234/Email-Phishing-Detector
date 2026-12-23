const PROGRAMS = [
  "exe", "scr", "bat", "cmd", "com", "msi", "js", "vbs", "ps1", "jar", "lnk", "hta", "iso", "img",
];
const MACRO_FILES = ["docm", "xlsm", "pptm"];
const WEB_PAGES = ["html", "htm", "svg"];
const ARCHIVES = ["zip", "rar", "7z"];
const DOCUMENTS = ["pdf", "doc", "docx", "xls", "xlsx", "ppt", "pptx", "txt", "jpg", "png"];

export function checkAttachments(attachments) {
  const findings = [];

  for (const { filename } of attachments) {
    const parts = filename.toLowerCase().trim().split(".");
    const ending = parts.at(-1);
    const add = (type, message) => findings.push({ type, message: `${message}: ${filename}`, details: [filename] });

    if (PROGRAMS.includes(ending)) {
      const disguised = DOCUMENTS.includes(parts.at(-2));
      if (disguised) add("disguised_program", "Program pretending to be a document");
      else add("program_file", "Attachment can run code on your computer");
    } else if (MACRO_FILES.includes(ending)) {
      add("macro_file", "Office file that can run hidden code");
    } else if (WEB_PAGES.includes(ending)) {
      add("web_page_file", "Attached web page, often used for fake logins");
    } else if (ARCHIVES.includes(ending)) {
      add("archive_file", "Compressed file, we can't see what's inside");
    }
  }

  return findings;
}
