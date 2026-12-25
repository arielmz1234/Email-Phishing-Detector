import { once } from "node:events";
import { Worker } from "node:worker_threads";

export class TooComplexError extends Error {}

// Scans run in separate threads, so a difficult email can't freeze the whole server. Each thread
// loads our code once and then scans one email after another. Loading it takes 100 times longer
// than a scan. Two threads, because our small AWS servers have two processors.
const free = [startThread(), startThread()];
const waiting = [];

export async function runScan(rawEmail, timeLimit = 5000) {
  let thread = free.pop() ?? (await new Promise((myTurn) => waiting.push(myTurn)));
  let answer;

  try {
    answer = await ask(thread, rawEmail, timeLimit);
  } catch (error) {
    thread.terminate(); // it's stuck or broken, so a new one takes its place
    thread = startThread();
    const isEmailsFault = error.name === "AbortError" || error.code === "ERR_WORKER_OUT_OF_MEMORY";
    throw isEmailsFault ? new TooComplexError("The scan needed too much time or memory") : error;
  } finally {
    const next = waiting.shift();
    if (next) next(thread);
    else free.push(thread);
  }

  const { result, error, code } = answer;
  // An EMAX... code means that the email goes over one of the reader's limits.
  if (error) throw code?.startsWith("EMAX") ? new TooComplexError(error.message) : error;
  return result;
}

async function ask(thread, rawEmail, timeLimit) {
  thread.ref(); // the program can't end while a scan is running
  thread.postMessage(rawEmail);
  const [answer] = await once(thread, "message", { signal: AbortSignal.timeout(timeLimit) });
  thread.unref();
  return answer;
}

function startThread() {
  const thread = new Worker(new URL("./scanWorker.js", import.meta.url), {
    resourceLimits: { maxOldGenerationSizeMb: 200 }, // the server has 1 GB for everything
  });
  thread.on("error", () => {}); // without this, a broken thread would stop the whole server
  thread.unref();
  return thread;
}
