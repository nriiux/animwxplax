import { createHmac, timingSafeEqual, createHash } from "node:crypto";

const TTL_MS = 12 * 60 * 60 * 1000;

function secret() {
  const s = process.env["ADMIN_SESSION_SECRET"];
  if (!s) throw new Error("Server configuration error");
  return s;
}

const sign = (payload: string) => createHmac("sha256", secret()).update(payload).digest("base64url");

export function checkPassword(password: string) {
  const expected = process.env["ADMIN_PASSWORD"];
  if (!expected) throw new Error("Server configuration error");
  const d = (v: string) => createHash("sha256").update(v).digest();
  return timingSafeEqual(d(password), d(expected));
}

export function issueToken() {
  const payload = Buffer.from(JSON.stringify({ exp: Date.now() + TTL_MS })).toString("base64url");
  return `${payload}.${sign(payload)}`;
}

export function requireAdmin(token: string | undefined) {
  const [payload, sig] = (token ?? "").split(".");
  if (!payload || !sig) throw new Error("Unauthorized");
  const a = Buffer.from(sig);
  const b = Buffer.from(sign(payload));
  if (a.length !== b.length || !timingSafeEqual(a, b)) throw new Error("Unauthorized");
  const { exp } = JSON.parse(Buffer.from(payload, "base64url").toString()) as { exp: number };
  if (Date.now() > exp) throw new Error("Session expired");
}
