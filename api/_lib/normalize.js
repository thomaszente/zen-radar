// ZEN RADAR — normalization, classification, dedupe and merge. Pure functions (tested in test/).
import { createHash } from "node:crypto";

export const norm = s => String(s || "").normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase()
  .replace(/&/g, " and ").replace(/[^a-z0-9]+/g, " ").trim();

const STOP = new Set(["the", "a", "an", "and", "at", "presents", "present", "pres", "w", "with", "feat", "ft", "featuring", "live", "in", "of", "b2b", "x", "night", "tickets", "ticket", "event", "official"]);
export const tokens = s => norm(s).split(" ").filter(t => t && !STOP.has(t) && t.length > 1);
const jaccard = (a, b) => { const A = new Set(a), B = new Set(b); if (!A.size || !B.size) return 0; let i = 0; A.forEach(x => B.has(x) && i++); return i / (A.size + B.size - i); };
export const venueKey = v => tokens(v).slice(0, 2).join(" ");
export const eventId = (title, date, venue) => "e_" + createHash("sha1").update([tokens(title).join(" "), date, venueKey(venue)].join("|")).digest("hex").slice(0, 16);

/* ---------- interest taxonomy: categories + genres, keyword driven ---------- */
export const CATEGORIES = {
  "Underground Electronic": ["dj", "djs", "underground", "rave", "warehouse", "club night", "boiler room", "afterhours", "after hours", "all night long", "open to close", "b2b", "extended set", "dance music", "electronic"],
  "Festivals": ["festival", "fest ", "music fest", "weekender", "lineup phase"],
  "Concerts": ["concert", "tour", "live band", "in concert", "album release"],
  "Immersive Art": ["immersive", "installation", "experiential", "projection", "light show", "audiovisual", "audio visual", "360", "interactive art", "sound bath dome"],
  "Wellness & Conscious": ["meditation", "breathwork", "sound bath", "sound healing", "yoga", "ecstatic dance", "cacao", "ceremony", "wellness", "conscious", "mindful", "retreat", "kirtan", "somatic"],
  "Creative Community": ["community", "workshop", "creative", "collective", "open studio", "jam", "makers", "artist talk", "listening party"],
  "Art & Culture": ["exhibition", "gallery", "museum", "art fair", "opening reception", "biennial", "art week", "film screening", "cultural"],
  "Pop-ups & Secret": ["pop-up", "pop up", "popup", "secret", "location tba", "address revealed", "speakeasy", "invite only", "private party"],
  "Networking & Conferences": ["conference", "summit", "networking", "mixer", "panel", "industry", "expo", "symposium", "music week", "music conference", "ade", "amsterdam dance event", "miami music week", "sxsw"],
  "Tech & AI": [" ai ", "artificial intelligence", "machine learning", "tech", "startup", "founders", "hackathon", "web3", "developer", "llm", "product demo"],
  "Nightlife & Openings": ["grand opening", "opening night", "new venue", "launch party", "soft opening", "rooftop", "nightclub", "lounge"],
  "Worth Traveling For": ["festival", "weekender", "art basel", "burning man", "day zero", "tulum", "ibiza", "once in a lifetime", "special edition", "anniversary"]
};
export const GENRES = {
  "House": ["house"], "Melodic House": ["melodic house", "melodic techno", "afterlife"], "Organic House": ["organic house", "downtempo", "desert", "cafe de anatolia", "camel"],
  "Deep House": ["deep house"], "Afro House": ["afro house", "afrohouse", "keinemusik"], "Indie Dance": ["indie dance", "nu disco", "nu-disco"],
  "Techno": ["techno"], "Progressive": ["progressive house", "progressive"], "Disco": ["disco"], "Tech House": ["tech house"], "Electronic": ["electronic", "edm", "dance/electronic"]
};

export function classify(e) {
  const hay = " " + norm([e.title, e.description, (e.genres || []).join(" "), (e.categories || []).join(" "), (e.tags || []).join(" "), e.venue_name].join(" ")) + " ";
  const cats = new Set(e.categories || []), gens = new Set();
  for (const [c, kws] of Object.entries(CATEGORIES)) if (kws.some(k => hay.includes(" " + norm(k) + " ") || (k.startsWith(" ") && hay.includes(k)))) cats.add(c);
  for (const [g, kws] of Object.entries(GENRES)) if (kws.some(k => hay.includes(" " + norm(k) + " "))) gens.add(g);
  (e.genres || []).forEach(g => { const m = Object.keys(GENRES).find(k => norm(k) === norm(g)); if (m) gens.add(m); });
  if ([...gens].some(g => g !== "Electronic") || gens.has("Electronic")) cats.add("Underground Electronic");
  return { categories: [...cats].filter(c => CATEGORIES[c]), genres: [...gens] };
}

/* ---------- date helpers (timezone-aware without libraries) ---------- */
export function tzOffsetMinutes(tz, date) {
  try {
    const f = new Intl.DateTimeFormat("en-US", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" });
    const p = Object.fromEntries(f.formatToParts(date).map(x => [x.type, x.value]));
    return (Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second) - date.getTime()) / 60000;
  } catch { return 0; }
}
// "2026-12-12T22:00:00" interpreted in tz -> Date
export function zonedToDate(local, tz) {
  const [d, t = "00:00:00"] = local.split("T"); const [y, m, dd] = d.split("-").map(Number); const [h = 0, mi = 0, s = 0] = t.split(":").map(Number);
  const guess = new Date(Date.UTC(y, m - 1, dd, h, mi, s || 0));
  const off = tzOffsetMinutes(tz, guess); return new Date(guess.getTime() - off * 60000);
}
export function localParts(date, tz) {
  const f = new Intl.DateTimeFormat("en-CA", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" });
  const p = Object.fromEntries(f.formatToParts(date).map(x => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, time: `${p.hour}:${p.minute}` };
}
// Accepts ISO with offset/Z, local ISO (no offset), or date only.
export function parseWhen(v, tz) {
  if (!v) return null; v = String(v).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(v)) return { date: v, time: "", allDay: true, at: zonedToDate(v + "T00:00:00", tz) };
  const m = v.match(/^(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2}(?::\d{2})?)(\.\d+)?(Z|[+-]\d{2}:?\d{2})?$/);
  if (!m) { const d = new Date(v); if (isNaN(d)) return null; const lp = localParts(d, tz); return { ...lp, allDay: false, at: d }; }
  if (!m[4]) { const at = zonedToDate(m[1] + "T" + m[2], tz); return { date: m[1], time: m[2].slice(0, 5), allDay: false, at }; }
  const at = new Date(v.replace(/([+-]\d{2})(\d{2})$/, "$1:$2")); const lp = localParts(at, tz);
  return { ...lp, allDay: false, at };
}

export const km = (a, b, c, d) => { const R = 6371, r = x => x * Math.PI / 180; const x = Math.sin(r(c - a) / 2) ** 2 + Math.cos(r(a)) * Math.cos(r(c)) * Math.sin(r(d - b) / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(x)); };
export function nearestCity(cities, lat, lng, locality) {
  if (lat != null && lng != null) { let best = null; cities.forEach(c => { const d = km(c.lat, c.lng, lat, lng); if (d <= (c.radius_km || 40) * 1.6 && (!best || d < best.d)) best = { c, d }; }); if (best) return best.c; }
  if (locality) { const n = norm(locality); const c = cities.find(c => norm(c.name) === n || n.includes(norm(c.name)) || (c.id === "nyc" && /new york|brooklyn|queens|manhattan|bronx/.test(n))); if (c) return c; }
  return null;
}

/* ---------- normalized event shape from any adapter ---------- */
// raw: {title,start,end,tz,venue,address,locality,lat,lng,artists,organizers,description,image,priceMin,priceMax,currency,priceText,ticketUrl,url,onSale,status,genres,categories,externalId}
export function toEvent(raw, ctx) {
  const tz = raw.tz || (ctx.city && ctx.city.tz) || "UTC";
  const w = parseWhen(raw.start, tz); if (!w || !raw.title) return null;
  const end = raw.end ? parseWhen(raw.end, tz) : null;
  const city = ctx.city || nearestCity(ctx.cities || [], raw.lat, raw.lng, raw.locality);
  const cls = classify({ title: raw.title, description: raw.description, genres: raw.genres, categories: raw.categories, venue_name: raw.venue });
  const clean = s => String(s || "").replace(/\s+/g, " ").trim();
  const ev = {
    id: eventId(raw.title, w.date, raw.venue), city_id: city ? city.id : null,
    title: clean(raw.title).slice(0, 300), starts_at: w.at.toISOString(), ends_at: end ? end.at.toISOString() : null,
    local_date: w.date, local_time: w.time, all_day: !!w.allDay,
    venue_name: clean(raw.venue), venue_address: clean(raw.address), locality: clean(raw.locality),
    lat: num(raw.lat), lng: num(raw.lng),
    artists: uniq(raw.artists).slice(0, 40), organizers: uniq(raw.organizers).slice(0, 10),
    description: String(raw.description || "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim().slice(0, 4000),
    image_url: raw.image || "", price_min: num(raw.priceMin), price_max: num(raw.priceMax), currency: raw.currency || "",
    price_text: raw.priceText || "", ticket_url: raw.ticketUrl || "", event_url: raw.url || "",
    on_sale_at: raw.onSale ? (parseWhen(raw.onSale, tz) || {}).at?.toISOString() || null : null,
    categories: cls.categories, genres: cls.genres,
    status: raw.status || "scheduled",
    verification: ctx.source.official ? "verified" : "needs_confirmation",
    _src: { source_id: ctx.source.id || null, kind: ctx.source.kind, name: ctx.source.name, url: raw.url || raw.ticketUrl || ctx.source.url || "", external_id: String(raw.externalId || ""), official: !!ctx.source.official }
  };
  return ev;
}
const num = v => v === "" || v == null || isNaN(Number(v)) ? null : Number(v);
const uniq = a => [...new Map((a || []).filter(Boolean).map(x => [norm(x), String(x).trim()])).values()];

/* ---------- dedupe within a batch + against existing ---------- */
export function sameEvent(a, b) {
  if (a.id === b.id) return true;
  if (a.local_date !== b.local_date) return false;
  const vk = venueKey(a.venue_name), vk2 = venueKey(b.venue_name);
  const venueMatch = vk && vk2 && (vk === vk2 || jaccard(tokens(a.venue_name), tokens(b.venue_name)) >= 0.5);
  const tj = jaccard(tokens(a.title), tokens(b.title));
  if (venueMatch && tj >= 0.5) return true;
  const sharedArtist = (a.artists || []).some(x => (b.artists || []).some(y => norm(x) === norm(y)));
  return !!(venueMatch && sharedArtist) || tj >= 0.85 && (!vk || !vk2);
}

const TRACKED = ["starts_at", "venue_name", "price_min", "status", "ticket_url"];
// Merge an incoming normalized event into an existing row (or create). Returns {row, isNew, changes}.
export function mergeEvent(existing, inc, now, { firstSweep } = {}) {
  const src = { ...inc._src, seen_at: now, miss: 0 }; delete inc._src;
  if (!existing) {
    return { isNew: true, changes: [], row: { ...inc, sources: [src], changes: [], is_new: !firstSweep, first_seen_at: now, last_seen_at: now, last_verified_at: inc.verification === "verified" ? now : null, updated_at: now } };
  }
  const row = { ...existing }, changes = [];
  const srcs = (row.sources || []).filter(s => !(s.source_id && s.source_id === src.source_id && (!s.external_id || !src.external_id || s.external_id === src.external_id)));
  const prev = (existing.sources || []).find(s => s.source_id && s.source_id === src.source_id);
  srcs.push(src); row.sources = srcs;
  // a source that previously listed this event reports a different value -> change log
  const authoritative = src.official || existing.verification !== "verified";
  for (const f of TRACKED) {
    const a = existing[f], b = inc[f];
    if (b == null || b === "" || (f === "status" && b === "scheduled" && a === "unlisted")) continue;
    if (a == null || a === "") { row[f] = b; continue; }
    if (String(a) !== String(b) && (prev || authoritative)) {
      if (f === "starts_at" && Math.abs(new Date(a) - new Date(b)) < 60e3) continue;
      changes.push({ at: now, field: f, from: a, to: b, source: src.name }); row[f] = b;
      if (f === "starts_at") { row.local_date = inc.local_date; row.local_time = inc.local_time; }
    }
  }
  if (existing.status === "unlisted" && inc.status === "scheduled") row.status = "scheduled";
  // fill gaps from richer sources
  for (const f of ["description", "image_url", "venue_address", "lat", "lng", "price_max", "currency", "price_text", "event_url", "on_sale_at", "ends_at", "locality"]) if ((row[f] == null || row[f] === "") && inc[f] != null && inc[f] !== "") row[f] = inc[f];
  for (const f of ["artists", "organizers", "categories", "genres"]) row[f] = uniq([...(row[f] || []), ...(inc[f] || [])]);
  if ((inc.description || "").length > (row.description || "").length * 1.5) row.description = inc.description;
  if (!row.city_id && inc.city_id) row.city_id = inc.city_id;
  if (inc.verification === "verified") { row.verification = "verified"; row.last_verified_at = now; }
  row.last_seen_at = now; row.updated_at = now;
  if (changes.length) row.changes = [...(existing.changes || []), ...changes].slice(-30);
  return { row, isNew: false, changes };
}

// After a source's successful run: events it listed before (future) but not now get a miss; 2 misses -> 'unlisted'.
export function markMisses(rows, sourceId, seenIds, today, now) {
  const out = [];
  rows.forEach(r => {
    if (seenIds.has(r.id) || r.local_date < today) return;
    const s = (r.sources || []).find(x => x.source_id === sourceId); if (!s) return;
    const sources = r.sources.map(x => x.source_id === sourceId ? { ...x, miss: (x.miss || 0) + 1 } : x);
    const allMissing = sources.every(x => x.kind === "manual" ? false : (x.miss || 0) >= 2);
    const upd = { ...r, sources, updated_at: now };
    if (allMissing && r.status === "scheduled") { upd.status = "unlisted"; upd.changes = [...(r.changes || []), { at: now, field: "status", from: r.status, to: "unlisted", source: s.name }].slice(-30); }
    out.push(upd);
  });
  return out;
}
