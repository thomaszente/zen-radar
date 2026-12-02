// AES-256-GCM for third-party tokens at rest. Key comes from a server-only env var, so rows in
// td_connections are useless to anyone (including the browser) without the server.
import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
const secret = () => process.env.TD_SECRET || process.env.CRON_SECRET || process.env.SPOTIFY_CLIENT_SECRET || "";
export const hasKey = () => !!secret();
const key = () => createHash("sha256").update("taste-dna|" + secret()).digest();
export function seal(obj) {
  if (!hasKey()) throw Object.assign(new Error("Add TD_SECRET (or CRON_SECRET) on Vercel so tokens can be stored encrypted"), { code: "needs_credentials" });
  const iv = randomBytes(12), c = createCipheriv("aes-256-gcm", key(), iv);
  const enc = Buffer.concat([c.update(JSON.stringify(obj), "utf8"), c.final()]);
  return ["v1", iv.toString("base64url"), c.getAuthTag().toString("base64url"), enc.toString("base64url")].join(".");
}
export function open(s) {
  const [v, iv, tag, enc] = String(s || "").split("."); if (v !== "v1") return null;
  const d = createDecipheriv("aes-256-gcm", key(), Buffer.from(iv, "base64url")); d.setAuthTag(Buffer.from(tag, "base64url"));
  return JSON.parse(Buffer.concat([d.update(Buffer.from(enc, "base64url")), d.final()]).toString("utf8"));
}
// Signed, expiring OAuth state bound to the signed-in user.
export function signState(uid) { const p = uid + "." + Date.now(); return p + "." + createHmac("sha256", key()).update(p).digest("base64url"); }
export function checkState(state, uid) {
  const [u, t, sig] = String(state || "").split("."); if (u !== uid || Date.now() - Number(t) > 15 * 60e3) return false;
  const want = createHmac("sha256", key()).update(u + "." + t).digest("base64url");
  return sig && sig.length === want.length && timingSafeEqual(Buffer.from(sig), Buffer.from(want));
}
