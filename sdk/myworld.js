/* MY WORLD / TASTE DNA — shared personal-intelligence SDK for every ZENTE'S WORLD app.
   Load:  <script src="https://zenradar.vercel.app/sdk/myworld.js"></script>
   Use:   const W = await MyWorld.load(supabaseClient);           // owner session required (RLS)
          const idx = MyWorld.index(W);                            // fast lookup structures
          const r = MyWorld.score(event, idx);                     // {score, contributions, reasons, ...}
          MyWorld.match("Desert Hearts at Kingdom", idx)           // which of my world's entities appear in a text
   Pure JS, no dependencies, works in browsers and Node (tests). Nothing here writes data except MyWorld.upsert. */
(function (root) {
  const norm = s => String(s || "").normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/&/g, " and ").replace(/[^a-z0-9]+/g, " ").trim();
  const compact = s => norm(String(s || "").replace(/^@/, "")).replace(/ /g, "");
  const STOP = new Set(["the", "a", "an", "and", "of", "at", "in", "on", "live", "club", "bar", "presents", "music", "dj", "djs", "events", "event", "party", "night", "studio", "house", "records", "official"]);
  const tokens = s => norm(s).split(" ").filter(t => t && !STOP.has(t) && t.length > 1);

  const CATEGORIES = ["Underground Electronic", "Festivals", "Concerts", "Immersive Art", "Wellness & Conscious", "Creative Community", "Art & Culture", "Pop-ups & Secret", "Networking & Conferences", "Tech & AI", "Nightlife & Openings", "Worth Traveling For"];
  const DEFAULT_PROFILE = {
    weights: { "Underground Electronic": 5, "Festivals": 4, "Concerts": 2, "Immersive Art": 5, "Wellness & Conscious": 4, "Creative Community": 4, "Art & Culture": 3, "Pop-ups & Secret": 5, "Networking & Conferences": 4, "Tech & AI": 3, "Nightlife & Openings": 4, "Worth Traveling For": 4 },
    genres: { "Melodic House": 5, "Organic House": 5, "Deep House": 5, "House": 4, "Afro House": 4, "Indie Dance": 4, "Techno": 3, "Progressive": 3, "Disco": 2, "Tech House": 2, "Electronic": 2 },
    homeCity: "austin", maxPrice: null
  };
  const KINDS = { artist: "Artists", genre: "Genres", label: "Record labels", venue: "Venues", promoter: "Promoters", brand: "Event brands", festival: "Festivals", community: "Communities", person: "People", city: "Cities", interest: "Interests", goal: "Goals & networking", experience: "Past experiences", account: "Followed accounts" };
  const RELATIONS = { favorite: "Favorite", follow: "Following", collaborator: "Collaborator", friend: "Friend", network: "In my network", booking_target: "Booking target", media: "Media / PR", industry: "Industry", live: "I live here", frequent: "I go often", visit: "Want to visit", played: "I've played here", attended: "I went", scene: "Scene map" };
  const CLASSES = ["Personal Experience", "Networking Opportunity", "Potential DJ Booking", "Creative Inspiration", "Potential Collaboration", "Market Research", "Competitor Event", "Travel Opportunity"];

  // Base points by kind + relation (scaled by weight/3). type decides which discovery modes it feeds.
  function basePts(kind, rel) {
    const T = (pts, type) => ({ pts, type });
    if (kind === "artist" || kind === "account") return rel === "collaborator" || rel === "friend" ? T(24, "circle") : rel === "network" ? T(14, "circle") : rel === "booking_target" ? T(10, "industry") : T(26, "taste");
    if (kind === "venue") return rel === "booking_target" ? T(11, "industry") : rel === "played" ? T(9, "industry") : rel === "network" ? T(6, "circle") : rel === "scene" ? T(4, "scene") : T(14, "taste");
    if (kind === "promoter" || kind === "brand") return rel === "booking_target" ? T(12, "industry") : rel === "network" ? T(11, "circle") : rel === "scene" ? T(4, "scene") : T(16, "taste");
    if (kind === "person") return rel === "collaborator" || rel === "friend" ? T(20, "circle") : rel === "media" || rel === "industry" ? T(9, "industry") : T(10, "circle");
    if (kind === "label") return T(11, "taste");
    if (kind === "festival") return T(18, "taste");
    if (kind === "community") return T(12, "taste");
    if (kind === "experience") return T(12, "taste");
    return T(6, "taste");
  }

  /* ---------- load from Supabase (tolerates missing tables) ---------- */
  async function load(sb) {
    const out = { profile: JSON.parse(JSON.stringify(DEFAULT_PROFILE)), entities: [], trips: [], feedback: [], ready: true };
    const page = async (t, q) => { const rows = []; for (let o = 0; ; o += 1000) { const { data, error } = await q(sb.from(t).select("*")).range(o, o + 999); if (error) throw error; rows.push(...data); if (data.length < 1000) return rows; } };
    try {
      const [p, e, t, f] = await Promise.all([sb.from("td_profile").select("*").maybeSingle(), page("td_entities", q => q.neq("status", "muted")), sb.from("td_trips").select("*").order("starts_on"), sb.from("td_feedback").select("*").order("created_at", { ascending: false }).limit(500)]);
      if (p.error) throw p.error;
      if (p.data && p.data.data) out.profile = merge(out.profile, p.data.data);
      out.entities = e; out.trips = t.data || []; out.feedback = f.data || [];
    } catch (err) { out.ready = false; out.error = String(err.message || err); }
    return out;
  }
  const merge = (a, b) => { Object.entries(b || {}).forEach(([k, v]) => a[k] = v && typeof v === "object" && !Array.isArray(v) ? merge(a[k] || {}, v) : v); return a; };

  // Upsert helper that never overwrites Thomas's own edits.
  async function upsert(sb, rows, source) {
    if (!rows.length) return { added: 0, updated: 0 };
    const at = new Date().toISOString(); const byKey = new Map();
    rows.forEach(r => { const n = r.norm || norm(r.name); if (!n || !r.kind) return; const k = r.kind + "|" + n; const prev = byKey.get(k); byKey.set(k, prev ? { ...prev, ...r, tags: [...new Set([...(prev.tags || []), ...(r.tags || [])])], weight: Math.max(prev.weight ?? 0, r.weight ?? 0) } : { ...r, norm: n }); });
    const list = [...byKey.values()]; let added = 0, updated = 0;
    for (let i = 0; i < list.length; i += 500) {
      const chunk = list.slice(i, i + 500);
      const { data: ex } = await sb.from("td_entities").select("id,kind,norm,edited,sources,tags,weight,relation").in("norm", chunk.map(r => r.norm));
      const exMap = new Map((ex || []).map(x => [x.kind + "|" + x.norm, x]));
      const up = chunk.map(r => { const x = exMap.get(r.kind + "|" + r.norm); const src = { source, ref: r.ref || "", at };
        const row = { kind: r.kind, name: String(r.name).trim().slice(0, 200), norm: r.norm, relation: r.relation || "favorite", weight: r.weight ?? 3, status: r.status || "active", city: r.city || "", handle: r.handle || "", url: r.url || "", tags: r.tags || [], notes: r.notes || "", data: r.data || {}, updated_at: at };
        if (!x) { added++; return { ...row, sources: [src] }; }
        updated++;
        const sources = [...(x.sources || []).filter(s => s.source !== source), src];
        if (x.edited) return { _edited: true, id: x.id, sources, updated_at: at };
        const rank = r2 => ["friend", "collaborator", "favorite", "follow", "booking_target", "played", "network", "media", "industry", "attended", "scene"].indexOf(r2);
        return { ...row, id: x.id, sources, tags: [...new Set([...(x.tags || []), ...row.tags])], weight: Math.max(x.weight ?? 0, row.weight), relation: rank(x.relation) >= 0 && rank(x.relation) < rank(row.relation) ? x.relation : row.relation };
      });
      const full = up.filter(r => !r._edited), keep = up.filter(r => r._edited);
      if (full.length) { const { error } = await sb.from("td_entities").upsert(full, { onConflict: "owner_id,kind,norm" }); if (error) throw error; }
      for (const r of keep) await sb.from("td_entities").update({ sources: r.sources, updated_at: at }).eq("id", r.id);
    }
    await sb.from("td_imports").insert({ source, added, updated }).then(() => {}, () => {});
    return { added, updated };
  }

  /* ---------- index ---------- */
  function index(W, extras = {}) {
    const P = W.profile || DEFAULT_PROFILE;
    const idx = { profile: P, byKind: {}, first: new Map(), compactMap: new Map(), genreW: { ...P.genres }, catW: { ...P.weights }, trips: (W.trips || []).filter(t => t.status !== "suggested"), suggestedTrips: (W.trips || []).filter(t => t.status === "suggested"), experiences: [], venueInfo: new Map(), home: P.homeCity, feedback: W.feedback || [] };
    (W.entities || []).forEach(e => {
      if (e.status === "muted") return;
      (idx.byKind[e.kind] ||= []).push(e);
      if (e.kind === "genre") { const g = Object.keys(idx.genreW).find(k => norm(k) === e.norm) || e.name; idx.genreW[g] = e.weight; return; }
      if (e.kind === "interest") { const c = CATEGORIES.find(k => norm(k) === e.norm); if (c) idx.catW[c] = e.weight; }
      if (e.kind === "experience") idx.experiences.push({ e, t: tokens(e.name) });
      const n = e.norm || norm(e.name); if (!n || n.length < 3) return;
      const ft = n.split(" ")[0]; (idx.first.get(ft) || idx.first.set(ft, []).get(ft)).push(e);
      const c = compact(e.handle || e.name); if (c.length >= 4) (idx.compactMap.get(c) || idx.compactMap.set(c, []).get(c)).push(e);
    });
    (extras.venues || []).forEach(v => { const n = norm(v.name); if (n) idx.venueInfo.set(n, v); });
    return idx;
  }

  /* ---------- match: which of my world's entities appear in an event (or any text) ---------- */
  function phraseIn(hayTokens, n) {
    const w = n.split(" "); if (!w.length) return false;
    for (let i = 0; i <= hayTokens.length - w.length; i++) { let ok = true; for (let j = 0; j < w.length; j++) if (hayTokens[i + j] !== w[j]) { ok = false; break; } if (ok) return true; }
    return false;
  }
  function matchEvent(e, idx) {
    const hits = new Map(), add = (ent, where) => { if (!hits.has(ent.id || ent.kind + ent.norm)) hits.set(ent.id || ent.kind + ent.norm, { ent, where }); };
    const people = [...(e.artists || []), ...(e.organizers || [])];
    people.forEach(p => { const c = compact(p); (idx.compactMap.get(c) || []).forEach(ent => add(ent, "lineup")); const n = norm(p); (idx.first.get(n.split(" ")[0]) || []).forEach(ent => { if (ent.norm === n && ent.kind !== "venue") add(ent, "lineup"); }); });
    const vn = norm(e.venue_name);
    if (vn) (idx.byKind.venue || []).forEach(ent => { if (ent.norm.length >= 4 && (vn === ent.norm || (ent.norm.includes(" ") || ent.norm.length >= 6) && (vn.startsWith(ent.norm + " ") || vn.endsWith(" " + ent.norm) || vn.includes(" " + ent.norm + " ") || ent.norm.startsWith(vn + " ")))) add(ent, "venue"); });
    const titleT = norm(e.title).split(" "), descT = norm(String(e.description || "").slice(0, 600)).split(" ");
    const scan = (T, strict) => T.forEach((t, i) => (idx.first.get(t) || []).forEach(ent => {
      if (ent.kind === "venue" || ent.kind === "genre" || ent.kind === "interest" || ent.kind === "experience" || ent.kind === "city" || ent.kind === "goal") return;
      const multi = ent.norm.includes(" ");
      if (strict && !multi) return;                       // descriptions: only multi-word names
      if (!multi && ent.norm.length < 5) return;          // short one-word names are too ambiguous
      if (phraseIn(T.slice(i, i + ent.norm.split(" ").length), ent.norm)) add(ent, strict ? "description" : "title");
    }));
    scan(titleT, false); scan(descT, true);
    return [...hits.values()];
  }
  function match(text, idx) { return matchEvent({ title: text, description: text }, idx).map(h => h.ent); }

  function tripFor(e, idx) {
    return idx.trips.find(t => e.local_date >= t.starts_on && e.local_date <= t.ends_on && (t.city_id && t.city_id === e.city_id || norm(t.city) && (norm(e.locality).includes(norm(t.city)) || norm((e._cityName || "")) === norm(t.city))));
  }

  /* ---------- learning from marks + feedback ---------- */
  function learn(events, marks, feedback) {
    const L = { tags: {}, venues: {}, people: {} }, add = (o, k, v) => { if (k) o[k] = (o[k] || 0) + v; };
    const fb = {}; (feedback || []).forEach(f => { const v = { more: 1.5, great: 2, less: -1.5, not_my_sound: -2, too_far: -0.5, too_pricey: -0.5 }[f.signal] || 0; if (f.event_id) fb[f.event_id] = (fb[f.event_id] || 0) + v; });
    events.forEach(e => {
      const m = marks[e.id] || {};
      let v = (m.state === "attending" ? 2 : m.state === "interested" || m.saved ? 1 : m.state === "not_interested" || m.hidden ? -1.5 : 0) + (fb[e.id] || 0);
      if (!v) return;
      [...(e.categories || []), ...(e.genres || [])].forEach(t => add(L.tags, t, v));
      add(L.venues, norm(e.venue_name), v);
      [...(e.artists || []), ...(e.organizers || [])].forEach(p => add(L.people, norm(p), v));
    });
    return L;
  }

  /* ---------- explainable score ---------- */
  function score(e, idx, ctx = {}) {
    const C = [], push = (type, label, pts, ent) => { if (Math.abs(pts) >= 0.5) C.push({ type, label, pts: Math.round(pts), ent: ent ? { kind: ent.kind, name: ent.name, relation: ent.relation } : null }); };
    // 1. Kind of experience
    const cw = (e.categories || []).map(c => [c, idx.catW[c] ?? 2]).sort((a, b) => b[1] - a[1]);
    if (cw.length) { push("interest", `${cw[0][0]} — you rate it ${cw[0][1]}/5`, cw[0][1] * 6); if (cw[1]) push("interest", `${cw[1][0]} (${cw[1][1]}/5)`, cw[1][1] * 1.5); }
    else push("interest", "Uncategorized experience", 8);
    // 2. Sound
    const gw = (e.genres || []).map(g => [g, idx.genreW[g] ?? 1]).sort((a, b) => b[1] - a[1]);
    if (gw.length) push("sound", `${gw[0][0]} — your sound (${gw[0][1]}/5)`, gw[0][1] * 3.5);
    // 3. Entities from my world (artists, people, venues, promoters, labels…)
    const hits = matchEvent(e, idx); let entPts = 0; const circle = [], industry = [];
    hits.sort((a, b) => basePts(b.ent.kind, b.ent.relation).pts * (b.ent.weight ?? 3) - basePts(a.ent.kind, a.ent.relation).pts * (a.ent.weight ?? 3)).slice(0, 6).forEach(({ ent, where }, i) => {
      const b = basePts(ent.kind, ent.relation), w = (ent.weight ?? 3) / 3, pts = Math.max(-30, b.pts * w * (where === "description" ? 0.6 : 1) * [1, .8, .65, .5, .4, .35][i]);
      if (ent.weight < 0) { push("avoid", `${ent.name} — you'd rather avoid`, b.pts * w, ent); return; }
      entPts += pts;
      const rel = RELATIONS[ent.relation] || ent.relation, k = (KINDS[ent.kind] || ent.kind).replace(/s$/, "").toLowerCase();
      push(b.type, `${ent.name} — ${rel.toLowerCase()} (${k})${where === "description" ? ", mentioned" : ""}`, pts, ent);
      if (b.type === "circle") circle.push(ent); if (b.type === "industry") industry.push(ent);
    });
    // 4. Past experiences (ticket history): same brand/series as something you went to
    const tt = tokens(e.title);
    const exp = idx.experiences.find(x => { const A = new Set(x.t); let i = 0; tt.forEach(t => A.has(t) && i++); return x.t.length && i / Math.min(x.t.length, tt.length || 1) >= 0.6 && i >= 1; });
    if (exp) push("taste", `Like “${exp.e.name}”, which you had tickets to`, 12, exp.e);
    // 5. Travel plans
    const trip = tripFor(e, idx);
    if (trip) push("travel", `You'll be in ${trip.city} (${trip.starts_on.slice(5)} → ${trip.ends_on.slice(5)})`, 14);
    // 6. What you've liked / passed on
    const L = ctx.learned || { tags: {}, venues: {}, people: {} };
    let lv = 0; [...(e.categories || []), ...(e.genres || [])].forEach(t => lv += (L.tags[t] || 0)); lv += (L.venues[norm(e.venue_name)] || 0) * 2; (e.artists || []).forEach(a => lv += (L.people[norm(a)] || 0) * 2);
    const lp = Math.max(-18, Math.min(12, lv * 1.5));
    if (lp >= 2) push("learned", "Similar to events you saved or loved", lp); else if (lp <= -2) push("learned", "Similar to ones you passed on", lp);
    // 7. Freshness, depth, gems
    if (e.is_new) push("fresh", "Just announced", 4);
    if ((e.sources || []).length > 1) push("fresh", `Listed by ${(e.sources || []).length} sources`, 2);
    const gem = isGem(e, idx); if (gem) push("gem", gem, 3);
    const P = idx.profile;
    if (P.maxPrice != null && e.price_min != null && e.price_min > P.maxPrice) push("price", `Over your $${P.maxPrice} limit`, -10);
    if (e.status === "cancelled") push("status", "Cancelled", -40);
    const total = C.reduce((s, c) => s + c.pts, 0);
    const sc = Math.max(1, Math.min(99, Math.round(total)));
    const top = C.filter(c => c.pts > 0).sort((a, b) => b.pts - a.pts);
    return { score: sc, contributions: C.sort((a, b) => b.pts - a.pts), reasons: top.slice(0, 3).map(c => c.label.split(" — ")[0] + (c.type === "circle" ? " (your circle)" : c.type === "industry" ? " (industry)" : c.type === "travel" ? "" : "")), circle, industry, trip, gem: !!gem, hits: hits.map(h => h.ent), follows: hits.filter(h => ["follow", "favorite"].includes(h.ent.relation)).map(h => h.ent) };
  }
  function isGem(e, idx) {
    const kinds = new Set((e.sources || []).map(s => s.kind)); const onlyTM = kinds.size && [...kinds].every(k => k === "ticketmaster");
    const v = idx.venueInfo.get(norm(e.venue_name)), cap = v && Number(v.cap);
    if (cap && cap <= 450) return `Intimate room (~${cap} cap)`;
    if (!onlyTM && (e.categories || []).some(c => ["Pop-ups & Secret", "Underground Electronic", "Immersive Art", "Creative Community"].includes(c)) && (e.price_min == null || e.price_min <= 40)) return "Off-the-radar listing";
    return "";
  }
  const why = r => r.reasons.length ? r.reasons.join(" · ") : "Outside your usual orbit — here for range";

  function suggestClasses(e, idx, r) {
    r = r || score(e, idx); const c = new Set(), cats = new Set(e.categories || []), home = idx.home;
    const txt = norm(e.title + " " + e.description);
    if (cats.has("Networking & Conferences") || /mixer|meetup|summit|conference|panel|industry/.test(txt) || r.industry.some(x => x.kind === "person")) c.add("Networking Opportunity");
    if (r.industry.some(x => x.relation === "booking_target" || x.relation === "played") || cats.has("Underground Electronic") && (e.genres || []).some(g => (idx.genreW[g] || 0) >= 4)) c.add("Potential DJ Booking");
    if (cats.has("Immersive Art") || cats.has("Art & Culture") || cats.has("Pop-ups & Secret")) c.add("Creative Inspiration");
    if (r.circle.some(x => ["collaborator", "friend", "network"].includes(x.relation)) || cats.has("Creative Community") || /collab|open call|showcase/.test(txt)) c.add("Potential Collaboration");
    if (e.city_id === home && (cats.has("Underground Electronic") || cats.has("Immersive Art") || cats.has("Pop-ups & Secret"))) c.add("Market Research");
    if (e.city_id === home && cats.has("Immersive Art") && cats.has("Underground Electronic")) c.add("Competitor Event");
    if (e.city_id !== home || r.trip || cats.has("Festivals") || cats.has("Worth Traveling For")) c.add("Travel Opportunity");
    if (!c.size || cats.has("Wellness & Conscious") || cats.has("Concerts")) c.add("Personal Experience");
    return [...c];
  }

  /* ---------- discovery modes ---------- */
  const MODES = {
    foryou: { label: "For You", desc: "Everything ranked by how deeply it matches your world." },
    circle: { label: "My Circle", desc: "Events featuring your friends, collaborators, network and the artists & promoters you follow." },
    industry: { label: "Industry Radar", desc: "Rooms, promoters and people that could lead to bookings, collaborations and deals." },
    hidden: { label: "Hidden Gems", desc: "Intimate rooms, independent listings and underground events the big platforms miss." },
    zen: { label: "Find My Zen", desc: "Wellness, breathwork, sound journeys, ceremonies and conscious gatherings." },
    travel: { label: "Travel Mode", desc: "What's on where you're going — and where your world says to go next." },
    explore: { label: "Explore Everything", desc: "Every verified event, unfiltered, by date. Range beyond your usual orbit." },
    global: { label: "Global Radar", desc: "The strongest matches across every city on Earth the radar knows about." }
  };
  function inMode(mode, e, r) {
    switch (mode) {
      case "circle": return r.circle.length > 0 || r.follows.length > 0;
      case "industry": return r.industry.length > 0 || (e.categories || []).includes("Networking & Conferences") || r.circle.some(x => x.kind === "promoter");
      case "hidden": return r.gem;
      case "zen": return (e.categories || []).includes("Wellness & Conscious") || /sound bath|sound journey|breathwork|meditation|ecstatic|cacao|ceremony|yoga/.test(norm(e.title + " " + e.description));
      case "travel": return !!r.trip;
      default: return true;
    }
  }

  root.MyWorld = { norm, compact, tokens, CATEGORIES, DEFAULT_PROFILE, KINDS, RELATIONS, CLASSES, MODES, load, upsert, index, match, matchEvent, score, learn, why, suggestClasses, inMode, isGem, basePts };
  if (typeof module !== "undefined") module.exports = root.MyWorld;
})(typeof window !== "undefined" ? window : globalThis);
