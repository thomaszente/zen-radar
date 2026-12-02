/* MY WORLD — Taste DNA editor, Connections Center, Trips, Profile. Renders inside ZEN RADAR at #/world/... */
(function () {
  const Z = () => window.ZR, I = window.ZRImport;
  const MW = window.MyWorld;
  const st = { q: "", kind: "", rel: "", limit: 150, conns: null, gstatus: null, trips: null, tickets: null, wa: null, busy: "" };
  const SUBS = [["dna", "Taste DNA"], ["connections", "Connections"], ["trips", "Trips"], ["profile", "Profile & weights"]];

  function view(r) {
    const { esc } = Z(), S = Z().S;
    const head = `<div class="worldhead"><div><div class="eyebrow">MY WORLD · TASTE DNA</div><h2>The intelligence behind everything you discover</h2><p class="meta">Private to you. Shared by every ZENTE'S WORLD app through one layer — ZEN RADAR is the first to use it.</p></div>
      <div class="seg">${SUBS.map(([k, l]) => `<a href="#/world/${k}" class="${r.sub === k ? "on" : ""}">${l}</a>`).join("")}</div></div>
      ${S.W.ready ? "" : `<div class="panel warnp"><b>Taste DNA storage isn't set up yet.</b> <span class="meta">The database tables need one approval in Supabase. Until then this section is read-only and ZEN RADAR uses its basic follows.</span></div>`}`;
    const body = { dna: vDNA, connections: vConnections, trips: vTrips, profile: vProfile }[r.sub] || vDNA;
    return head + body(r);
  }

  /* ---------- Taste DNA ---------- */
  function vDNA() {
    const { esc, S } = Z(), E = S.W.entities, counts = {};
    E.forEach(e => counts[e.kind] = (counts[e.kind] || 0) + 1);
    const q = MW.norm(st.q), list = E.filter(e => (!st.kind || e.kind === st.kind) && (!st.rel || e.relation === st.rel) && (!q || e.norm.includes(q) || MW.norm(e.city).includes(q) || (e.tags || []).some(t => MW.norm(t).includes(q))))
      .sort((a, b) => (b.weight - a.weight) || a.name.localeCompare(b.name));
    const srcBadge = e => (e.sources || []).map(s => `<span class="src">${esc(s.source)}</span>`).join("");
    const row = e => `<tr data-id="${esc(e.id)}"><td><b>${esc(e.name)}</b>${e.handle && e.handle.replace(/^@/, "") !== e.name ? ` <span class="meta">${esc(e.handle)}</span>` : ""}<div class="meta" style="font-size:12px">${esc(MW.KINDS[e.kind] || e.kind)}${e.city ? " · " + esc(e.city) : ""} ${srcBadge(e)}${e.edited ? '<span class="src mine">edited</span>' : ""}</div></td>
      <td><select class="sel sm" data-erel>${Object.entries(MW.RELATIONS).map(([k, l]) => `<option value="${k}" ${e.relation === k ? "selected" : ""}>${l}</option>`).join("")}</select></td>
      <td class="wcell"><input type="range" min="-5" max="5" value="${e.weight}" data-ew><b>${e.weight}</b></td>
      <td style="text-align:right;white-space:nowrap"><button class="btn sm" data-emute title="Hide from matching">Mute</button></td></tr>`;
    return `<div class="dnastats">${Object.entries(MW.KINDS).map(([k, l]) => `<button class="stat ${st.kind === k ? "on" : ""}" data-kind="${k}"><b>${counts[k] || 0}</b>${esc(l)}</button>`).join("")}</div>
    <div class="panel"><div class="row spread"><h3>${st.kind ? esc(MW.KINDS[st.kind]) : "Everything in your world"} <span class="meta" style="font-size:14px">${list.length}</span></h3>
      <div class="row"><input class="f" id="dq" placeholder="Search names, cities, tags…" value="${esc(st.q)}" style="width:220px"><select class="sel" id="drel"><option value="">Any relation</option>${Object.entries(MW.RELATIONS).map(([k, l]) => `<option value="${k}" ${st.rel === k ? "selected" : ""}>${l}</option>`).join("")}</select>${st.kind || st.rel || st.q ? `<button class="btn sm" id="dclr">Clear</button>` : ""}</div></div>
      <form class="row addrow" id="dadd"><select class="sel" id="ak">${Object.entries(MW.KINDS).filter(([k]) => k !== "experience" && k !== "account").map(([k, l]) => `<option value="${k}" ${st.kind === k ? "selected" : ""}>${l.replace(/s$/, "")}</option>`).join("")}</select><input class="f" id="an" placeholder="Add an artist, venue, label, friend, festival…" style="flex:1"><select class="sel" id="ar">${Object.entries(MW.RELATIONS).map(([k, l]) => `<option value="${k}">${l}</option>`).join("")}</select><select class="sel" id="aw">${[5, 4, 3, 2, 1, -2, -5].map(w => `<option value="${w}" ${w === 4 ? "selected" : ""}>Weight ${w}</option>`).join("")}</select><button class="btn gold">Add</button></form>
      ${list.length ? `<table class="tbl dna"><thead><tr><th>Name</th><th>Relation</th><th>Weight</th><th></th></tr></thead><tbody>${list.slice(0, st.limit).map(row).join("")}</tbody></table>${list.length > st.limit ? `<div style="text-align:center;margin-top:10px"><button class="btn" id="dmore">Show more (${list.length - st.limit})</button></div>` : ""}`
        : `<div class="empty" style="padding:30px">Nothing here yet. <a href="#/world/connections">Connect your world</a> to fill it in seconds, or add things above.</div>`}
      <p class="meta" style="font-size:12px;margin-top:12px">Weight = how strongly it pulls recommendations (−5 avoid … 5 always surface). Imports never overwrite anything you've edited.</p></div>`;
  }

  /* ---------- Connections Center ---------- */
  function vConnections() {
    const { esc, S, ago } = Z(), C = st.conns || [], env = S.env || {};
    const sp = C.find(c => c.provider === "spotify" && c.status === "connected");
    const imp = (src) => { const x = (st.imports || []).find(i => i.source === src); return x ? `<span class="st ok">last import ${ago(x.created_at)} · +${x.added} new, ${x.updated} updated</span>` : `<span class="st">not imported yet</span>`; };
    const card = (title, sub, status, body, tag = "") => `<div class="conn"><div class="row spread"><div><h4>${title} ${tag}</h4><p class="meta">${sub}</p></div>${status}</div>${body}</div>`;
    const busy = k => st.busy === k ? " disabled" : "";
    return `<div class="conngrid">
      ${card("ZENTE'S WORLD", "Your Rolodex (DJs, promoters, venues, booking targets), record labels, ZENTI BOOKING gigs & targets, ZEN ATLAS venues, goals and the people you email most.", imp("zentes-world"), `<button class="btn gold" data-sync="zw"${busy("zw")}>${st.busy === "zw" ? "Syncing…" : "Sync now"}</button>`, `<span class="tag ok">built in</span>`)}
      ${card("ZEN SCOUT", "Promoters, collectives and venues from your scouting markets — powers Hidden Gems and Industry Radar. Sign in with your ZEN SCOUT login (used once, never stored).", imp("zen-scout"), `<form class="row" id="scoutForm"><input class="f" type="email" id="scE" placeholder="ZEN SCOUT email" autocomplete="username"><input class="f" type="password" id="scP" placeholder="Password" autocomplete="current-password"><button class="btn gold"${busy("scout")}>${st.busy === "scout" ? "Importing…" : "Import"}</button></form>`, `<span class="tag ok">ready</span>`)}
      ${card("Spotify", "Top artists (4 weeks, 6 months, all-time), artists you follow and recent plays → your sound and favorite artists. Official API, read-only.", sp ? `<span class="st ok">connected${sp.account ? " · " + esc(sp.account) : ""}${sp.last_sync_at ? " · synced " + ago(sp.last_sync_at) : ""}</span>` : env.SPOTIFY_CLIENT_ID ? `<span class="st">not connected</span>` : `<span class="st needs_credentials">needs app keys</span>`,
        sp ? `<div class="row"><button class="btn gold" data-sync="spotify"${busy("spotify")}>${st.busy === "spotify" ? "Syncing…" : "Sync listening"}</button><button class="btn" data-sp="disconnect">Disconnect</button></div>${sp.last_error ? `<div class="changes">${esc(sp.last_error)}</div>` : ""}`
        : env.SPOTIFY_CLIENT_ID ? `<button class="btn gold" data-sp="start">Connect Spotify</button>` : `<div class="meta" style="font-size:12.5px">Needs <code>SPOTIFY_CLIENT_ID</code> + <code>SPOTIFY_CLIENT_SECRET</code> on Vercel — see setup steps below. Meanwhile, use your Spotify data export ↓</div>`, `<span class="tag">OAuth</span>`)}
      ${card("Spotify data export", "No keys needed: Spotify → Account → Privacy → Download your data. Drop in YourLibrary.json and StreamingHistory*.json.", imp("spotify-export"), `<input type="file" accept=".json" multiple data-file="spotify">`, `<span class="tag ok">ready</span>`)}
      ${card("Google Calendar → trips", "Finds upcoming calendar events in other cities and proposes trips. Nothing is saved until you confirm.", (st.gstatus && st.gstatus.calendar && st.gstatus.calendar.length) ? `<span class="st ok">via ZENTE'S WORLD · ${esc(st.gstatus.calendar[0])}</span>` : `<span class="st">uses ZENTE'S WORLD's Google link</span>`, `<button class="btn gold" data-sync="trips"${busy("trips")}>${st.busy === "trips" ? "Scanning…" : "Detect trips"}</button>${st.trips ? tripSuggestions() : ""}`, `<span class="tag ok">connected</span>`)}
      ${card("Gmail → ticket history", "Reads only email headers (sender + subject) in your connected Gmail accounts to find ticket confirmations from RA, DICE, POSH, Eventbrite, Luma, Partiful… Builds your past-experiences history. Message bodies are never read.", (st.gstatus && st.gstatus.gmail) ? `<span class="st ok">${st.gstatus.gmail.length} account${st.gstatus.gmail.length === 1 ? "" : "s"}</span>` : `<span class="st">via ZENTE'S WORLD</span>`, `<button class="btn gold" data-sync="tickets"${busy("tickets")}>${st.busy === "tickets" ? "Scanning… (up to a minute)" : "Scan ticket history"}</button>${st.tickets ? ticketList() : ""}`, `<span class="tag ok">connected</span>`)}
      ${card("Instagram", "Instagram's API no longer shares who you follow. Use your data export: Accounts Center → Your information → Download your information → Followers and following (JSON). Drop in following.json.", imp("instagram-export"), `<input type="file" accept=".json" data-file="instagram">`, `<span class="tag">export file</span>`)}
      ${card("LinkedIn — professional network", "LinkedIn → Settings → Data privacy → Get a copy of your data → Connections. Drop in Connections.csv.", imp("linkedin-export"), `<input type="file" accept=".csv" data-file="linkedin">`, `<span class="tag">export file</span>`)}
      ${card("WhatsApp community groups", "In a group: ⋯ → Export chat → Without media. Drop the .zip or .txt here — event links shared in the group are pulled out and read from their official pages.", imp("whatsapp"), `<input type="file" accept=".zip,.txt" data-file="whatsapp">${st.wa ? waList() : ""}`, `<span class="tag">export file</span>`)}
      ${card("SoundCloud · Resident Advisor · Bandsintown · Songkick", "No open APIs for your follows. Paste artist names or profile links (one per line) — from your SoundCloud following page, RA favourites, Bandsintown tracked artists…", imp("paste"), `<textarea class="f" id="pasteT" placeholder="Bedouin&#10;https://soundcloud.com/keinemusik&#10;@desert.hearts" style="width:100%;min-height:80px"></textarea><div class="row" style="margin-top:6px"><select class="sel" id="pasteK">${["artist", "promoter", "brand", "venue", "label", "festival", "community", "person"].map(k => `<option value="${k}">${MW.KINDS[k].replace(/s$/, "")}</option>`).join("")}</select><select class="sel" id="pasteR">${["follow", "favorite", "friend", "collaborator", "network", "booking_target"].map(k => `<option value="${k}">${MW.RELATIONS[k]}</option>`).join("")}</select><button class="btn gold" data-sync="paste">Add</button></div>`, `<span class="tag">manual</span>`)}
      ${card("CSV upload", "Any spreadsheet with columns <code>kind, name, relation, weight, city, handle, url, notes</code>.", imp("csv"), `<input type="file" accept=".csv" data-file="csv"> <a class="btn sm" href="data:text/csv;charset=utf-8,kind,name,relation,weight,city,handle,url,notes%0Aartist,Bedouin,favorite,5,,,,%0Avenue,Club Space,booking_target,4,Miami,,,%0Afestival,Day Zero,favorite,5,Tulum,,,%0Aperson,Jane Doe,collaborator,4,Austin,@jane,," download="taste-dna-template.csv">Template</a>`, `<span class="tag">file</span>`)}
    </div>
    <div class="panel"><h3>What needs your authorization or keys</h3>
      <div class="env"><span><b>Spotify (live sync)</b> — developer.spotify.com/dashboard → Create app → Redirect URI <code>https://zenradar.vercel.app/</code> → tick “Web API” → Save. Then Settings → copy <b>Client ID</b> and <b>Client secret</b> into Vercel as <code>SPOTIFY_CLIENT_ID</code> / <code>SPOTIFY_CLIENT_SECRET</code>. In the app's <b>User Management</b>, add your Spotify email.</span>${env.SPOTIFY_CLIENT_ID ? `<span class="st ok">set</span>` : `<span class="st needs_credentials">not set</span>`}</div>
      <div class="env"><span><b>Encryption key for stored tokens</b> — <code>TD_SECRET</code> (or the <code>CRON_SECRET</code> you're adding). Without it, no third-party token is stored.</span>${env.TD_SECRET || env.CRON_SECRET ? `<span class="st ok">set</span>` : `<span class="st needs_credentials">not set</span>`}</div>
      <div class="env"><span><b>AI concierge (optional)</b> — set <code>ZR_AI</code> = <code>on</code>. Uses Vercel AI Gateway and costs money per question; off by default per your decision. The rule-based concierge works without it.</span>${env.ZR_AI ? `<span class="st ok">on</span>` : `<span class="st">off</span>`}</div>
      <div class="env"><span><b>Google & Gmail</b> — reuse ZENTE'S WORLD's existing link. Add more Gmail accounts in the Command Center → Integrations.</span><span class="st ok">ready</span></div>
      <div class="env"><span><b>Instagram, SoundCloud, RA, DICE, POSH, LinkedIn</b> — no API access for personal follows; the export-file and paste options above are the legitimate routes.</span><span class="st">by design</span></div></div>`;
  }
  function tripSuggestions() {
    const { esc, fmtDay } = Z();
    if (!st.trips.length) return `<div class="meta" style="margin-top:8px">No trips found in the next 8 months of your calendars.</div>`;
    return `<div style="margin-top:10px">${st.trips.map((t, i) => `<div class="env"><span><b>${esc(t.city)}</b> · ${esc(fmtDay(t.starts_on, { month: "short", day: "numeric" }))} → ${esc(fmtDay(t.ends_on, { month: "short", day: "numeric" }))}<br><span class="meta" style="font-size:12px">${esc(t.titles.slice(0, 2).join(" · "))}</span></span><span class="row">${t.saved ? `<span class="st ok">added</span>` : `<button class="btn sm gold" data-trip="${i}">Add trip</button>`}</span></div>`).join("")}</div>`;
  }
  function ticketList() {
    const { esc } = Z(); const T = st.tickets;
    if (T.error) return `<div class="changes">${esc(T.detail || T.error)}</div>`;
    if (!T.tickets.length) return `<div class="meta" style="margin-top:8px">No ticket confirmations found in recent Updates mail${T.errors && T.errors.length ? " (" + T.errors.map(e => e.account + ": " + e.error).join(", ") + ")" : ""}.</div>`;
    return `<div style="margin-top:10px;max-height:260px;overflow:auto">${T.tickets.map(t => `<div class="env"><span><b>${esc(t.title)}</b><br><span class="meta" style="font-size:12px">${esc(t.platform)} · ${esc(t.date)}</span></span></div>`).join("")}</div><button class="btn gold" data-tix="save" style="margin-top:8px">Add ${T.tickets.length} to past experiences</button>`;
  }
  function waList() {
    const { esc } = Z();
    if (!st.wa.length) return `<div class="meta" style="margin-top:8px">No event links found in that chat.</div>`;
    return `<div style="margin-top:10px;max-height:260px;overflow:auto">${st.wa.map((x, i) => `<label class="env"><span><input type="checkbox" data-wa="${i}" ${x.done ? "disabled" : "checked"}> ${esc(x.url.replace(/^https?:\/\//, "").slice(0, 60))}<br><span class="meta" style="font-size:12px">${esc(x.date)} · ${esc(x.who)} — ${esc(x.text)}</span></span>${x.status ? `<span class="st ${x.status === "added" ? "ok" : ""}">${esc(x.status)}</span>` : ""}</label>`).join("")}</div><button class="btn gold" data-wa-go style="margin-top:8px">Read selected links & add events</button>`;
  }

  /* ---------- Trips ---------- */
  function vTrips() {
    const { esc, S, fmtDay, todayIn } = Z(), T = todayIn("America/Chicago");
    const trips = (S.W.trips || []).slice().sort((a, b) => a.starts_on.localeCompare(b.starts_on));
    const row = t => `<div class="env"><span><b>${esc(t.city)}</b>${t.country ? `, ${esc(t.country)}` : ""} · ${esc(fmtDay(t.starts_on, { month: "short", day: "numeric" }))} → ${esc(fmtDay(t.ends_on, { month: "short", day: "numeric", year: "numeric" }))}${t.purpose ? ` · <span class="meta">${esc(t.purpose)}</span>` : ""}<br><span class="meta" style="font-size:12px">${esc(t.source)}${t.status === "suggested" ? " · suggested — confirm to use it" : ""}</span></span>
      <span class="row">${t.status === "suggested" ? `<button class="btn sm gold" data-tconf="${t.id}">Confirm</button>` : `<a class="btn sm" href="#/m/travel/cards">See events</a>`}<button class="btn sm" data-tdel="${t.id}">Remove</button></span></div>`;
    return `<div class="cols2"><div class="panel"><h3>Your trips</h3><p class="sub">Events in these cities during these dates get a travel boost and fill Travel Mode. The radar starts scanning each destination automatically.</p>
      ${trips.filter(t => t.ends_on >= T).map(row).join("") || `<div class="meta">No upcoming trips yet.</div>`}
      ${trips.some(t => t.ends_on < T) ? `<details style="margin-top:10px"><summary class="meta">Past trips</summary>${trips.filter(t => t.ends_on < T).map(row).join("")}</details>` : ""}</div>
    <div class="panel"><h3>Add a trip</h3><form id="tripForm"><label class="meta">Where</label><input class="f" id="tc" placeholder="Miami, Tulum, Berlin…" style="width:100%" autocomplete="off"><div id="tcres"></div>
      <div class="g2" style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:10px"><div><label class="meta">From</label><input class="f" type="date" id="ts" style="width:100%" required></div><div><label class="meta">To</label><input class="f" type="date" id="te" style="width:100%" required></div></div>
      <label class="meta" style="display:block;margin-top:10px">Purpose</label><select class="sel" id="tp" style="width:100%">${["", "Gig", "Festival", "Personal", "Business", "Scouting"].map(p => `<option>${p}</option>`).join("")}</select>
      <button class="btn gold" style="margin-top:12px">Add trip</button></form><p class="meta" style="font-size:12px;margin-top:10px">Or <a href="#/world/connections">detect trips from Google Calendar</a>.</p></div></div>`;
  }

  /* ---------- Profile & weights ---------- */
  function vProfile() {
    const { esc, S } = Z(), P = S.prefs;
    const sl = (grp, k, v) => `<div class="slider"><span>${esc(k)}</span><input type="range" min="0" max="5" step="1" value="${v}" data-pref="${grp}|${esc(k)}"><b>${v}</b></div>`;
    return `<div class="cols2"><div class="panel"><h3>What moves you</h3><p class="sub">How much each world matters (0 = never, 5 = always surface).</p>${Object.entries(P.weights).map(([k, v]) => sl("weights", k, v)).join("")}</div>
      <div><div class="panel"><h3>Your sound</h3><p class="sub">Spotify sync adjusts these automatically; your edits win.</p>${Object.entries(P.genres).map(([k, v]) => sl("genres", k, v)).join("")}</div>
      <div class="panel"><h3>Basics</h3><label class="meta">Home city</label><select class="sel" id="homeCity" style="width:100%;margin:4px 0 12px">${S.cities.map(c => `<option value="${esc(c.id)}" ${P.homeCity === c.id ? "selected" : ""}>${esc(c.name)}</option>`).join("")}</select>
        <label class="meta">Price ceiling</label><select class="sel" id="maxPrice" style="width:100%;margin:4px 0 12px">${[["", "No limit"], [30, "$30"], [60, "$60"], [100, "$100"], [200, "$200"]].map(([v, l]) => `<option value="${v}" ${String(P.maxPrice ?? "") === String(v) ? "selected" : ""}>${l}</option>`).join("")}</select>
        <label class="meta">Cities on your radar</label><div class="people" style="margin-top:6px">${S.cities.map(c => `<span class="person">${esc(c.name)}<button data-cfol="${esc(c.id)}" class="${c.followed ? "on" : ""}">${c.followed ? "On" : "Off"}</button></span>`).join("")}</div></div></div></div>
    <div class="panel"><h3>One layer for the whole ecosystem</h3><p class="sub">Any ZENTE'S WORLD app (ZEN ATLAS, ZEN SCOUT, COSMOTION, ZENVERSE, Find Yo Zen…) can read your Taste DNA with the same login — nothing is copied or exposed publicly.</p>
      <pre class="code">&lt;script src="https://zenradar.vercel.app/sdk/myworld.js"&gt;&lt;/script&gt;
const W = await MyWorld.load(supabase);   // your session; RLS keeps it private
const idx = MyWorld.index(W);
MyWorld.score(event, idx)                 // explainable relevance
MyWorld.match("Bedouin b2b Satori", idx)  // which of your people/artists appear</pre>
      <div class="row"><button class="btn" id="signOut">Sign out</button><a class="btn" href="https://zentes-world.vercel.app/hq/" target="_blank" rel="noopener">Command Center ↗</a></div></div>`;
  }

  /* ---------- wiring ---------- */
  async function loadMeta() {
    const { sb, S, api } = Z();
    if (!S.W.ready) { st.conns = []; st.imports = []; return; }
    const [c, i] = await Promise.all([sb.from("td_connections").select("provider,account,status,last_sync_at,last_error,stats"), sb.from("td_imports").select("*").order("created_at", { ascending: false }).limit(50)]);
    st.conns = c.data || []; st.imports = i.data || [];
    if (!S.env) api("/api/config").then(j => { S.env = j.env; rerender(); }).catch(() => { S.env = {}; });
    if (!st.gstatus) api("/api/connect/google", { action: "status" }).then(j => { st.gstatus = j; rerender(); }).catch(() => { st.gstatus = {}; });
  }
  const rerender = () => { const r = location.hash.startsWith("#/world") ? Z().render() : null; return r; };
  async function done(res, label) { const { toast, loadWorld } = Z(); await loadWorld(); st.imports = null; st.conns = null; toast(`${label}: ${res.added} new, ${res.updated} updated`); rerender(); }
  const need = () => { if (!Z().S.W.ready) { Z().toast("Set up the Taste DNA tables first (one Supabase approval)."); return false; } return true; };

  function wire(r) {
    const { $, $$, sb, S, toast, api, esc } = Z();
    if (st.conns === null && r.sub === "connections") { st.conns = []; loadMeta().then(rerender); }
    if (r.sub === "dna") {
      $$("[data-kind]").forEach(b => b.onclick = () => { st.kind = st.kind === b.dataset.kind ? "" : b.dataset.kind; st.limit = 150; rerender(); });
      let t; if ($("#dq")) $("#dq").oninput = e => { clearTimeout(t); t = setTimeout(() => { st.q = e.target.value; rerender(); setTimeout(() => { const q = $("#dq"); q.focus(); q.setSelectionRange(q.value.length, q.value.length); }, 0); }, 250); };
      if ($("#drel")) $("#drel").onchange = e => { st.rel = e.target.value; rerender(); };
      if ($("#dclr")) $("#dclr").onclick = () => { st.q = st.kind = st.rel = ""; rerender(); };
      if ($("#dmore")) $("#dmore").onclick = () => { st.limit += 300; rerender(); };
      if ($("#dadd")) $("#dadd").onsubmit = async ev => { ev.preventDefault(); if (!need()) return; const name = $("#an").value.trim(); if (!name) return;
        await Z().follow($("#ak").value, name, { relation: $("#ar").value, weight: Number($("#aw").value) }); };
      const upd = async (id, patch) => { if (!need()) return; const e = S.W.entities.find(x => x.id === id); Object.assign(e, patch, { edited: true }); Z().reindex(); const { error } = await sb.from("td_entities").update({ ...patch, edited: true, updated_at: new Date().toISOString() }).eq("id", id); if (error) toast(error.message); };
      $$("tr[data-id]").forEach(tr => { const id = tr.dataset.id;
        tr.querySelector("[data-erel]").onchange = e => upd(id, { relation: e.target.value });
        const w = tr.querySelector("[data-ew]"); w.oninput = () => w.nextElementSibling.textContent = w.value; w.onchange = () => upd(id, { weight: Number(w.value) });
        tr.querySelector("[data-emute]").onclick = async () => { await upd(id, { status: "muted" }); S.W.entities = S.W.entities.filter(x => x.id !== id); Z().reindex(); rerender(); toast("Muted — it no longer affects recommendations"); }; });
    }
    if (r.sub === "connections") {
      $$("[data-sync]").forEach(b => b.onclick = () => sync(b.dataset.sync));
      $$("[data-sp]").forEach(b => b.onclick = async () => { try { const j = await api("/api/connect/spotify", { action: b.dataset.sp }); if (j.configured === false) return toast(j.detail); if (j.url) location.href = j.url; else { st.conns = null; rerender(); } } catch (e) { toast(e.message); } });
      if ($("#scoutForm")) $("#scoutForm").onsubmit = async ev => { ev.preventDefault(); if (!need()) return; st.busy = "scout"; rerender();
        try { const res = await I.fromZenScout(sb, $("#scE").value.trim(), $("#scP").value, m => toast(m)); st.busy = ""; await done(res, "ZEN SCOUT"); } catch (e) { st.busy = ""; toast(e.message); rerender(); } };
      $$("[data-file]").forEach(inp => inp.onchange = () => fileImport(inp.dataset.file, [...inp.files]));
      $$("[data-trip]").forEach(b => b.onclick = () => addTrip(st.trips[+b.dataset.trip], "google-calendar"));
      if ($("[data-tix]")) $("[data-tix]").onclick = async () => { if (!need()) return; const rows = st.tickets.tickets.map(t => ({ kind: "experience", name: t.title, relation: "attended", weight: 3, tags: [t.platform], data: { date: t.date, platform: t.platform } })); const res = await window.MyWorld.upsert(sb, rows, "gmail-tickets"); st.tickets = null; await done(res, "Ticket history"); };
      if ($("[data-wa-go]")) $("[data-wa-go]").onclick = () => waIngest();
    }
    if (r.sub === "trips") {
      let sel = null, t;
      $("#tc").oninput = ev => { clearTimeout(t); sel = null; t = setTimeout(async () => { const q = ev.target.value.trim(); if (q.length < 2) return;
        const j = await (await fetch("https://geocoding-api.open-meteo.com/v1/search?count=5&language=en&format=json&name=" + encodeURIComponent(q))).json().catch(() => ({}));
        $("#tcres").innerHTML = (j.results || []).map((x, i) => `<div class="env" style="cursor:pointer" data-tci="${i}"><span>${esc(x.name)} <span class="meta">${esc([x.admin1, x.country].filter(Boolean).join(", "))}</span></span></div>`).join("");
        $$("[data-tci]").forEach(d => d.onclick = () => { sel = j.results[+d.dataset.tci]; $("#tc").value = sel.name + (sel.country ? ", " + sel.country : ""); $("#tcres").innerHTML = ""; }); }, 250); };
      $("#tripForm").onsubmit = async ev => { ev.preventDefault(); if (!need()) return; const s = $("#ts").value, e = $("#te").value; if (!s || !e || e < s) return toast("Check the dates");
        await addTrip({ city: sel ? sel.name : $("#tc").value.split(",")[0].trim(), country: sel ? sel.country : "", lat: sel && sel.latitude, lng: sel && sel.longitude, tz: sel && sel.timezone, starts_on: s, ends_on: e, purpose: $("#tp").value, ref: "manual:" + Date.now() }, "manual"); };
      $$("[data-tconf]").forEach(b => b.onclick = async () => { await sb.from("td_trips").update({ status: "planned" }).eq("id", b.dataset.tconf); await Z().loadWorld(); rerender(); });
      $$("[data-tdel]").forEach(b => b.onclick = async () => { if (!confirm("Remove this trip?")) return; await sb.from("td_trips").delete().eq("id", b.dataset.tdel); await Z().loadWorld(); rerender(); });
    }
    if (r.sub === "profile") {
      $$("[data-pref]").forEach(i => i.oninput = () => { const [g, k] = i.dataset.pref.split("|"); S.prefs[g][k] = +i.value; i.nextElementSibling.textContent = i.value; clearTimeout(i._t); i._t = setTimeout(Z().savePrefs, 400); });
      $("#homeCity").onchange = e => { S.prefs.homeCity = e.target.value; Z().savePrefs(); };
      $("#maxPrice").onchange = e => { S.prefs.maxPrice = e.target.value === "" ? null : Number(e.target.value); Z().savePrefs(); };
      $$("[data-cfol]").forEach(b => b.onclick = async () => { const c = Z().city(b.dataset.cfol); c.followed = !c.followed; await sb.from("zr_cities").update({ followed: c.followed }).eq("id", c.id); rerender(); });
      $("#signOut").onclick = async () => { await sb.auth.signOut(); location.reload(); };
    }
  }

  async function sync(kind) {
    const { sb, api, toast, S } = Z(); if (kind !== "trips" && kind !== "tickets" && !need()) return;
    st.busy = kind; rerender();
    try {
      if (kind === "zw") await done(await I.fromZentesWorld(sb, m => toast(m)), "ZENTE'S WORLD");
      if (kind === "spotify") await syncSpotify();
      if (kind === "trips") { const j = await api("/api/connect/google", { action: "trips" }); if (j.error) throw new Error(j.error === "not_connected" ? "Connect Google in ZENTE'S WORLD first" : j.detail || j.error);
        const known = new Set(S.W.trips.map(t => t.ref)); st.trips = I.detectTrips(j.events, (Z().city(S.prefs.homeCity) || {}).name || "Austin", S.cities.map(c => c.name)).map(t => ({ ...t, saved: known.has(t.ref) })); }
      if (kind === "tickets") { st.tickets = await api("/api/connect/google", { action: "tickets" }); }
      if (kind === "paste") { const rows = I.fromList(document.querySelector("#pasteT").value, { kind: document.querySelector("#pasteK").value, relation: document.querySelector("#pasteR").value, weight: 4 })
          .map(r => { const m = r.name.match(/(?:soundcloud\.com|ra\.co\/dj|bandsintown\.com\/a\/\d+-|instagram\.com)\/([^/?#\s]+)/i); return m ? { ...r, name: decodeURIComponent(m[1]).replace(/[-_]/g, " "), url: r.name } : r; });
        if (rows.length) await done(await window.MyWorld.upsert(sb, rows, "paste"), "Added"); }
    } catch (e) { toast(e.message); }
    st.busy = ""; rerender();
  }
  async function syncSpotify() {
    const { sb, api, S } = Z();
    const j = await api("/api/connect/spotify", { action: "sync" }); if (j.error) throw new Error(j.detail || j.error); if (!j.artists) throw new Error("Spotify isn't connected");
    const rows = j.artists.slice(0, 200).map((a, i) => ({ kind: "artist", name: a.name, relation: a.why.includes("followed") ? "follow" : "favorite", weight: i < 20 ? 5 : i < 70 ? 4 : 3, url: a.url || "", tags: ["spotify", ...a.genres.slice(0, 3)], data: { spotify: { why: a.why, score: a.score, genres: a.genres } } }));
    const res = await window.MyWorld.upsert(sb, rows, "spotify");
    // map Spotify genres onto your sound weights (only raises, never lowers what you set)
    const map = { "melodic house": "Melodic House", "organic house": "Organic House", "deep house": "Deep House", "afro house": "Afro House", "indie dance": "Indie Dance", "techno": "Techno", "melodic techno": "Melodic House", "progressive house": "Progressive", "disco": "Disco", "nu disco": "Indie Dance", "tech house": "Tech House", "house": "House", "downtempo": "Organic House" };
    const tot = j.genres.reduce((s, [, v]) => s + v, 0) || 1, G = {}; j.genres.forEach(([g, v]) => { const k = Object.keys(map).find(m => g.includes(m)); if (k) G[map[k]] = (G[map[k]] || 0) + v / tot; });
    Object.entries(G).forEach(([g, share]) => { const w = share > .15 ? 5 : share > .07 ? 4 : share > .03 ? 3 : 2; if ((S.prefs.genres[g] ?? 0) < w) S.prefs.genres[g] = w; });
    await Z().savePrefs(); await done(res, "Spotify");
  }
  async function fileImport(kind, files) {
    const { sb, toast } = Z(); if (!files.length || !need()) return;
    try {
      const read = f => f.text();
      if (kind === "spotify") { const parsed = await Promise.all(files.map(async f => ({ name: f.name, json: JSON.parse(await read(f)) }))); await done(await window.MyWorld.upsert(sb, I.fromSpotifyExport(parsed), "spotify-export"), "Spotify export"); }
      if (kind === "instagram") await done(await window.MyWorld.upsert(sb, I.fromInstagram(await read(files[0])), "instagram-export"), "Instagram");
      if (kind === "csv") await done(await window.MyWorld.upsert(sb, I.fromCSV(await read(files[0])), "csv"), "CSV");
      if (kind === "linkedin") { const rows = I.parseCSV((await read(files[0])).replace(/^[\s\S]*?(First Name)/, "$1")); const h = rows[0].map(x => x.trim().toLowerCase()), ix = k => h.indexOf(k);
        const people = rows.slice(1).map(r => ({ kind: "person", name: [r[ix("first name")], r[ix("last name")]].filter(Boolean).join(" ").trim(), relation: "network", weight: 2, tags: [r[ix("company")], r[ix("position")]].filter(Boolean).map(s => s.slice(0, 60)), url: r[ix("url")] || "" })).filter(p => p.name);
        await done(await window.MyWorld.upsert(sb, people, "linkedin-export"), "LinkedIn"); }
      if (kind === "whatsapp") { const f = files[0]; const text = /\.zip$/i.test(f.name) ? await I.unzipText(await f.arrayBuffer()) : await read(f); st.wa = I.fromWhatsApp(text); st.waFile = f.name; rerender();
        await sb.from("td_imports").insert({ source: "whatsapp", added: 0, summary: { file: f.name, links: st.wa.length } }).then(() => {}, () => {}); }
    } catch (e) { toast("Import failed: " + e.message); }
  }
  async function waIngest() {
    const { api, toast, S, loadWorld } = Z(); const picks = st.wa.map((x, i) => [x, i]).filter(([x, i]) => !x.done && document.querySelector(`[data-wa="${i}"]`).checked);
    let added = 0;
    for (const [x] of picks) {
      x.status = "reading…"; rerender();
      try { const j = await api("/api/extract", { url: x.url, tz: (Z().city(S.cityId) || {}).tz || "America/Chicago" });
        if (j.kind === "structured") { const r2 = await api("/api/ingest", { events: j.events.slice(0, 5), official: true, url: x.url, cityId: "" }); added += r2.added; x.status = r2.added ? "added" : "already known"; }
        else x.status = j.kind === "partial" ? "no event data on page" : "couldn't read"; }
      catch (e) { x.status = "error"; }
      x.done = true;
    }
    await loadWorld(); toast(`${added} event${added === 1 ? "" : "s"} added from WhatsApp`); rerender();
  }
  async function addTrip(t, source) {
    const { sb, S, toast, MW: M } = Z();
    let c = S.cities.find(x => M.norm(x.name) === M.norm(t.city) || (x.id === "nyc" && /new york/i.test(t.city)));
    if (!c && t.lat == null) { const j = await (await fetch("https://geocoding-api.open-meteo.com/v1/search?count=1&language=en&format=json&name=" + encodeURIComponent(t.city))).json().catch(() => ({})); const g = (j.results || [])[0]; if (g) Object.assign(t, { lat: g.latitude, lng: g.longitude, tz: g.timezone, country: t.country || g.country, region: g.admin1 }); }
    if (!c && t.lat != null) { // add the destination as a (non-followed) city with its own Ticketmaster scan
      const id = M.norm(t.city).replace(/ /g, "-");
      const row = { id, name: t.city, region: t.region || "", country: t.country || "", lat: t.lat, lng: t.lng, tz: t.tz || "UTC", followed: false, sort: 200 };
      const { error } = await sb.from("zr_cities").upsert(row, { onConflict: "id", ignoreDuplicates: true });
      if (!error) { c = row; if (!S.sources.some(s => s.city_id === id && s.kind === "ticketmaster")) await sb.from("zr_sources").insert({ city_id: id, name: "Ticketmaster · " + t.city, kind: "ticketmaster", official: true, enabled: true, status: "idle", config: { radius_miles: 30 } }); }
    }
    const { error } = await sb.from("td_trips").upsert({ city: t.city, city_id: c ? c.id : null, country: t.country || (c && c.country) || "", lat: t.lat ?? (c && c.lat), lng: t.lng ?? (c && c.lng), starts_on: t.starts_on, ends_on: t.ends_on, purpose: t.purpose || "", status: "planned", source, ref: t.ref || "" }, { onConflict: "owner_id,source,ref" });
    if (error) return toast(error.message);
    t.saved = true; toast(`Trip to ${t.city} added — scanning what's on there`);
    await Z().loadWorld(); rerender(); if (c) Z().refresh({ cityId: c.id, quiet: true });
  }

  window.ZRWorld = { view, wire, syncSpotify: () => sync("spotify") };
})();
