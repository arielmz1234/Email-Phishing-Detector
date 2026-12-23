import { setUpCopyButtons } from "./copyAddOn.js";
import { setUpDropArt } from "./dropArt.js";
import { drawFlowLines, followMouse } from "./followMouse.js";
import { setUpGuides } from "./guide.js";
import { loadHistory } from "./historyList.js";
import { setUpMotion } from "./motion.js";
import { showResult } from "./result.js";

const SUPPORTED_FILE = /\.(eml|txt)$/i;
const MAX_SIZE = 10 * 1024 * 1024;
const SHORTEST_CHECK = 1100; // milliseconds, so the animation is seen and doesn't just flash
const find = (id) => document.getElementById(id);

setUpGuides();
setUpCopyButtons();
setUpMotion();
loadHistory();

const flow = document.querySelector(".flow");
followMouse(find("chart"), ".dot, .tag, .small");
followMouse(flow, ".tag", drawFlowLines(flow));

find("file").addEventListener("change", (event) => {
  const file = event.target.files[0];
  dropArt.startFromMiddle();
  if (file) scanFile(file);
  event.target.value = ""; // so the same file can be chosen again
});

find("paste-toggle").addEventListener("click", ({ currentTarget: button }) => {
  button.setAttribute("aria-expanded", button.getAttribute("aria-expanded") === "false");
});

// Escape closes the text box and keeps what was typed. An open walkthrough closes first.
addEventListener("keydown", (event) => {
  const toggle = find("paste-toggle");
  if (event.key !== "Escape" || toggle.getAttribute("aria-expanded") === "false") return;
  if (document.querySelector("dialog[open]")) return;
  if (find("paste-area").contains(document.activeElement)) toggle.focus();
  toggle.setAttribute("aria-expanded", "false");
});

find("scan-form").addEventListener("submit", (event) => {
  event.preventDefault();
  dropArt.startFromMiddle();
  scan(new Blob([find("pasted").value]));
});

const dropBox = find("drop-box");
const dropArt = setUpDropArt(dropBox);

dropBox.addEventListener("dragover", () => {
  if (dropBox.dataset.mode !== "drag") dropArt.setMode("drag");
});
dropBox.addEventListener("dragleave", (event) => {
  if (!dropBox.contains(event.relatedTarget)) dropArt.setMode("idle");
});
dropBox.addEventListener("drop", (event) => {
  const file = event.dataTransfer.files[0];
  dropArt.setMode("idle");
  if (file) scanFile(file);
});

// Without this, a file dropped beside the box would open in the browser and replace our page.
for (const name of ["dragover", "drop"]) {
  addEventListener(name, (event) => event.preventDefault());
}

// The server checks the content too, because a file's name can lie.
function scanFile(file) {
  if (SUPPORTED_FILE.test(file.name)) return scan(file);
  showError(`"${file.name}" isn't supported. Please use an .eml or .txt file.`);
}

let isScanning = false;

async function scan(email) {
  if (isScanning) return;
  if (email.size > MAX_SIZE) return showError("The file is too big (the limit is 10 MB)");

  isScanning = true;
  find("result").hidden = true;
  showStatus("Checking the email...");
  dropArt.setMode("scan");

  try {
    const [response] = await Promise.all([
      fetch("/scan", { method: "POST", body: email }),
      new Promise((resolve) => setTimeout(resolve, SHORTEST_CHECK)),
    ]);
    const answer = await response.json();
    if (!response.ok) return showError(answer.error);
    showStatus(answer.isSaved ? "" : "This check could not be saved to your history.");
    showResult(answer);
    loadHistory();
  } catch {
    showError("Could not reach the server. Please try again.");
  } finally {
    isScanning = false;
    dropArt.setMode("idle");
  }
}

function showStatus(message) {
  find("status").textContent = message;
  find("status").classList.remove("error");
}

function showError(message) {
  showStatus(message);
  find("status").classList.add("error");
  find("result").hidden = true; // so an old result isn't mistaken for this file's
}
