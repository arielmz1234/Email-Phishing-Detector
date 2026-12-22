import { createApp } from "./src/app.js";
import { log } from "./src/log.js";

const port = process.env.PORT ?? 3000;

const server = createApp(log).listen(port, () => {
  log("info", "server started", { port });
});

// The load balancer reuses connections for 60 seconds, so we must keep them open longer.
server.keepAliveTimeout = 65_000;

// AWS sends SIGTERM before stopping us: finish the current requests, then exit.
process.on("SIGTERM", () => {
  log("info", "server stopping");
  server.close(() => process.exit(0));
});
