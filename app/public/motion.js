// Starts the animations in style.css at the right moment.
export function setUpMotion() {
  for (const heading of document.querySelectorAll(".rise")) splitIntoWords(heading);

  // "seen" is added once, the first time something scrolls into view.
  const revealer = new IntersectionObserver((entries) => {
    for (const { target, isIntersecting } of entries) {
      if (isIntersecting) target.classList.add("seen");
    }
  });
  for (const element of document.querySelectorAll(".reveal")) revealer.observe(element);

  addEventListener("scroll", markCurrentPart, { passive: true });
  addEventListener("resize", markCurrentPart);
  markCurrentPart();

  // A click on the menu always lights its own part, until the visitor moves the page again.
  for (const name of ["wheel", "touchmove", "keydown", "pointerdown"]) {
    addEventListener(name, () => (clickedPart = null), { passive: true });
  }
  for (const link of document.querySelectorAll('header a[href^="#"]')) {
    link.addEventListener("click", () => {
      clickedPart = document.getElementById(link.hash.slice(1));
      lightUp(clickedPart);
    });
  }
}

let clickedPart = null;

const scrollRoom = () => document.documentElement.scrollHeight - innerHeight;
const visibleParts = () =>
  [...document.querySelectorAll("main > section, main > form")].filter((part) => !part.hidden);

// Imagine a line that moves from the top of the window to the bottom while you scroll.
// The last part that starts above the line is the current one, so every part gets its turn.
function markCurrentPart() {
  if (clickedPart) return;
  const progress = Math.min(1, scrollY / Math.max(1, scrollRoom() - 2));
  const line = innerHeight * progress;
  const parts = visibleParts();
  lightUp(parts.findLast((part) => part.getBoundingClientRect().top <= line) ?? parts[0]);
}

// Turns on one square in the page and one in the menu.
function lightUp(current) {
  if (current.classList.contains("active")) return;
  for (const part of visibleParts()) part.classList.toggle("active", part === current);

  // The upload box and the result have no menu item of their own, so they count as the first one.
  const links = [...document.querySelectorAll("nav a")];
  const currentLink = links.find((link) => link.hash === `#${current.id}`) ?? links[0];
  for (const link of links) {
    if (link === currentLink) link.setAttribute("aria-current", "true");
    else link.removeAttribute("aria-current");
  }

  // Start both squares at the same moment, so they pulse together.
  for (const animation of document.getAnimations()) {
    if (animation.animationName === "echo") animation.startTime = document.timeline.currentTime;
  }
}

function splitIntoWords(heading) {
  const words = heading.textContent.trim().split(/\s+/);
  heading.replaceChildren(
    ...words.flatMap((word, index) => {
      const mask = document.createElement("span");
      const moving = document.createElement("span");
      mask.className = "word";
      moving.textContent = word;
      moving.style.setProperty("--i", index);
      mask.append(moving);
      return [mask, " "];
    })
  );
}
