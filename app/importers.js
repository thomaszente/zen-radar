/* MY WORLD importers — every one reads data Thomas already owns or explicitly hands over. Nothing is scraped. */
(function () {
  const MW = window.MyWorld, norm = MW.norm;
  const SCOUT_URL = "https://ksuesjgktcuyhipjgsyw.supabase.co", SCOUT_KEY = "sb_publishable_9Ie-JFP05QPOSxHaO21ZkA_iasEzfih";
  const junkPerson = n => !n || /noreply|no-reply|support|team|service|newsletter|notification|mailer|billing|account|info@|hello@|admin|google|apple|amazon|paypal|venmo|mailchimp|squarespace|stripe|instagram|facebook|linkedin|uber|lyft|airbnb|delta|united|american airlines/i.test(n);

  /* ---------- ZENTE'S WORLD (same database, owner session) ---------- */
  const ROLO = [
    [/^(djs|live artists|musicproducers|producers|artists|liveinstruments)$/i, "artist", "network", 2],
    [/^(promoters|promotions)$/i, "promoter", "network", 2],
    [/^(agency|agent)$/i, "person", "industry", 2],
    [/^(venues.*|clubs|warehouse|best houses|afers|venues - afters)$/i, "venue", "network", 2],
    [/^(targets for zenti gigs|top targets !!)$/i, null, "booking_target", 4],
    [/^(venue targets for zenti)$/i, "venue", "booking_target", 4],
    [/^(media.*|pr\/blogs|influencers)$/i, "person", "media", 2],
    [/^(investors|sponsors?|money|foundation)$/i, "person", "industry", 2],
    [/^(key contacts|keypeople|key females)$/i, "person", "network", 3],
    [/^(healers|wellness|ceremony|tarot)$/i, "person", "network", 2]
  ];
  async function fromZentesWorld(sb, progress = () => {}) {
    const get = async col => { const out = []; for (let o = 0; ; o += 1000) { const { data, error } = await sb.from("docs").select("id,data").eq("collection", col).range(o, o + 999); if (error) throw error; out.push(...data); if (data.length < 1000) return out; } };
    progress("Reading your Rolodex, labels, bookings, venues and goals…");
    const [rolo, labels, gigs, venues, goals, emails] = await Promise.all(["rolo", "labels", "gigs", "venues", "goals", "emailContacts"].map(get));
    const rows = [], today = new Date().toISOString().slice(0, 10);
    rolo.forEach(d => (d.data.people || []).forEach(p => {
      const name = String(p.n || "").trim(); if (!name || name.length < 2) return;
      const cats = p.c || []; let kind = null, rel = null, w = 1;
      cats.forEach(c => { const m = ROLO.find(([re]) => re.test(String(c).trim())); if (m) { if (m[1] && !kind) kind = m[1]; if (!rel || m[3] > w) { rel = m[2]; w = m[3]; } } });
      if (!rel) { rel = "network"; w = 1; }
      if (!kind) kind = /venue|club|hall|warehouse|lounge|rooftop/i.test(name) ? "venue" : "person";
      rows.push({ kind, name: name.replace(/^@/, ""), handle: p.ig || (name.startsWith("@") ? name : ""), relation: rel, weight: w, city: p.city || "", tags: cats.slice(0, 6), ref: "rolo:" + (p.id || "") });
    }));
    labels.forEach(l => { const d = l.data; if (!d.name) return; const rel = /released/i.test(d.relation || "") ? "favorite" : "industry"; rows.push({ kind: "label", name: d.name, relation: rel, weight: rel === "favorite" ? 4 : 3, url: d.link || "", tags: [d.relation || ""].filter(Boolean), ref: "labels:" + l.id }); });
    gigs.forEach(g => { const d = g.data; if (!d.title) return; const played = d.date && d.date < today && /confirm|played|done|paid|advanc/i.test(d.stage + " " + (d.bstage || ""));
      rows.push({ kind: /fest/i.test(d.title) ? "festival" : "venue", name: d.title.split(/ @ | \/ /)[0], relation: played ? "played" : "booking_target", weight: played ? 3 : 4, city: d.city || "", tags: [d.stage || ""].filter(Boolean), ref: "gigs:" + g.id });
      if (d.orgName) rows.push({ kind: "promoter", name: d.orgName, relation: played ? "played" : "booking_target", weight: 4, city: d.city || "", ref: "gigs:" + g.id }); });
    const venueIndex = venues.map(v => ({ name: v.data.name, cap: v.data.cap, city: v.data.city, type: v.data.type, genres: v.data.genres }));
    venues.filter(v => /booked|partner|favorite|love/i.test(v.data.status || "")).forEach(v => rows.push({ kind: "venue", name: v.data.name, relation: "favorite", weight: 4, city: v.data.city || "", url: v.data.link || "", handle: v.data.ig || "", ref: "venues:" + v.id }));
    goals.filter(g => g.data.title && !/done|archiv/i.test(g.data.status || "")).forEach(g => rows.push({ kind: "goal", name: g.data.title, relation: "favorite", weight: 3, tags: [g.data.area || "", g.data.horizon || ""].filter(Boolean), ref: "goals:" + g.id }));
    emails.forEach(a => (a.data.people || []).filter(p => (p.sent || 0) >= 2 && p.name && !junkPerson(p.name + " " + p.email) && !/@/.test(p.name)).forEach(p => rows.push({ kind: "person", name: p.name, relation: "network", weight: Math.min(3, 1 + Math.floor((p.sent || 0) / 5)), tags: ["email"], ref: "email:" + a.id })));
    progress(`Saving ${rows.length} items to your Taste DNA…`);
    const r = await MW.upsert(sb, rows, "zentes-world");
    return { ...r, venueIndex };
  }
  async function venueIndex(sb) {
    const out = []; for (let o = 0; ; o += 1000) { const { data, error } = await sb.from("docs").select("data->name,data->cap,data->city,data->type").eq("collection", "venues").range(o, o + 999); if (error) return out; out.push(...data); if (data.length < 1000) return out; }
  }

  /* ---------- ZEN SCOUT (its own database; you sign in with your ZEN SCOUT login) ---------- */
  async function fromZenScout(sb, email, password, progress = () => {}) {
    const sc = window.supabase.createClient(SCOUT_URL, SCOUT_KEY, { auth: { persistSession: false, autoRefreshToken: false, storageKey: "zr-scout" } });
    progress("Signing in to ZEN SCOUT…");
    const { error } = await sc.auth.signInWithPassword({ email, password }); if (error) throw new Error("ZEN SCOUT: " + error.message);
    const [m, o, v] = await Promise.all([sc.from("markets").select("id,name"), sc.from("organizations").select("name,kind,genres,instagram,website,market_id"), sc.from("venues").select("name,kind,market_id,website,instagram")]);
    if (o.error || v.error) throw new Error("ZEN SCOUT: " + ((o.error || v.error).message));
    const mk = Object.fromEntries((m.data || []).map(x => [x.id, x.name]));
    const rows = [
      ...(o.data || []).filter(x => x.name).map(x => ({ kind: /venue/i.test(x.kind || "") ? "venue" : /brand|series|party/i.test(x.kind || "") ? "brand" : "promoter", name: x.name, relation: "scene", weight: 1, city: mk[x.market_id] || "", handle: x.instagram || "", url: x.website || "", tags: [].concat(x.genres || []).slice(0, 5), ref: "scout:org" })),
      ...(v.data || []).filter(x => x.name).map(x => ({ kind: "venue", name: x.name, relation: "scene", weight: 1, city: mk[x.market_id] || "", handle: x.instagram || "", url: x.website || "", tags: [x.kind || ""].filter(Boolean), ref: "scout:venue" }))
    ];
    await sc.auth.signOut();
    progress(`Saving ${rows.length} scene entries…`);
    return { ...(await MW.upsert(sb, rows, "zen-scout")), markets: Object.values(mk) };
  }

  /* ---------- files & lists ---------- */
  function parseCSV(text) {
    const rows = [], s = String(text).replace(/\r/g, ""); let row = [], cell = "", q = false;
    for (let i = 0; i < s.length; i++) { const c = s[i];
      if (q) { if (c === '"' && s[i + 1] === '"') { cell += '"'; i++; } else if (c === '"') q = false; else cell += c; }
      else if (c === '"') q = true; else if (c === ",") { row.push(cell); cell = ""; } else if (c === "\n") { row.push(cell); rows.push(row); row = []; cell = ""; } else cell += c; }
    if (cell || row.length) { row.push(cell); rows.push(row); }
    return rows.filter(r => r.some(x => x.trim()));
  }
  function fromCSV(text, defaults = {}) {
    const r = parseCSV(text); if (!r.length) return [];
    const head = r[0].map(h => norm(h)), has = head.includes("name");
    const body = has ? r.slice(1) : r, col = k => head.indexOf(k);
    return body.map(c => has ? ({ kind: (c[col("kind")] || defaults.kind || "artist").trim().toLowerCase(), name: (c[col("name")] || "").trim(), relation: (c[col("relation")] || defaults.relation || "favorite").trim().toLowerCase().replace(/ /g, "_"), weight: Number(c[col("weight")]) || defaults.weight || 3, city: c[col("city")] || "", handle: c[col("handle")] || c[col("instagram")] || "", url: c[col("url")] || "", notes: c[col("notes")] || "" })
      : ({ ...defaults, name: (c[0] || "").trim() })).filter(x => x.name && MW.KINDS[x.kind]);
  }
  const fromList = (text, d) => String(text).split(/\n|,(?![^(]*\))/).map(s => s.replace(/^[-•*\d.)\s]+/, "").trim()).filter(Boolean).map(name => ({ ...d, name, handle: name.startsWith("@") ? name : "" }));
  function fromInstagram(json) {
    const j = typeof json === "string" ? JSON.parse(json) : json;
    const list = Array.isArray(j) ? j : j.relationships_following || j.following || [];
    return list.flatMap(x => (x.string_list_data || []).map(s => s.value || (s.href || "").split("/").filter(Boolean).pop()).concat(x.title ? [x.title] : [])).filter(Boolean)
      .map(h => ({ kind: "account", name: h, handle: "@" + h.replace(/^@/, ""), relation: "follow", weight: 2, url: "https://instagram.com/" + h.replace(/^@/, "") }));
  }
  function fromSpotifyExport(files) { // [{name, json}]
    const A = {};
    files.forEach(({ name, json }) => { const j = typeof json === "string" ? JSON.parse(json) : json;
      if (/YourLibrary/i.test(name)) { (j.artists || []).forEach(a => A[a.name] = (A[a.name] || 0) + 3e7); (j.tracks || []).forEach(t => A[t.artist] = (A[t.artist] || 0) + 6e5); }
      else if (Array.isArray(j)) j.forEach(p => { const a = p.artistName || p.master_metadata_album_artist_name; const ms = p.msPlayed ?? p.ms_played ?? 0; if (a) A[a] = (A[a] || 0) + ms; }); });
    const list = Object.entries(A).filter(([a]) => a && a !== "null").sort((a, b) => b[1] - a[1]).slice(0, 200);
    return list.map(([name, ms], i) => ({ kind: "artist", name, relation: "favorite", weight: i < 25 ? 5 : i < 80 ? 4 : 3, tags: ["spotify export"], data: { hours: Math.round(ms / 36e5) } }));
  }
  const EVENT_HOSTS = /(ra\.co|residentadvisor|dice\.fm|link\.dice|posh\.vip|eventbrite|lu\.ma|luma\.com|partiful|tixr|shotgun\.live|ticketmaster|livenation|seetickets|axs\.com|bandsintown|songkick|ticketweb|etix|withfriends|universe\.com|fever|facebook\.com\/events|fb\.me\/e|do512|do305|donyc|meetup\.com|resident|eventcombo|ticketleap|ticketspice|bpt\.me|brownpapertickets|showclix|feverup)/i;
  function fromWhatsApp(text) {
    const lines = String(text).split(/\r?\n/), out = new Map();
    let cur = { date: "", who: "" };
    lines.forEach(l => {
      const m = l.match(/^\[?(\d{1,2}[./-]\d{1,2}[./-]\d{2,4}),?\s+[\d:]+(?:\s?[AP]M)?\]?\s*(?:-\s*)?([^:]{1,40}):/i); if (m) cur = { date: m[1], who: m[2].trim() };
      (l.match(/https?:\/\/[^\s<>"')]+/g) || []).forEach(u => { u = u.replace(/[.,;!?]+$/, ""); if (!EVENT_HOSTS.test(u) && !/event|tickets?|rsvp|party|festival|lineup/i.test(u)) return; if (!out.has(u)) out.set(u, { url: u, date: cur.date, who: cur.who, text: l.replace(/https?:\/\/\S+/g, "").slice(0, 160) }); });
    });
    return [...out.values()];
  }
  // Minimal .zip reader (WhatsApp exports are zipped on iPhone) — stored/deflated entries via DecompressionStream.
  async function unzipText(buf, match = /\.txt$/i) {
    const dv = new DataView(buf), u8 = new Uint8Array(buf); let eocd = -1;
    for (let i = u8.length - 22; i >= 0; i--) if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
    if (eocd < 0) throw new Error("Not a zip file");
    let p = dv.getUint32(eocd + 16, true); const n = dv.getUint16(eocd + 10, true);
    for (let k = 0; k < n; k++) {
      const method = dv.getUint16(p + 10, true), csize = dv.getUint32(p + 20, true), nl = dv.getUint16(p + 28, true), xl = dv.getUint16(p + 30, true), cl = dv.getUint16(p + 32, true), off = dv.getUint32(p + 42, true);
      const name = new TextDecoder().decode(u8.slice(p + 46, p + 46 + nl)); p += 46 + nl + xl + cl;
      if (!match.test(name)) continue;
      const start = off + 30 + dv.getUint16(off + 26, true) + dv.getUint16(off + 28, true), data = u8.slice(start, start + csize);
      if (method === 0) return new TextDecoder().decode(data);
      const ds = new Blob([data]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
      return await new Response(ds).text();
    }
    throw new Error("No chat .txt inside the zip");
  }

  /* ---------- trip detection from calendar events ---------- */
  const CITY_LIST = ["Austin", "Miami", "New York", "Brooklyn", "Los Angeles", "San Francisco", "San Diego", "Denver", "Chicago", "Seattle", "Portland", "Las Vegas", "Nashville", "New Orleans", "Houston", "Dallas", "Atlanta", "Detroit", "Boston", "Washington", "Philadelphia", "Phoenix", "Joshua Tree", "Palm Springs", "Black Rock City", "Burning Man", "Mexico City", "CDMX", "Tulum", "Cancun", "Playa del Carmen", "Oaxaca", "Guadalajara", "Toronto", "Montreal", "Vancouver", "London", "Paris", "Berlin", "Amsterdam", "Ibiza", "Barcelona", "Madrid", "Lisbon", "Porto", "Rome", "Milan", "Athens", "Mykonos", "Tbilisi", "Istanbul", "Dubai", "Tel Aviv", "Cape Town", "Marrakech", "Bali", "Tokyo", "Seoul", "Bangkok", "Sydney", "Melbourne", "Buenos Aires", "São Paulo", "Rio de Janeiro", "Medellín", "Bogotá", "Cartagena", "Santa Teresa", "Costa Rica", "Puerto Rico", "San Juan", "Havana", "Kingston", "Reykjavik", "Copenhagen", "Stockholm", "Prague", "Budapest", "Vienna", "Zurich", "Geneva"];
  function detectTrips(events, home, extraCities = []) {
    const cities = [...new Set([...extraCities, ...CITY_LIST])].filter(c => norm(c) !== norm(home));
    const hits = [];
    events.forEach(e => { const hay = " " + norm(e.title + " " + e.location) + " ";
      const c = cities.find(c => hay.includes(" " + norm(c) + " ")); if (!c || !e.start) return;
      hits.push({ city: c === "CDMX" ? "Mexico City" : c === "Brooklyn" ? "New York" : c === "Burning Man" ? "Black Rock City" : c, start: e.start, end: e.end && e.end > e.start ? e.end : e.start, ref: e.id, title: e.title }); });
    hits.sort((a, b) => a.city.localeCompare(b.city) || a.start.localeCompare(b.start));
    const trips = [];
    hits.forEach(h => { const t = trips[trips.length - 1];
      const gap = t && (new Date(h.start) - new Date(t.ends_on)) / 864e5;
      if (t && t.city === h.city && gap <= 3) { t.ends_on = h.end > t.ends_on ? h.end : t.ends_on; t.titles.push(h.title); }
      else trips.push({ city: h.city, starts_on: h.start, ends_on: h.end, ref: "gcal:" + h.ref, titles: [h.title] }); });
    return trips;
  }

  window.ZRImport = { fromZentesWorld, venueIndex, fromZenScout, fromCSV, fromList, fromInstagram, fromSpotifyExport, fromWhatsApp, unzipText, detectTrips, parseCSV };
})();
