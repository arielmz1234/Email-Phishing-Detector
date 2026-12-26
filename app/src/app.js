import { randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";
import express from "express";
import helmet from "helmet";
import { addHistoryCheck } from "./checkHistory.js";
import { addKnownSiteCheck } from "./knownSites.js";
import { looksLikeText } from "./looksLikeText.js";
import { runScan, TooComplexError } from "./runScan.js";
import { readVisitor, rememberVisitor } from "./visitor.js";

const PUBLIC_FOLDER = fileURLToPath(new URL("../public", import.meta.url));

const MB = 1024 * 1024;
const MAX_EMAIL = 10 * MB;
// Limits for one server, counting emails that are being scanned and emails that wait.
const MAX_OPEN_SCANS = 40;
const MAX_OPEN_BYTES = 20 * MB;
// Results that wait for the database. They're small, because the email itself is no longer in memory.
const MAX_OPEN_SAVES = 200;

export function createApp(log, history, knownSites) {
  const app = express();

  app.use(
    helmet({
      // Locally there's no HTTPS, and this rule would stop the page from loading its own files.
      contentSecurityPolicy: { directives: { upgradeInsecureRequests: null } },
    })
  );

  // The load balancer's health check. It comes before the logging, because it runs every few seconds.
  app.get("/health", (req, res) => {
    res.send("ok");
  });

  app.use((req, res, next) => {
    const start = performance.now();
    req.id = req.get("x-amzn-trace-id")?.slice(0, 100) ?? randomUUID();
    res.set("x-request-id", req.id);

    res.on("finish", () => {
      log("info", "request", {
        requestId: req.id,
        method: req.method,
        path: req.path,
        status: res.statusCode,
        durationMs: Math.round(performance.now() - start),
      });
    });
    next();
  });

  // Gmail shows the add-on's pictures inside its own page, so other sites may load them.
  app.use("/gmail-addon", (req, res, next) => {
    res.set("cross-origin-resource-policy", "cross-origin");
    next();
  });
  app.use(express.static(PUBLIC_FOLDER));

  // Refuses before the email is read, because emails take most of the memory.
  let openScans = 0;
  let openBytes = 0;
  function limitScans(req, res, next) {
    // An email that doesn't state its size counts as the biggest one allowed.
    const size = Math.min(Number(req.get("content-length") ?? MAX_EMAIL), MAX_EMAIL);
    if (openScans >= MAX_OPEN_SCANS || openBytes + size > MAX_OPEN_BYTES) {
      return res.status(503).json({ error: "We're very busy right now. Please try again in a moment." });
    }
    openScans++;
    openBytes += size;
    let isOpen = true;
    req.freePlace = () => {
      if (!isOpen) return;
      isOpen = false;
      openScans--;
      openBytes -= size;
    };
    res.on("close", req.freePlace);
    next();
  }

  let openSaves = 0;
  app.post("/scan", limitScans, express.text({ type: () => true, limit: MAX_EMAIL, inflate: false }), async (req, res) => {
    if (!req.body?.trim()) {
      return res.status(400).json({ error: "The email is empty" });
    }
    if (!looksLikeText(req.body)) {
      return res.status(415).json({ error: "This file isn't supported. Please use an .eml or .txt file." });
    }

    const scanned = await runScan(req.body);
    // The email isn't needed anymore. Its place is free before the database is used, so a slow
    // database doesn't hold up new emails.
    req.body = null;
    req.freePlace();

    const { clues, ...scan } = addKnownSiteCheck(scanned, knownSites.find(scanned.clues.sites));
    let result = scan;

    // A database problem must not stop the answer, only the history.
    let isSaved = false;
    openSaves++;
    try {
      if (openSaves > MAX_OPEN_SAVES) throw new Error("too many scans are waiting for the database");
      const visitorId = rememberVisitor(req, res);
      result = addHistoryCheck(scan, await history.findPast(visitorId, scan.sender, clues));
      await history.save(visitorId, result, clues);
      isSaved = true;
    } catch (error) {
      log("error", "history not saved", { requestId: req.id, reason: error.message || error.code });
    } finally {
      openSaves--;
    }

    log("info", "email scanned", {
      requestId: req.id,
      score: result.score,
      verdict: result.verdict,
      findings: result.findings.map((finding) => finding.type),
    });
    res.json({ ...result, isSaved });
  });

  app.get("/history", async (req, res) => {
    const visitorId = readVisitor(req);
    res.set("cache-control", "no-store");
    res.json(visitorId ? await history.list(visitorId) : []);
  });

  app.use((req, res) => {
    res.status(404).json({ error: "Not found" });
  });

  // The visitor gets a simple message, and the log gets the details.
  app.use((error, req, res, next) => {
    let status = error.status ?? 500;
    let message = "Something went wrong on our side";

    if (status === 413) message = "The file is too big (the limit is 10 MB)";
    else if (error instanceof TooComplexError) {
      status = 422;
      message = "This email is too complex to scan";
    } else if (status < 500) message = "The request could not be read";

    log(status >= 500 ? "error" : "warn", error.message, {
      requestId: req.id,
      status,
      stack: status >= 500 ? error.stack : undefined,
    });
    res.status(status).json({ error: message });
  });

  return app;
}
