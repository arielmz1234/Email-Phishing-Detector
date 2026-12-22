// The moving squares behind the drop box, drawn on a canvas.
// Hover: they ripple around the mouse. Dragging a file: they fill the box. Checking: they shimmer.
const GAP = 13;
const COLORS = ["#8cc4e8", "#4fa3dc", "#177ee5", "#4fb3bf", "#8f86ea", "#b893dd"];
const REACH = { idle: 0, hover: 130, drag: 420, scan: 900 }; // how far the squares spread, in pixels
const TEXT = { idle: "Choose an email file", drag: "Drop it here", scan: "Checking..." };

export function setUpDropArt(box) {
  const canvas = document.createElement("canvas");
  const pen = canvas.getContext("2d");
  const mouse = { x: 0, y: 0 };
  const noMotion = matchMedia("(prefers-reduced-motion: reduce)");

  let mode = "idle";
  let isHovering = false;
  let reach = 0;
  let frame = null;

  canvas.setAttribute("aria-hidden", "true");
  box.prepend(canvas);

  box.addEventListener("pointermove", (event) => moveMouse(event));
  box.addEventListener("dragover", (event) => moveMouse(event));
  box.addEventListener("pointerenter", (event) => {
    moveMouse(event);
    isHovering = event.pointerType === "mouse";
    if (mode === "idle") setMode("idle");
  });
  box.addEventListener("pointerleave", () => (isHovering = false));

  function moveMouse(event) {
    const area = box.getBoundingClientRect();
    mouse.x = event.clientX - area.left;
    mouse.y = event.clientY - area.top;
  }

  function setMode(newMode) {
    mode = newMode;
    box.dataset.mode = mode;
    box.querySelector(".tag").textContent = TEXT[mode];
    if (!frame && !noMotion.matches) frame = requestAnimationFrame(draw);
  }

  function draw(time) {
    const { clientWidth: width, clientHeight: height } = box;
    const sharpness = devicePixelRatio;
    if (canvas.width !== Math.round(width * sharpness) || canvas.height !== Math.round(height * sharpness)) {
      canvas.width = Math.round(width * sharpness);
      canvas.height = Math.round(height * sharpness);
    }
    pen.setTransform(sharpness, 0, 0, sharpness, 0, 0);
    pen.clearRect(0, 0, width, height);

    const goal = mode === "idle" && isHovering ? REACH.hover : REACH[mode];
    reach += (goal - reach) * 0.07; // move a little closer to the goal in every frame

    const seconds = time / 1000;
    for (let x = GAP / 2; x < width; x += GAP) {
      for (let y = GAP / 2; y < height; y += GAP) drawSquare(x, y, width, height, seconds);
    }

    // Stop drawing once everything has faded out, so an idle page uses no power.
    const isDone = goal === 0 && reach < 1;
    if (isDone) pen.clearRect(0, 0, width, height);
    frame = isDone ? null : requestAnimationFrame(draw);
  }

  function drawSquare(x, y, width, height, seconds) {
    const distance = Math.hypot(x - mouse.x, y - mouse.y);
    const nearMouse = Math.max(0, 1 - distance / (reach + 1));
    if (nearMouse === 0) return;

    // Three slow waves added together look like water.
    const wave =
      Math.sin(x * 0.021 + seconds * 1.7) +
      Math.sin(y * 0.03 - seconds * 1.3) +
      Math.sin((x + y) * 0.016 + seconds * 2.1);
    const height01 = (wave + 3) / 6;

    // Keep the middle calm, so the text stays easy to read.
    const fromMiddle = Math.hypot((x - width / 2) / (width * 0.42), (y - height / 2) / (height * 0.3));
    const calm = Math.min(1, Math.max(0.06, fromMiddle - 0.55));

    const strength = Math.min(1, nearMouse * 1.6) * calm * height01;
    const size = strength * GAP * 0.95;
    if (size < 0.6) return;

    pen.globalAlpha = Math.min(1, 0.25 + strength);
    pen.fillStyle = COLORS[Math.floor(height01 * COLORS.length * 0.999)];
    pen.fillRect(x - size / 2, y - size / 2, size, size);
  }

  return {
    setMode,
    // Without a mouse position (a chosen or pasted email), the squares start from the middle.
    startFromMiddle() {
      mouse.x = box.clientWidth / 2;
      mouse.y = box.clientHeight / 2;
    },
  };
}
