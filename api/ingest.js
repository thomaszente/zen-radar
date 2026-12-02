// POST /api/ingest {events:[raw], official, url, cityId} — owner-only. Adds events you pasted or typed,
// deduping against what the radar already knows. Hand-entered events stay "needs confirmation".
import { ownerClient, body } from "./_lib/db.js";
import { toEvent, mergeEvent, sameEvent } from "./_lib/normalize.js";
export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") return res.status(405).json({ error: "method_not_allowed" });
  const db = await ownerClient(req); if (!db) return res.status(401).json({ error: "not_signed_in" });
  const b = body(req), list = (Array.isArray(b.events) ? b.events : []).slice(0, 50);
  if (!list.length) return res.status(400).json({ error: "no_events" });
  try {
    const cities = await db.select("zr_cities", "select=*"), city = cities.find(c => c.id === b.cityId) || null;
    let host = ""; try { host = b.url ? new URL(b.url).hostname.replace(/^www\./, "") : ""; } catch {}
    const source = { id: null, kind: "manual", name: b.official ? "Official page · " + host : "Added by you", official: !!b.official, url: b.url || "" };
    const now = new Date().toISOString(), out = [], ids = []; let added = 0, merged = 0;
    for (const raw of list) {
      const ev = toEvent({ ...raw, tz: raw.tz || (city && city.tz) }, { source, city: raw.lat != null ? null : city, cities });
      if (!ev) continue;
      if (!ev.city_id && city) ev.city_id = city.id;
      const ex = await db.select("zr_events", `select=*&local_date=eq.${ev.local_date}`);
      const cur = [...ex, ...out].find(r => sameEvent(r, ev));
      const { row, isNew } = mergeEvent(cur || null, ev, now, { firstSweep: false });
      if (isNew) { row.is_new = false; added++; } else merged++;
      const i = out.findIndex(r => r.id === row.id); i >= 0 ? out[i] = row : out.push(row); ids.push(row.id);
    }
    await db.upsert("zr_events", out, "id");
    return res.status(200).json({ added, merged, ids });
  } catch (e) { return res.status(500).json({ error: "ingest_failed", detail: String(e.message || e).slice(0, 300) }); }
}
