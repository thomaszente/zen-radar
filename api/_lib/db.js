// ZEN RADAR — tiny PostgREST client. Uses the signed-in owner's own token (RLS applies),
// or SUPABASE_SERVICE_ROLE_KEY for the unattended daily refresh.
export const SB_URL = process.env.SUPABASE_URL || "https://lglfsezwkfkpdamnvwoo.supabase.co";
export const SB_KEY = process.env.SUPABASE_PUBLISHABLE_KEY || "sb_publishable_RakT_oAPKgYw-MdxIi76Pw_6SANFeM-";

export function client(token, apikey = SB_KEY) {
  // New-style secret keys (sb_secret_…) aren't JWTs: send them only as apikey.
  const H = { apikey, "Content-Type": "application/json", ...(token === apikey && /^sb_/.test(token) ? {} : { Authorization: "Bearer " + token }) };
  async function req(path, opt = {}) {
    const r = await fetch(`${SB_URL}/rest/v1/${path}`, { ...opt, headers: { ...H, ...(opt.headers || {}) } });
    const t = await r.text();
    if (!r.ok) throw new Error(`db ${r.status}: ${t.slice(0, 200)}`);
    return t ? JSON.parse(t) : null;
  }
  return {
    select: (table, q = "") => req(`${table}?${q}`),
    async selectAll(table, q = "") { const out = []; for (let o = 0; ; o += 1000) { const rows = await req(`${table}?${q}`, { headers: { Range: `${o}-${o + 999}` } }); out.push(...rows); if (rows.length < 1000) return out; } },
    upsert: (table, rows, onConflict) => rows.length ? req(`${table}${onConflict ? "?on_conflict=" + onConflict : ""}`, { method: "POST", headers: { Prefer: "resolution=merge-duplicates,return=minimal" }, body: JSON.stringify(rows) }) : null,
    insert: (table, row) => req(table, { method: "POST", headers: { Prefer: "return=representation" }, body: JSON.stringify(row) }),
    update: (table, q, patch) => req(`${table}?${q}`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify(patch) }),
    rpc: (fn, args = {}) => req(`rpc/${fn}`, { method: "POST", body: JSON.stringify(args) })
  };
}

// Owner = the same person who owns ZENTE'S WORLD (public.is_owner() in the database decides).
export async function ownerClient(req) {
  const auth = req.headers.authorization || "";
  if (!auth.startsWith("Bearer ")) return null;
  const db = client(auth.slice(7));
  try {
    if ((await db.rpc("is_owner")) !== true) return null;
    const u = await fetch(`${SB_URL}/auth/v1/user`, { headers: { apikey: SB_KEY, Authorization: auth } }).then(r => r.json());
    db.uid = u && u.id; db.token = auth.slice(7); return db;
  } catch { return null; }
}
export function serviceClient() {
  const k = process.env.SUPABASE_SERVICE_ROLE_KEY; if (!k) return null;
  return client(k, k);
}
export const body = req => typeof req.body === "string" ? JSON.parse(req.body || "{}") : (req.body || {});
