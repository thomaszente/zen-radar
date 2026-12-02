// GET /api/config — owner-only: which integrations are configured (booleans only, never values).
import { ownerClient } from "./_lib/db.js";
const KEYS = ["TICKETMASTER_API_KEY", "SEATGEEK_CLIENT_ID", "BANDSINTOWN_APP_ID", "EVENTBRITE_TOKEN", "SUPABASE_SERVICE_ROLE_KEY", "CRON_SECRET", "SPOTIFY_CLIENT_ID", "SPOTIFY_CLIENT_SECRET", "TD_SECRET", "ZR_AI"];
export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (!(await ownerClient(req))) return res.status(401).json({ error: "not_signed_in" });
  return res.status(200).json({ env: Object.fromEntries(KEYS.map(k => [k, !!process.env[k]])) });
}
