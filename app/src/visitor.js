import { randomUUID } from "node:crypto";

const VISITOR_COOKIE = /(?:^|; )visitor=([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})(?:;|$)/;
const ONE_YEAR = 365 * 24 * 60 * 60 * 1000;

// There's no login. Each browser gets a random ID, so people see only their own history.
export function readVisitor(req) {
  return req.get("cookie")?.match(VISITOR_COOKIE)?.[1];
}

export function rememberVisitor(req, res) {
  const id = readVisitor(req) ?? randomUUID();
  res.cookie("visitor", id, { httpOnly: true, sameSite: "strict", maxAge: ONE_YEAR });
  return id;
}
