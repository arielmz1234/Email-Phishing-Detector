// Sends more and more made-up emails to our own site, and stops by itself when it gets too slow.
import http from "k6/http";
import exec from "k6/execution";
import { Rate, Trend } from "k6/metrics";

const SITE = __ENV.SITE;
if (!SITE) throw new Error("Set SITE to the address of our own site");

// Scans per second. Each step lasts a minute, so Grafana gets a number for each one.
const STEPS = (__ENV.STEPS || "5,10,15,20,25,30,40").split(",").map(Number);
const SECONDS = Number(__ENV.SECONDS || 60);

const WARM_UP = SECONDS / 3; // the first part of each step isn't judged, only what the site can hold for longer

const time = new Trend("scan_time", true); // only emails that got a score: refusing one is fast
const failed = new Rate("scan_failed");

const smallEmail = open("../app/samples/phishing.eml");
const bigEmail = open("../app/samples/normal.eml") + "\nThis is a long, harmless line of text.".repeat(2700); // about 100 KB

export const options = { scenarios: {}, thresholds: {}, summaryTrendStats: ["med", "p(95)", "max"] };

STEPS.forEach((rate, i) => {
  const name = `at_${rate}`;
  options.scenarios[name] = {
    executor: "constant-arrival-rate", // new visitors keep coming, even when the site is slow
    rate,
    duration: `${SECONDS}s`,
    startTime: `${i * SECONDS}s`,
    preAllocatedVUs: rate * 5,
    gracefulStop: "10s",
  };
  // Stop the whole test when a step is too slow, or when too many scans fail.
  options.thresholds[`scan_time{scenario:${name}}`] = [{ threshold: "p(95)<2000", abortOnFail: true }];
  options.thresholds[`scan_failed{scenario:${name}}`] = [{ threshold: "rate<0.05", abortOnFail: true }];
});

export default function () {
  // Real emails have different sizes: 1 in 10 is big.
  const email = Math.random() < 0.1 ? bigEmail : smallEmail;
  const answer = http.post(`${SITE}/scan`, email, { headers: { "content-type": "text/plain" } });

  if (Date.now() - exec.scenario.startTime < WARM_UP * 1000) return;
  const worked = answer.status === 200 && answer.json("score") !== undefined;
  failed.add(!worked);
  if (worked) time.add(answer.timings.duration);
}

export function handleSummary(data) {
  const lines = ["", "scans/second   half faster than   95% faster than   failed"];
  for (const rate of STEPS) {
    const took = data.metrics[`scan_time{scenario:at_${rate}}`]?.values;
    const errors = data.metrics[`scan_failed{scenario:at_${rate}}`]?.values;
    if (!errors?.passes && !errors?.fails) continue; // the test stopped before this step
    lines.push(
      `${String(rate).padEnd(15)}${ms(took.med).padEnd(19)}${ms(took["p(95)"]).padEnd(18)}${(errors.rate * 100).toFixed(1)}%`
    );
  }
  const sent = data.metrics.http_reqs.values.count;
  const missed = data.metrics.dropped_iterations?.values.count ?? 0;
  lines.push("", `Sent ${sent} emails. ${missed} more couldn't be sent, because this computer was waiting for answers.`, "");
  return { stdout: lines.join("\n") };
}

const ms = (milliseconds) => `${Math.round(milliseconds)} ms`;
