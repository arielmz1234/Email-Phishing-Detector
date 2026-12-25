import { parentPort } from "node:worker_threads";
import { scanEmail } from "./scanEmail.js";

parentPort.on("message", async (rawEmail) => {
  try {
    parentPort.postMessage({ result: await scanEmail(rawEmail) });
  } catch (error) {
    // Sent back as an answer, so the thread stays alive for the next email.
    parentPort.postMessage({ error, code: error.code });
  }
});
