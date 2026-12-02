// POST /api/city — any signed-in user can put a new city on the radar. The server (service role) creates it
// with official Ticketmaster + SeatGeek sources and runs the first scan. Users never write events or sources directly.
import { body, serviceClient, SB_URL, SB_KEY } from "./_lib/db.js";
import { runRefresh } from "./_lib/engine.js";
export const config = { maxDuration: 60 };
const slug = s => String(s || "").normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") return res.status(405).json({ error: "method_not_allowed" });
  const auth = req.headers.authorization || ""; if (!auth.startsWith("Bearer ")) return res.status(401).json({ error: "not_signed_in" });
  const u = await fetch(`${SB_URL}/auth/v1/user`, { headers: { apikey: SB_KEY, Authorization: auth } }); if (!u.ok) return res.status(401).json({ error: "not_signed_in" });
  const db = serviceClient(); if (!db) return res.status(503).json({ error: "not_configured", detail: "Adding new cities needs SUPABASE_SERVICE_ROLE_KEY on the server." });
  const b = body(req), lat = Number(b.lat), lng = Number(b.lng);
  if (!b.name || !isFinite(lat) || !isFinite(lng)) return res.status(400).json({ error: "bad_city" });
  let id = slug(b.name); const ex = await db.select("zr_cities", `select=id,lat,lng&id=like.${id}*`);
  const near = ex.find(c => Math.abs(c.lat - lat) < 0.3 && Math.abs(c.lng - lng) < 0.3); if (near) return res.status(200).json({ id: near.id, existing: true });
  if (ex.some(c => c.id === id)) id += "-" + slug(b.country || "x");
  await db.upsert("zr_cities", [{ id, name: String(b.name).slice(0, 80), region: String(b.region || "").slice(0, 80), country: String(b.country || "").slice(0, 80), lat, lng, tz: String(b.tz || "UTC").slice(0, 60), followed: true, sort: 300 }], "id");
  await db.upsert("zr_sources", [{ city_id: id, name: "Ticketmaster · " + b.name, kind: "ticketmaster", official: true, enabled: true, status: "idle", config: { radius_miles: 30 } }, { city_id: id, name: "SeatGeek · " + b.name, kind: "seatgeek", official: true, enabled: true, status: "idle", config: { radius_miles: 30 } }]);
  const run = await runRefresh(db, { cityId: id, trigger: "city" }).catch(e => ({ error: String(e.message) }));
  return res.status(200).json({ id, run });
}
