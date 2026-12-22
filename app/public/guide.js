// The animated walkthrough: guide.css draws each step, this file picks the step and moves the pointer.
export function setUpGuide() {
  const guide = document.getElementById("guide");
  const screen = document.getElementById("screen");
  const steps = [...document.querySelectorAll("#steps li")];
  const pointer = document.getElementById("pointer");
  const playButton = document.getElementById("play");

  let step = 1;

  function show(newStep) {
    step = newStep;
    screen.dataset.step = step;
    steps.forEach((item, index) => {
      if (index + 1 === step) item.setAttribute("aria-current", "step");
      else item.removeAttribute("aria-current");
    });
    movePointer();
  }

  // Finds what should be clicked in this step and puts the pointer on it, at any screen size.
  function movePointer() {
    const scene = screen.querySelector(`[data-scene~="${step}"]`);
    const target = scene.querySelector(`[data-target="${step}"]`) ?? scene.querySelector("[data-target]");
    const area = screen.getBoundingClientRect();
    const spot = target.getBoundingClientRect();
    pointer.style.left = `${spot.left - area.left + spot.width / 2}px`;
    pointer.style.top = `${spot.top - area.top + spot.height / 2}px`;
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

  steps.forEach((item, index) => {
    item.querySelector("button").addEventListener("click", () => {
      setPlaying(false);
      show(index + 1);
    });
  });

  for (const button of document.querySelectorAll("[data-open-guide]")) {
    button.addEventListener("click", () => {
      guide.showModal();
      setPlaying(true);
      show(1);
    });
  }

  playButton.addEventListener("click", () => setPlaying(guide.classList.contains("is-paused")));
  document.getElementById("close-guide").addEventListener("click", () => guide.close());
}
