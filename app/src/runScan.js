import { Worker } from "node:worker_threads";

export class TooComplexError extends Error {}

// Scans in a separate thread, so a difficult email can't freeze the whole server.
export function runScan(rawEmail, timeLimit = 5000) {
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
