import { parentPort, workerData } from "node:worker_threads";
import { scanEmail } from "./scanEmail.js";

parentPort.postMessage(await scanEmail(workerData));
