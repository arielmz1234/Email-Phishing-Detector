// Sends more and more made-up emails to our own site, and stops by itself when it gets too slow.
import http from "k6/http";
import { check } from "k6";

const SITE = __ENV.SITE;
if (!SITE) throw new Error("Set SITE to the address of our own site");

// Scans per second. Each step lasts a minute, so Grafana gets a number for each one.
const STEPS = (__ENV.STEPS || "5,10,15,20,25,30,40").split(",").map(Number);
const SECONDS = Number(__ENV.SECONDS || 60);

const smallEmail = open("../app/samples/phishing.eml");
const bigEmail = open("../app/samples/normal.eml") + "\nThis is a long, harmless line of text.".repeat(2700); // about 100 KB

export const options = { scenarios: {}, thresholds: {}, summaryTrendStats: ["med", "p(95)", "max"] };

STEPS.forEach((rate, i) => {
  const name = `at_${rate}`;
  const scored = `http_req_duration{scenario:${name},expected_response:true}`; // refused emails are answered fast, so they don't count here
  options.scenarios[name] = {
    executor: "constant-arrival-rate", // new visitors keep coming, even when the site is slow
    rate,
    duration: `${SECONDS}s`,
    startTime: `${i * SECONDS}s`,
    preAllocatedVUs: rate * 5,
    gracefulStop: "10s",
  };
  // Stop the whole test when a step is too slow, or when too many scans fail.
  const stop = { abortOnFail: true, delayAbortEval: "20s" };
  options.thresholds[scored] = [{ threshold: "p(95)<2000", ...stop }];
  options.thresholds[`http_req_failed{scenario:${name}}`] = [{ threshold: "rate<0.05", ...stop }];
});

export default function () {
  // Real emails have different sizes: 1 in 10 is big.
  const email = Math.random() < 0.1 ? bigEmail : smallEmail;
  const answer = http.post(`${SITE}/scan`, email, { headers: { "content-type": "text/plain" } });
  check(answer, { "got a score": (a) => a.status === 200 && a.json("score") !== undefined });
}

export function handleSummary(data) {
  const lines = ["", "scans/second   half faster than   95% faster than   failed"];
  for (const rate of STEPS) {
    const time = data.metrics[`http_req_duration{scenario:at_${rate},expected_response:true}`]?.values;
    const failed = data.metrics[`http_req_failed{scenario:at_${rate}}`]?.values;
    if (!time?.max) continue; // the test stopped before this step
    lines.push(
      `${String(rate).padEnd(15)}${ms(time.med).padEnd(19)}${ms(time["p(95)"]).padEnd(18)}${(failed.rate * 100).toFixed(1)}%`
    );
  }
  const sent = data.metrics.http_reqs.values.count;
  const missed = data.metrics.dropped_iterations?.values.count ?? 0;
  lines.push("", `Sent ${sent} emails. ${missed} more couldn't be sent, because this computer was waiting for answers.`, "");
  return { stdout: lines.join("\n") };
}

const ms = (time) => `${Math.round(time)} ms`;
