import { createHmac, timingSafeEqual, createHash } from "node:crypto";

const TTL_MS = 90 * 24 * 60 * 60 * 1000;

function secret() {
  const s = process.env["ADMIN_SESSION_SECRET"];
  if (!s) throw new Error("Server configuration error");
  return s;
}

const sign = (payload: string) => createHmac("sha256", secret()).update(payload).digest("base64url");

export const hashPassword = (pw: string) => createHmac("sha256", secret()).update("pw:" + pw).digest("hex");

async function stored() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data } = await supabaseAdmin.from("admin_credentials").select("email, password_hash").eq("id", 1).maybeSingle();
  return data;
}

export async function checkPassword(email: string, password: string) {
  const d = (v: string) => createHash("sha256").update(v).digest();
  const row = await stored().catch(() => null);
  if (row) {
    const emailOk = timingSafeEqual(d(email.trim().toLowerCase()), d(row.email));
    const passOk = timingSafeEqual(d(hashPassword(password)), d(row.password_hash));
    return emailOk && passOk;
  }
  const expected = process.env["ADMIN_LOGIN_PASSWORD"] ?? process.env["ADMIN_PASSWORD"];
  const expectedEmail = (process.env["ADMIN_EMAIL"] ?? "").trim().toLowerCase();
  if (!expected || !expectedEmail) throw new Error("Server configuration error");
  const emailOk = timingSafeEqual(d(email.trim().toLowerCase()), d(expectedEmail));
  const passOk = timingSafeEqual(d(password), d(expected));
  return emailOk && passOk;
}

export async function currentEmail() {
  const row = await stored().catch(() => null);
  return row?.email ?? (process.env["ADMIN_EMAIL"] ?? "").trim().toLowerCase();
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
