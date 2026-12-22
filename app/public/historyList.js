import { make, showResult } from "./result.js";

const FIRST_ROWS = 5;
const DATE = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
const COLORS = { "Likely phishing": "red", Suspicious: "amber" };

const find = (id) => document.getElementById(id);

export async function loadHistory() {
  try {
    const response = await fetch("/history");
    if (!response.ok) throw new Error();
    showRows(await response.json());
  } catch {
    find("history-note").textContent = "Your history isn't available right now. You can still check emails.";
  }
}

find("history-more").addEventListener("click", () => {
  for (const row of find("history-rows").children) row.hidden = false;
  find("history-more").hidden = true;
});

function showRows(checks) {
  find("history-note").textContent =
    checks.length === 0
      ? "Nothing here yet. Your checks will appear here."
      : "Your last checks. Only this browser can see them, and the email's text is never saved.";

  find("history-rows").replaceChildren(...checks.map(historyRow));
  find("history-more").hidden = checks.length <= FIRST_ROWS;
  find("history-more").textContent = `Show all ${checks.length}`;
}

function historyRow(check, index) {
  const about = make("span", "about");
  const subject = make("span", "", check.subject || "No subject");
  const sender = make("span", "small", check.sender || "Pasted text");
  subject.dir = sender.dir = "auto";
  about.append(subject, sender);

  const button = make("button", "");
  button.type = "button";
  button.append(
    make("time", "small", DATE.format(new Date(check.checkedAt))),
    about,
    make("span", `tag ${COLORS[check.verdict] ?? "green"}`, `${check.score}/100`)
  );
  button.addEventListener("click", () => showResult(check));

  const row = make("li", "");
  row.hidden = index >= FIRST_ROWS;
  row.append(button);
  return row;
}
