/* ZEN RADAR — personal relevance engine (transparent, rule-based, learns from your marks & follows). */
(function (root) {
  const norm = s => String(s || "").normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/&/g, " and ").replace(/[^a-z0-9]+/g, " ").trim();

  const DEFAULT_PREFS = {
    weights: { // 0–5 — how much each world matters to you
      "Underground Electronic": 5, "Festivals": 4, "Concerts": 2, "Immersive Art": 5, "Wellness & Conscious": 4, "Creative Community": 4,
      "Art & Culture": 3, "Pop-ups & Secret": 5, "Networking & Conferences": 4, "Tech & AI": 3, "Nightlife & Openings": 4, "Worth Traveling For": 4
    },
    genres: { "Melodic House": 5, "Organic House": 5, "Deep House": 5, "House": 4, "Afro House": 4, "Indie Dance": 4, "Techno": 3, "Progressive": 3, "Disco": 2, "Tech House": 2, "Electronic": 2 },
    homeCity: "austin", maxPrice: null
  };

  const CLASSES = ["Personal Experience", "Networking Opportunity", "Potential DJ Booking", "Creative Inspiration", "Potential Collaboration", "Market Research", "Competitor Event", "Travel Opportunity"];

  // Learned affinities from what you marked: tag → +/- weight
  function learn(events, marks) {
    const L = { tags: {}, venues: {}, people: {} };
    const add = (o, k, v) => { if (k) o[k] = (o[k] || 0) + v; };
    events.forEach(e => {
      const m = marks[e.id]; if (!m) return;
      const v = m.state === "attending" ? 2 : m.state === "interested" || m.saved ? 1 : m.state === "not_interested" || m.hidden ? -1.5 : 0;
      if (!v) return;
      [...(e.categories || []), ...(e.genres || [])].forEach(t => add(L.tags, t, v));
      add(L.venues, norm(e.venue_name), v);
      [...(e.artists || []), ...(e.organizers || [])].forEach(p => add(L.people, norm(p), v));
    });
    return L;
  }

  function followHits(e, follows) {
    const hay = " " + norm([e.title, (e.artists || []).join(" | "), (e.organizers || []).join(" | "), e.venue_name, e.description].join(" | ")) + " ";
    const people = new Set([...(e.artists || []), ...(e.organizers || [])].map(norm));
    const hits = [];
    follows.forEach(f => {
      const n = f.norm || norm(f.name); if (!n || n.length < 3) return;
      const inList = f.kind === "venue" ? norm(e.venue_name).includes(n) || n.includes(norm(e.venue_name) || "@@") : people.has(n);
      if (inList || hay.includes(" " + n + " ")) hits.push(f);
    });
    return hits;
  }

  function score(e, ctx) {
    const P = ctx.prefs || DEFAULT_PREFS, reasons = []; let s = 0;
    // 1. what kind of experience
    const cw = (e.categories || []).map(c => [c, P.weights[c] ?? 2]).sort((a, b) => b[1] - a[1]);
    if (cw.length) { s += cw[0][1] * 7; if (cw[1]) s += cw[1][1] * 2; if (cw[0][1] >= 4) reasons.push(cw[0][0]); }
    else s += 8;
    // 2. sound
    const gw = (e.genres || []).map(g => [g, P.genres[g] ?? 1]).sort((a, b) => b[1] - a[1]);
    if (gw.length) { s += gw[0][1] * 3; if (gw[0][1] >= 4) reasons.unshift(gw[0][0]); }
    // 3. follows
    const hits = followHits(e, ctx.follows || []);
    hits.slice(0, 3).forEach(f => { s += f.kind === "artist" ? 28 : f.kind === "venue" ? 14 : 18; });
    if (hits.length) reasons.unshift("you follow " + hits.slice(0, 2).map(f => f.name).join(" & "));
    // 4. what you've liked before
    const L = ctx.learned || { tags: {}, venues: {}, people: {} };
    let lv = 0; [...(e.categories || []), ...(e.genres || [])].forEach(t => lv += (L.tags[t] || 0)); lv += (L.venues[norm(e.venue_name)] || 0) * 2;
    [...(e.artists || [])].forEach(a => lv += (L.people[norm(a)] || 0) * 2);
    const learnedPts = Math.max(-18, Math.min(12, lv * 1.5)); s += learnedPts;
    if (learnedPts >= 5) reasons.push("like events you saved");
    if (learnedPts <= -6) reasons.push("similar to ones you passed on");
    // 5. freshness & hidden gems
    if (e.is_new) { s += 5; reasons.push("just announced"); }
    const kinds = new Set((e.sources || []).map(x => x.kind));
    if (kinds.size && ![...kinds].every(k => k === "ticketmaster")) s += 4;
    if ((e.sources || []).length > 1) s += 3;
    if (P.maxPrice != null && e.price_min != null && e.price_min > P.maxPrice) s -= 10;
    if (e.status === "cancelled") s -= 40;
    const sc = Math.max(1, Math.min(99, Math.round(s)));
    return { score: sc, reasons: [...new Set(reasons)].slice(0, 3), follows: hits };
  }

  function why(r) {
    if (!r.reasons.length) return "Outside your usual orbit — here for range.";
    const t = r.reasons.join(" · "); return t.charAt(0).toUpperCase() + t.slice(1);
  }

  // Suggested professional/personal classifications (you can override per event)
  function suggestClasses(e, ctx) {
    const c = new Set(), cats = new Set(e.categories || []), home = (ctx.prefs || DEFAULT_PREFS).homeCity;
    const txt = norm(e.title + " " + e.description);
    if (cats.has("Networking & Conferences") || /mixer|meetup|summit|conference|panel|industry/.test(txt)) c.add("Networking Opportunity");
    if (cats.has("Underground Electronic") && (e.genres || []).some(g => ((ctx.prefs || DEFAULT_PREFS).genres[g] || 0) >= 4)) c.add("Potential DJ Booking");
    if (cats.has("Immersive Art") || cats.has("Art & Culture") || cats.has("Pop-ups & Secret")) c.add("Creative Inspiration");
    if (cats.has("Creative Community") || /collab|open call|showcase|artist call/.test(txt)) c.add("Potential Collaboration");
    if (e.city_id === home && (cats.has("Underground Electronic") || cats.has("Immersive Art") || cats.has("Pop-ups & Secret"))) c.add("Market Research");
    if (e.city_id === home && cats.has("Immersive Art") && cats.has("Underground Electronic")) c.add("Competitor Event");
    if (e.city_id !== home || cats.has("Worth Traveling For") || cats.has("Festivals")) c.add("Travel Opportunity");
    if (!c.size || cats.has("Wellness & Conscious") || cats.has("Concerts")) c.add("Personal Experience");
    return [...c];
  }

  root.ZRScore = { DEFAULT_PREFS, CLASSES, learn, score, why, suggestClasses, followHits, norm };
  if (typeof module !== "undefined") module.exports = root.ZRScore;
})(typeof window !== "undefined" ? window : globalThis);
