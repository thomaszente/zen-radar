// POST /api/refresh {cityId?, sourceId?} — owner-only, runs the aggregation with the owner's own token.
import { ownerClient, body } from "./_lib/db.js";
import { runRefresh } from "./_lib/engine.js";
export const config = { maxDuration: 60 };
export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") return res.status(405).json({ error: "method_not_allowed" });
  const db = await ownerClient(req); if (!db) return res.status(401).json({ error: "not_signed_in" });
  try { const b = body(req); return res.status(200).json(await runRefresh(db, { cityId: b.cityId, sourceId: b.sourceId })); }
  catch (e) { return res.status(500).json({ error: "refresh_failed", detail: String(e.message || e).slice(0, 300) }); }
}
