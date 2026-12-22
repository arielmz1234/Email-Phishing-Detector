const CHECKS = [
  { id: "sender", name: "Sender", color: "red", needsOriginal: true },
  { id: "links", name: "Links", color: "purple" },
  { id: "wording", name: "Wording", color: "indigo" },
  { id: "attachments", name: "Attachments", color: "blue", needsOriginal: true },
  { id: "history", name: "History", color: "amber" },
];
const DOTS = 10; // each dot is worth 10 points

const find = (id) => document.getElementById(id);

// textContent never runs HTML, so a malicious email can't put code in our page.
export function make(tag, className, text = "") {
  const element = document.createElement(tag);
  element.className = className;
  element.textContent = text;
  return element;
}

export function showResult({ sender, subject, score, verdict, findings, isPartial, isSaved }) {
  // Checks opened from the history don't have "isSaved", only new ones do.
  const notChecked = CHECKS.filter(
    ({ id, needsOriginal }) => (isPartial && needsOriginal) || (id === "history" && isSaved === false)
  );

  find("verdict").textContent = verdict;
  find("score").textContent = score;
  find("sender").textContent = sender || "Unknown";
  find("subject").textContent = subject || "None";
  find("partial").hidden = !isPartial;
  find("findings-title").textContent =
    findings.length === 0 ? "No warning signs found" : `Warning signs found: ${findings.length}`;

  find("chart").replaceChildren(...CHECKS.map((check, row) => chartRow(check, row, findings, notChecked.includes(check))));
  find("findings").replaceChildren(...findings.map(findingRow));
  find("findings").hidden = findings.length === 0;

  const result = find("result");
  result.dataset.level = score >= 60 ? "high" : score >= 30 ? "medium" : "low";
  result.hidden = false;
  result.focus({ preventScroll: true });
  result.scrollIntoView();
}

function chartRow({ id, name, color }, row, findings, isNotChecked) {
  const points = findings
    .filter((finding) => finding.check === id)
    .reduce((sum, finding) => sum + finding.points, 0);

  const line = make("div", "chart-row");
  line.style.setProperty("--row", row);

  if (isNotChecked) {
    line.append(make("span", "small", "not checked"), make("span", `tag ${color}`, name));
    return line;
  }

  const dots = make("div", `dots-row ${color}`);
  dots.setAttribute("role", "img");
  dots.setAttribute("aria-label", `${name}: ${points} points`);
  for (let i = 0; i < DOTS; i++) {
    const dot = make("span", i < Math.ceil(points / 10) ? "dot on" : "dot");
    dot.style.setProperty("--i", i);
    dots.append(dot);
  }

  line.append(dots, make("span", `tag ${color}`, name));
  return line;
}

function findingRow({ check, message, points }, index) {
  const { name, color } = CHECKS.find(({ id }) => id === check);
  const row = make("li", "");
  row.style.setProperty("--i", index);

  const text = make("span", "message", message);
  text.dir = "auto";
  row.append(make("span", `tag ${color}`, name), text, make("span", "points", points ? `+${points}` : ""));
  return row;
}
