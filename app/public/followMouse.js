// Makes the squares and labels inside a box slide away from the mouse.
// Each one moves on its own, and only while the mouse is near it.
const NEAR = 60; // how close the mouse must be, in pixels
const SQUARE = { x: 12, y: 12 }; // the furthest a small square can move, in pixels
const LABEL = { x: 4, y: 8 }; // labels sit close together, so they move less to the sides
const SMOOTHNESS = 200; // milliseconds. Higher is calmer

export function followMouse(box, selector, afterMove = () => {}) {
  const noMotion = matchMedia("(prefers-reduced-motion: reduce)");
  let objects = [];
  let mouse = null; // null means the mouse is outside the box
  let frame = null;
  let lastTime = 0;

  box.addEventListener("pointermove", (event) => {
    if (event.pointerType !== "mouse" || noMotion.matches) return;
    const area = box.getBoundingClientRect();
    mouse = { x: event.clientX - area.left, y: event.clientY - area.top };
    start();
  });
  box.addEventListener("pointerleave", () => (mouse = null)); // everything glides home

  function start() {
    if (frame) return;
    objects = [...box.querySelectorAll(selector)].map((element, index) => ({
      element,
      left: element.offsetLeft,
      top: element.offsetTop,
      width: element.offsetWidth,
      height: element.offsetHeight,
      limit: element.offsetWidth < 20 ? SQUARE : LABEL,
      x: 0,
      y: 0,
    }));
    lastTime = performance.now();
    frame = requestAnimationFrame(move);
  }

  function move(time) {
    // The step depends on the time passed, so the speed is the same on every screen.
    const step = 1 - Math.exp((lastTime - time) / SMOOTHNESS);
    lastTime = time;

    let isMoving = false;
    for (const object of objects) {
      const goal = mouse ? goalFor(object) : { x: 0, y: 0 };
      object.x += (goal.x - object.x) * step;
      object.y += (goal.y - object.y) * step;
      if (Math.hypot(goal.x - object.x, goal.y - object.y) > 0.1) isMoving = true;
    }

    const isHome = !mouse && !isMoving;
    for (const { element, x, y } of objects) element.style.translate = isHome ? "" : `${x}px ${y}px`;
    afterMove();

    // Stop when everything has arrived. The next mouse movement starts it again.
    frame = isHome || !box.isConnected ? null : requestAnimationFrame(move);
  }

  function goalFor({ left, top, width, height, limit }) {
    const toMouseX = mouse.x - (left + width / 2);
    const toMouseY = mouse.y - (top + height / 2);

    // 1 when the mouse is on the object, fading to 0 at NEAR pixels from its edge.
    const outsideX = Math.max(0, Math.abs(toMouseX) - width / 2);
    const outsideY = Math.max(0, Math.abs(toMouseY) - height / 2);
    const closeness = Math.max(0, 1 - Math.hypot(outsideX, outsideY) / NEAR);

    return {
      x: -keepBetween(-limit.x, toMouseX * 0.6, limit.x) * closeness,
      y: -keepBetween(-limit.y, toMouseY * 0.6, limit.y) * closeness,
    };
  }
}

// Draws the dashed lines of "How it works", so they stay attached to the moving labels.
export function drawFlowLines(flow) {
  const [start, ...checks] = flow.querySelectorAll(".tag");
  const end = checks.pop();
  const drawing = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  const lines = document.createElementNS("http://www.w3.org/2000/svg", "path");
  drawing.setAttribute("aria-hidden", "true");
  drawing.append(lines);
  flow.append(drawing);

  function draw() {
    const from = edges(start);
    const to = edges(end);
    const middles = checks.map(edges);
    const upper = (from.bottom + average(middles.map((check) => check.top))) / 2;
    const lower = (to.top + average(middles.map((check) => check.bottom))) / 2;

    // In SVG, M = start here, V = go up or down to, H = go left or right to.
    lines.setAttribute(
      "d",
      middles
        .map(
          ({ x, top, bottom }) =>
            `M${from.x} ${from.bottom}V${upper}H${x}V${top} M${to.x} ${to.top}V${lower}H${x}V${bottom}`
        )
        .join(" ")
    );
  }

  function edges(element) {
    const area = flow.getBoundingClientRect();
    const { left, width, top, bottom } = element.getBoundingClientRect();
    return { x: left + width / 2 - area.left, top: top - area.top, bottom: bottom - area.top };
  }

  // Draw now, and again whenever the box or a label changes size.
  const sizes = new ResizeObserver(draw);
  for (const element of [flow, start, end, ...checks]) sizes.observe(element);
  return draw;
}

const keepBetween = (low, value, high) => Math.max(low, Math.min(value, high));
const average = (numbers) => numbers.reduce((sum, number) => sum + number, 0) / numbers.length;
