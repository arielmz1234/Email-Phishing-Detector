import { randomUUID } from "node:crypto";

const VISITOR_COOKIE = /(?:^|; )visitor=([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})(?:;|$)/;
const ONE_YEAR = 365 * 24 * 60 * 60 * 1000;

// There's no login. A random ID in a cookie separates the visitors' histories.
export function readVisitor(req) {
  return req.get("cookie")?.match(VISITOR_COOKIE)?.[1];
}

export function rememberVisitor(req, res) {
  const id = readVisitor(req) ?? randomUUID();
  res.cookie("visitor", id, { httpOnly: true, sameSite: "strict", maxAge: ONE_YEAR });
  return id;
}
