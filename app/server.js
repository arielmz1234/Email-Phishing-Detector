import { createApp } from "./src/app.js";
import { databaseSettings } from "./src/databaseSettings.js";
import { createHistory } from "./src/history.js";
import { createKnownSites } from "./src/knownSites.js";
import { log } from "./src/log.js";

const port = process.env.PORT ?? 3000;
const history = createHistory(log, databaseSettings());

const knownSites = createKnownSites(log);
knownSites.start();

const server = createApp(log, history, knownSites).listen(port, () => {
  log("info", "server started", { port });
});

// The load balancer reuses connections for 60 seconds, so they have to stay open longer than that.
server.keepAliveTimeout = 65_000;

// Stops an upload that takes over a minute, so it can't keep its place. Node checks every 30 seconds,
// so in practice it's up to 90.
server.requestTimeout = 60_000;

// Docker sends SIGTERM before it stops the app. Finish the open requests first.
process.on("SIGTERM", () => {
  log("info", "server stopping");
  server.close(async () => {
    await history.close();
    process.exit(0);
  });
});
