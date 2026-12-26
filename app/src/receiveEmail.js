const MB = 1024 * 1024;
const MAX_EMAIL = 10 * MB;
// Limits for one server, counting emails that are being scanned and emails that wait.
const MAX_OPEN_SCANS = 40;
const MAX_OPEN_BYTES = 20 * MB;

// Reads an email into memory, or refuses it when there's no room, because emails take most of the
// memory. Only bytes that really arrived are counted, so a slow upload doesn't hold up the others.
export function createEmailReceiver() {
  let openScans = 0;
  let openBytes = 0;

  return function receiveEmail(req, res, next) {
    // A small compressed request can hide a huge email.
    if ((req.get("content-encoding") ?? "identity") !== "identity") return next(problem(415, "compressed request"));
    if (Number(req.get("content-length")) > MAX_EMAIL) return next(problem(413, "email too big"));
    if (openScans >= MAX_OPEN_SCANS || openBytes >= MAX_OPEN_BYTES) return sayBusy(res);

    let chunks = [];
    let size = 0;
    let isOpen = true;
    openScans++;
    req.freePlace = () => {
      if (!isOpen) return;
      isOpen = false;
      openScans--;
      openBytes -= size;
    };
    res.on("close", req.freePlace);

    const stop = () => {
      chunks = [];
      req.off("data", keep).off("end", finish).resume(); // the rest arrives, but isn't kept
      req.freePlace();
    };
    const keep = (chunk) => {
      chunks.push(chunk);
      size += chunk.length;
      openBytes += chunk.length;
      if (size > MAX_EMAIL) {
        stop();
        next(problem(413, "email too big"));
      } else if (openBytes > MAX_OPEN_BYTES) {
        stop();
        sayBusy(res);
      }
    };
    const finish = () => {
      req.body = new TextDecoder().decode(Buffer.concat(chunks));
      chunks = [];
      next();
    };
    req.on("data", keep).on("end", finish);
  };
}

function sayBusy(res) {
  res.status(503).json({ error: "We're very busy right now. Please try again in a moment." });
}

function problem(status, message) {
  return Object.assign(new Error(message), { status });
}
