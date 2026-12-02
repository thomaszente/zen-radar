// Daily unattended refresh (Vercel Cron). Needs SUPABASE_SERVICE_ROLE_KEY; Vercel sends CRON_SECRET as a bearer token.
import { serviceClient } from "./_lib/db.js";
import { runRefresh } from "./_lib/engine.js";
export const config = { maxDuration: 60 };
export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (process.env.CRON_SECRET && req.headers.authorization !== "Bearer " + process.env.CRON_SECRET) return res.status(401).json({ error: "unauthorized" });
  const db = serviceClient(); if (!db) return res.status(200).json({ configured: false, detail: "Add SUPABASE_SERVICE_ROLE_KEY to enable the daily refresh." });
  try { return res.status(200).json(await runRefresh(db, { trigger: "cron" })); }
  catch (e) { return res.status(500).json({ error: "refresh_failed", detail: String(e.message || e).slice(0, 300) }); }
}
