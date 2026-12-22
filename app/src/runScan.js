import { Worker } from "node:worker_threads";

export class TooComplexError extends Error {}

const SCANS_AT_ONCE = 2; // our small AWS servers have two processors
let running = 0;
const waiting = [];

// More scans at once would only slow each other down and fill the memory, so the rest wait.
export async function runScan(rawEmail, timeLimit) {
  if (running < SCANS_AT_ONCE) running++;
  else await new Promise((myTurn) => waiting.push(myTurn));

  try {
    return await scanInWorker(rawEmail, timeLimit);
  } finally {
    const next = waiting.shift();
    if (next) next(); // hands over this place
    else running--;
  }
}

// Scans in a separate thread, so a difficult email can't freeze the whole server.
function scanInWorker(rawEmail, timeLimit = 5000) {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL("./scanWorker.js", import.meta.url), {
      workerData: rawEmail,
    });

    const timer = setTimeout(() => {
      reject(new TooComplexError(`Scan took longer than ${timeLimit} ms`));
      worker.terminate();
    }, timeLimit);

    worker.once("message", resolve);
    worker.once("error", (error) => {
      // The email reader uses EMAX... codes when an email goes over one of its limits.
      const overLimit = error.code?.startsWith("EMAX");
      reject(overLimit ? new TooComplexError(error.message) : error);
    });
    worker.once("exit", () => {
      clearTimeout(timer);
      reject(new Error("Scan stopped without a result")); // ignored if we already have one
    });
  });
}
