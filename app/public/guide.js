// The animated walkthroughs: guide.css draws each step, this file picks the step and moves the pointer.
export function setUpGuides() {
  for (const guide of document.querySelectorAll("dialog.guide")) setUpGuide(guide);
}

function setUpGuide(guide) {
  const screen = guide.querySelector(".screen");
  const steps = [...guide.querySelectorAll(".steps li")];
  const pointer = guide.querySelector(".pointer");
  const playButton = guide.querySelector(".play");

  let step = 1;

  function show(newStep) {
    step = newStep;
    screen.dataset.step = step;
    for (const scene of screen.querySelectorAll(".scene")) {
      scene.classList.toggle("on", scene.matches(`[data-scene~="${step}"]`));
    }
    steps.forEach((item, index) => {
      if (index + 1 === step) item.setAttribute("aria-current", "step");
      else item.removeAttribute("aria-current");
    });
    movePointer();
  }

  // Finds what should be clicked in this step and puts the pointer on it, at any screen size.
  function movePointer() {
    const target =
      screen.querySelector(`.scene.on [data-target="${step}"]`) ??
      screen.querySelector('.scene.on [data-target=""]');
    const area = screen.getBoundingClientRect();
    const spot = target.getBoundingClientRect();
    pointer.style.left = `${spot.left - area.left + spot.width / 2}px`;
    pointer.style.top = `${spot.top - area.top + spot.height / 2}px`;
    // Two names for the same click, because an animation starts again only when its name changes.
    pointer.style.animationName = step % 2 ? "click-a" : "click-b";
  }

  function setPlaying(isPlaying) {
    guide.classList.toggle("is-paused", !isPlaying);
    playButton.setAttribute("aria-label", isPlaying ? "Pause" : "Play");
  }

  // guide.css fills the squares of the current step. When they're full, go to the next step.
  // Someone who turned animations off gets no filling, so the steps wait for a click.
  guide.addEventListener("animationend", (event) => {
    if (event.animationName === "fill") show((step % steps.length) + 1);
  });

  // The Copy buttons are inside the steps, so a click on them stops at their step too.
  steps.forEach((item, index) => {
    item.addEventListener("click", () => {
      setPlaying(false);
      show(index + 1);
    });
  });

  for (const button of document.querySelectorAll(`[data-open-guide="${guide.id}"]`)) {
    button.addEventListener("click", () => {
      guide.showModal();
      setPlaying(true);
      show(1);
    });
  }

  playButton.addEventListener("click", () => setPlaying(guide.classList.contains("is-paused")));
  guide.querySelector(".close-guide").addEventListener("click", () => guide.close());
}
