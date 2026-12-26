import { followMouse } from "./followMouse.js";
import { setUpMotion } from "./motion.js";

// Each part of a drawing gets its turn: from top to bottom, and from left to right.
for (const svg of document.querySelectorAll(".drawing svg")) {
  const { width, height } = svg.viewBox.baseVal;
  for (const part of svg.querySelectorAll(":scope > :not(defs)")) {
    const { x, y } = part.getBBox();
    part.style.setProperty("--turn", `${Math.round((y / height) * 800 + (x / width) * 250)}ms`);
  }
}

setUpMotion();
followMouse(document.getElementById("chart"), ".dot, .tag, .small");

// The dashed lines move only while their drawing is on the screen.
const watcher = new IntersectionObserver((entries) => {
  for (const { target, isIntersecting } of entries) target.classList.toggle("on-screen", isIntersecting);
});
for (const drawing of document.querySelectorAll(".drawing")) watcher.observe(drawing);

for (const button of document.querySelectorAll(".code-box button")) {
  button.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(button.previousElementSibling.textContent);
      button.textContent = "Copied";
    } catch {
      button.textContent = "Try again";
    }
    setTimeout(() => (button.textContent = "Copy"), 2000);
  });
}
