// Spotify (official Web API, Authorization Code flow). Owner-only. Tokens are stored encrypted server-side.
// Env: SPOTIFY_CLIENT_ID, SPOTIFY_CLIENT_SECRET. Redirect URI to register in the Spotify dashboard: <origin>/
import { ownerClient, body } from "../_lib/db.js";
import { seal, open, signState, checkState } from "../_lib/crypto.js";
export const config = { maxDuration: 30 };
const SCOPES = "user-top-read user-follow-read user-read-recently-played";
const origin = req => process.env.ZR_ORIGIN || `https://${req.headers["x-forwarded-host"] || req.headers.host}`;
async function token(params) {
  const r = await fetch("https://accounts.spotify.com/api/token", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded", Authorization: "Basic " + Buffer.from(process.env.SPOTIFY_CLIENT_ID + ":" + process.env.SPOTIFY_CLIENT_SECRET).toString("base64") }, body: new URLSearchParams(params) });
  const j = await r.json(); if (!r.ok) throw Object.assign(new Error(j.error_description || j.error || "spotify_error"), { code: j.error === "invalid_grant" ? "needs_reauth" : "error" }); return j;
}
const api = (t, path) => fetch("https://api.spotify.com/v1" + path, { headers: { Authorization: "Bearer " + t } }).then(async r => { if (!r.ok) throw new Error("Spotify " + r.status); return r.json(); });

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  const db = await ownerClient(req); if (!db) return res.status(401).json({ error: "not_signed_in" });
  if (!process.env.SPOTIFY_CLIENT_ID || !process.env.SPOTIFY_CLIENT_SECRET) return res.status(200).json({ configured: false, detail: "Add SPOTIFY_CLIENT_ID and SPOTIFY_CLIENT_SECRET on Vercel" });
  const b = body(req), redirect = origin(req) + "/";
  try {
    if (b.action === "start") return res.status(200).json({ url: "https://accounts.spotify.com/authorize?" + new URLSearchParams({ client_id: process.env.SPOTIFY_CLIENT_ID, response_type: "code", redirect_uri: redirect, scope: SCOPES, state: "sp." + signState(db.uid), show_dialog: "true" }) });
    if (b.action === "exchange") {
      if (!checkState(String(b.state || "").replace(/^sp\./, ""), db.uid)) return res.status(400).json({ error: "bad_state" });
      const t = await token({ grant_type: "authorization_code", code: b.code, redirect_uri: redirect });
      const me = await api(t.access_token, "/me").catch(() => ({}));
      await db.upsert("td_connections", [{ provider: "spotify", account: me.display_name || me.id || "", status: "connected", scopes: t.scope || SCOPES, secret_enc: seal({ refresh_token: t.refresh_token }), last_error: "" }], "owner_id,provider,account");
      return res.status(200).json({ ok: true, account: me.display_name || me.id || "" });
    }
    const rows = await db.select("td_connections", "select=id,account,secret_enc&provider=eq.spotify");
    if (!rows.length) return res.status(200).json({ connected: false });
    if (b.action === "disconnect") { await db.update("td_connections", `id=eq.${rows[0].id}`, { status: "disconnected", secret_enc: "" }); return res.status(200).json({ ok: true }); }
    if (b.action === "sync") {
      const sec = open(rows[0].secret_enc); if (!sec) return res.status(200).json({ connected: false });
      const t = await token({ grant_type: "refresh_token", refresh_token: sec.refresh_token });
      if (t.refresh_token) await db.update("td_connections", `id=eq.${rows[0].id}`, { secret_enc: seal({ refresh_token: t.refresh_token }) });
      const A = new Map(), add = (a, pts, why) => { const x = A.get(a.id) || { name: a.name, url: a.external_urls && a.external_urls.spotify, genres: a.genres || [], pts: 0, why: new Set(), followers: a.followers && a.followers.total }; x.pts += pts; x.why.add(why); A.set(a.id, x); };
      for (const [range, w] of [["short_term", 3], ["medium_term", 2.5], ["long_term", 2]]) { const j = await api(t.access_token, `/me/top/artists?limit=50&time_range=${range}`); (j.items || []).forEach((a, i) => add(a, w * (1 - i / 60), "top " + range.replace("_term", ""))); }
      let next = "/me/following?type=artist&limit=50"; for (let p = 0; next && p < 10; p++) { const j = await api(t.access_token, next); (j.artists.items || []).forEach(a => add(a, 1.5, "followed")); next = j.artists.next ? j.artists.next.replace("https://api.spotify.com/v1", "") : null; }
      const rec = await api(t.access_token, "/me/player/recently-played?limit=50").catch(() => ({ items: [] }));
      (rec.items || []).forEach(it => (it.track.artists || []).forEach(a => { const x = [...A.values()].find(v => v.name === a.name); if (x) { x.pts += .3; x.why.add("recently played"); } }));
      const list = [...A.values()].sort((a, b) => b.pts - a.pts);
      const G = {}; list.forEach(a => a.genres.forEach(g => G[g] = (G[g] || 0) + a.pts));
      await db.update("td_connections", `id=eq.${rows[0].id}`, { last_sync_at: new Date().toISOString(), last_error: "", stats: { artists: list.length, genres: Object.keys(G).length } });
      return res.status(200).json({ artists: list.map(a => ({ name: a.name, url: a.url, score: +a.pts.toFixed(2), why: [...a.why], genres: a.genres.slice(0, 6), followers: a.followers })), genres: Object.entries(G).sort((a, b) => b[1] - a[1]).slice(0, 60) });
    }
    return res.status(400).json({ error: "bad_action" });
  } catch (e) { await db.update("td_connections", "provider=eq.spotify", { last_error: String(e.message).slice(0, 200) }).catch(() => {}); return res.status(200).json({ error: e.code || "error", detail: String(e.message || e).slice(0, 200) }); }
}
