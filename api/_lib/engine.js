// ZEN RADAR — aggregation run: read sources → fetch → normalize → dedupe/merge → flag new/changed/unlisted → write.
import { ADAPTERS, ENV_FOR } from "./adapters.js";
import { toEvent, mergeEvent, markMisses, sameEvent, localParts } from "./normalize.js";

// Artists that matter to Thomas: Taste DNA (favorites, follows, friends, collaborators) + legacy ZEN RADAR follows.
async function loadFollows(db) {
  const td = await db.select("td_entities", "select=kind,name,relation,weight&kind=eq.artist&status=eq.active&weight=gte.3&relation=in.(favorite,follow,friend,collaborator)&order=weight.desc&limit=150").catch(() => []);
  const zr = await db.select("zr_follows", "select=kind,name").catch(() => []);
  const seen = new Set(); return [...td, ...zr].filter(f => { const k = f.kind + "|" + f.name.toLowerCase(); if (seen.has(k)) return false; seen.add(k); return true; });
}
export async function runRefresh(db, { cityId, sourceId, trigger = "manual" } = {}) {
  const now = new Date().toISOString();
  const [cities, sources, follows] = await Promise.all([db.select("zr_cities", "select=*"), db.select("zr_sources", "select=*&enabled=eq.true"), loadFollows(db)]);
  const runnable = sources.filter(s => ADAPTERS[s.kind] && (!sourceId || s.id === sourceId) && (!cityId || !s.city_id || s.city_id === cityId));
  const results = [], incoming = [];

  await Promise.all(runnable.map(async s => {
    const city = cities.find(c => c.id === s.city_id) || null;
    if (s.city_id && !city) return;
    const res = { source_id: s.id, name: s.name, kind: s.kind, ok: false, count: 0 };
    try {
      if (ENV_FOR[s.kind] && !process.env[ENV_FOR[s.kind]]) { const e = new Error(`Add ${ENV_FOR[s.kind]} on Vercel`); e.code = "needs_credentials"; throw e; }
      const raw = await ADAPTERS[s.kind](s, city, { follows, cities });
      const evs = raw.map(r => toEvent(r, { source: s, city, cities })).filter(Boolean);
      incoming.push({ s, evs, firstSweep: !s.runs_ok });
      Object.assign(res, { ok: true, count: evs.length });
    } catch (e) { res.error = String(e.message || e).slice(0, 300); res.code = e.code || "error"; }
    results.push(res);
  }));

  // existing future events (+ a little past for late updates)
  const since = new Date(Date.now() - 2 * 864e5).toISOString().slice(0, 10);
  const existing = await db.selectAll("zr_events", `select=*&local_date=gte.${since}`);
  const byId = new Map(existing.map(r => [r.id, r]));
  const touched = new Map(); let newCount = 0, changedCount = 0;
  const byDate = new Map(); const idx = r => { const a = byDate.get(r.local_date) || []; if (!a.includes(r)) a.push(r); byDate.set(r.local_date, a); };
  existing.forEach(idx);
  const findMatch = ev => { const hit = touched.get(ev.id) || byId.get(ev.id); if (hit) return touched.get(hit.id) || hit;
    const m = (byDate.get(ev.local_date) || []).find(r => sameEvent(r, ev)); return m ? (touched.get(m.id) || m) : null; };

  for (const { evs, firstSweep } of incoming) for (const ev of evs) {
    const cur = findMatch(ev);
    const { row, isNew, changes } = mergeEvent(cur, ev, now, { firstSweep });
    if (isNew && !firstSweep) newCount++;
    if (changes.length) changedCount++;
    touched.set(row.id, row); byId.set(row.id, row);
    const list = (byDate.get(row.local_date) || []).filter(r => r.id !== row.id); list.push(row); byDate.set(row.local_date, list);
  }
  // per-source misses → 'unlisted'
  const today = localParts(new Date(), "America/Chicago").date;
  for (const { s, evs } of incoming) {
    const seen = new Set(evs.map(e => (findMatch(e) || e).id));
    markMisses(existing.filter(r => !touched.has(r.id)), s.id, seen, today, now).forEach(r => touched.set(r.id, r));
  }
  const rows = [...touched.values()].map(r => { const x = { ...r }; delete x._src; return x; });
  for (let i = 0; i < rows.length; i += 300) await db.upsert("zr_events", rows.slice(i, i + 300), "id");

  // source health
  await Promise.all(results.map(r => {
    const s = sources.find(x => x.id === r.source_id);
    const patch = r.ok ? { status: "ok", last_run_at: now, last_ok_at: now, last_error: "", last_count: r.count, runs_ok: (s.runs_ok || 0) + 1 }
      : { status: ["needs_credentials", "needs_url"].includes(r.code) ? r.code : "error", last_run_at: now, last_error: r.error };
    return db.update("zr_sources", `id=eq.${r.source_id}`, patch);
  }));
  // a quick unlisted/new expiry: 'new' badge lasts 7 days
  const weekAgo = new Date(Date.now() - 7 * 864e5).toISOString();
  await db.update("zr_events", `is_new=eq.true&first_seen_at=lt.${weekAgo}`, { is_new: false }).catch(() => {});
  await db.insert("zr_runs", { trigger, finished_at: new Date().toISOString(), results, new_count: newCount, changed_count: changedCount }).catch(() => {});
  return { results, upserted: rows.length, new: newCount, changed: changedCount };
}
