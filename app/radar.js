/* ZEN RADAR — Discover Your World. Front-end (vanilla JS, Supabase). */
(() => {
const SB_URL = "https://lglfsezwkfkpdamnvwoo.supabase.co", SB_KEY = "sb_publishable_RakT_oAPKgYw-MdxIi76Pw_6SANFeM-";
const sb = window.supabase.createClient(SB_URL, SB_KEY, { auth: { persistSession: true, autoRefreshToken: true } });
const Z = window.ZRScore;
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const esc = v => String(v ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const url = u => { u = String(u || "").trim(); return /^https?:\/\//i.test(u) ? u : ""; };
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const toast = m => { const t = $("#toast"); t.textContent = m; t.classList.add("show"); clearTimeout(t._t); t._t = setTimeout(() => t.classList.remove("show"), 2600); };
const ymd = d => d.toLocaleDateString("en-CA");
const todayIn = tz => { try { return new Date().toLocaleDateString("en-CA", { timeZone: tz }); } catch { return ymd(new Date()); } };
const addDays = (d, n) => { const x = new Date(d + "T12:00"); x.setDate(x.getDate() + n); return ymd(x); };
const dow = d => new Date(d + "T12:00").getDay();
const fmtDay = (d, o = { weekday: "long", month: "long", day: "numeric" }) => new Date(d + "T12:00").toLocaleDateString(undefined, o);
const fmtTime = t => { if (!t) return ""; const [h, m] = t.split(":").map(Number); return `${(h % 12) || 12}${m ? ":" + String(m).padStart(2, "0") : ""}${h < 12 ? "am" : "pm"}`; };
const ago = iso => { if (!iso) return "never"; const s = (Date.now() - new Date(iso)) / 1000; return s < 90 ? "just now" : s < 5400 ? Math.round(s / 60) + " min ago" : s < 129600 ? Math.round(s / 3600) + " h ago" : Math.round(s / 86400) + " days ago"; };
const price = e => e.price_min != null ? (e.price_min === 0 && !e.price_max ? "Free" : `${e.currency && e.currency !== "USD" ? e.currency + " " : "$"}${Math.round(e.price_min)}${e.price_max && e.price_max > e.price_min ? "–" + Math.round(e.price_max) : ""}`) : (e.price_text || "");
const CAT_COLOR = { "Underground Electronic": "#c9a961", "Festivals": "#e08f6a", "Concerts": "#d0a3c4", "Immersive Art": "#9a88c6", "Wellness & Conscious": "#7fa88a", "Creative Community": "#6fb7ae", "Art & Culture": "#b8a4e0", "Pop-ups & Secret": "#e4cf9c", "Networking & Conferences": "#7aa2d6", "Tech & AI": "#6fc3e0", "Nightlife & Openings": "#d68a9a", "Worth Traveling For": "#f0c27b" };
const colorOf = e => CAT_COLOR[(e.categories || [])[0]] || "#5f5e6a";

const S = { cities: [], sources: [], events: [], marks: {}, follows: [], prefs: JSON.parse(JSON.stringify(Z.DEFAULT_PREFS)), env: null, runs: [], cityId: localStorage.getItem("zrCity") || "austin",
  f: { q: "", cats: new Set(), genre: "", priceMax: "", cls: "", from: "", to: "", followsOnly: false, showPassed: false }, monthCur: "", weekCur: "", scored: null, projects: null, ready: false };

/* ---------- auth gate (same owner login as ZENTE'S WORLD) ---------- */
async function gate() {
  const g = document.createElement("div"); g.id = "gate";
  g.innerHTML = `<form id="gForm"><h1>ZEN RADAR</h1><p>Discover your world</p><input id="gEmail" type="email" autocomplete="username" placeholder="Email" required><input id="gPass" type="password" autocomplete="current-password" placeholder="Password" required><button>Sign in</button><div class="msg" id="gMsg"></div><p style="font-size:14px;margin:12px 0 0">Same sign-in as ZENTE'S WORLD.</p></form>`;
  document.body.append(g);
  g.querySelector("#gForm").onsubmit = async ev => { ev.preventDefault(); const m = g.querySelector("#gMsg"); m.textContent = "Signing in…";
    const r = await sb.auth.signInWithPassword({ email: g.querySelector("#gEmail").value.trim().toLowerCase(), password: g.querySelector("#gPass").value });
    if (r.error) return m.textContent = r.error.message;
    if (!(await ownerOk())) { await sb.auth.signOut(); return m.textContent = "This radar is private."; }
    g.remove(); boot(); };
}
async function ownerOk() { const { data, error } = await sb.rpc("is_owner"); return !error && data === true; }
async function token() { const { data } = await sb.auth.getSession(); return data.session && data.session.access_token; }
async function api(path, payload) {
  const r = await fetch(path, { method: payload ? "POST" : "GET", headers: { "Content-Type": "application/json", Authorization: "Bearer " + await token() }, body: payload ? JSON.stringify(payload) : undefined });
  const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.detail || j.error || "Request failed (" + r.status + ")"); return j;
}

/* ---------- data ---------- */
async function load() {
  const since = addDays(ymd(new Date()), -2);
  const q = await Promise.all([
    sb.from("zr_cities").select("*").order("sort"), sb.from("zr_sources").select("*").order("created_at"),
    sb.from("zr_events").select("*").gte("local_date", since).order("starts_at").limit(5000),
    sb.from("zr_marks").select("*"), sb.from("zr_follows").select("*").order("name"), sb.from("zr_settings").select("*").eq("id", "prefs").maybeSingle(),
    sb.from("zr_runs").select("*").order("started_at", { ascending: false }).limit(5)
  ]);
  const bad = q.find(r => r.error); if (bad) throw bad.error;
  [S.cities, S.sources, S.events] = [q[0].data, q[1].data, q[2].data];
  S.marks = Object.fromEntries(q[3].data.map(m => [m.event_id, m])); S.follows = q[4].data; S.runs = q[6].data || [];
  if (q[5].data && q[5].data.data) S.prefs = deepMerge(JSON.parse(JSON.stringify(Z.DEFAULT_PREFS)), q[5].data.data);
  if (!S.cities.some(c => c.id === S.cityId) && S.cityId !== "all") S.cityId = (S.cities.find(c => c.id === S.prefs.homeCity) || S.cities[0] || {}).id || "all";
  S.scored = null; S.ready = true;
}
const deepMerge = (a, b) => { Object.entries(b || {}).forEach(([k, v]) => a[k] = v && typeof v === "object" && !Array.isArray(v) ? deepMerge(a[k] || {}, v) : v); return a; };
async function setMark(id, patch) {
  const cur = S.marks[id] || { event_id: id, state: "", saved: false, hidden: false, classes: [], note: "", agenda_id: "" };
  const row = { ...cur, ...patch, updated_at: new Date().toISOString() }; S.marks[id] = row; S.scored = null; render();
  const { error } = await sb.from("zr_marks").upsert(row); if (error) toast("Couldn't save: " + error.message);
}
async function follow(kind, name) {
  const n = Z.norm(name); if (!n) return;
  const ex = S.follows.find(f => f.kind === kind && f.norm === n);
  if (ex) { S.follows = S.follows.filter(f => f !== ex); await sb.from("zr_follows").delete().eq("id", ex.id); toast("Unfollowed " + name); }
  else { const { data, error } = await sb.from("zr_follows").insert({ kind, name: name.trim(), norm: n }).select().single(); if (error) return toast(error.message); S.follows.push(data); toast(`Following ${name}` + (kind === "artist" ? " — tour dates arrive on next refresh" : "")); }
  S.scored = null; render();
}
const isFollowing = (kind, name) => S.follows.some(f => f.kind === kind && f.norm === Z.norm(name));
async function savePrefs() { S.scored = null; const { error } = await sb.from("zr_settings").upsert({ id: "prefs", data: S.prefs, updated_at: new Date().toISOString() }); if (error) toast(error.message); }

/* ---------- scoring cache ---------- */
function scored() {
  if (S.scored) return S.scored;
  const learned = Z.learn(S.events, S.marks), ctx = { prefs: S.prefs, follows: S.follows, learned };
  S.scored = new Map(S.events.map(e => [e.id, Z.score(e, ctx)])); return S.scored;
}
const sc = e => scored().get(e.id) || { score: 0, reasons: [], follows: [] };
const city = id => S.cities.find(c => c.id === id);
const curCity = () => city(S.cityId);
const tzNow = () => (curCity() || city(S.prefs.homeCity) || { tz: "America/Chicago" }).tz;

/* ---------- filtering ---------- */
function base({ allCities = false } = {}) {
  const today = todayIn(tzNow()), f = S.f;
  return S.events.filter(e => {
    if (!allCities && S.cityId !== "all" && e.city_id !== S.cityId) return false;
    if (e.local_date < today) return false;
    const m = S.marks[e.id] || {};
    if (!f.showPassed && (m.hidden || m.state === "not_interested")) return false;
    if (f.from && e.local_date < f.from) return false;
    if (f.to && e.local_date > f.to) return false;
    if (f.cats.size && !(e.categories || []).some(c => f.cats.has(c))) return false;
    if (f.genre && !(e.genres || []).includes(f.genre)) return false;
    if (f.priceMax !== "" && e.price_min != null && e.price_min > Number(f.priceMax)) return false;
    if (f.followsOnly && !sc(e).follows.length) return false;
    if (f.cls && !classesOf(e).includes(f.cls)) return false;
    if (f.q) { const hay = Z.norm([e.title, e.venue_name, (e.artists || []).join(" "), (e.organizers || []).join(" "), e.locality, (e.genres || []).join(" ")].join(" ")); if (!Z.norm(f.q).split(" ").every(w => hay.includes(w))) return false; }
    return true;
  });
}
const classesOf = e => { const m = S.marks[e.id]; return m && m.classes && m.classes.length ? m.classes : Z.suggestClasses(e, { prefs: S.prefs }); };
const byScore = a => a.slice().sort((x, y) => sc(y).score - sc(x).score || x.starts_at.localeCompare(y.starts_at));
const byDate = a => a.slice().sort((x, y) => (x.starts_at || "").localeCompare(y.starts_at || ""));

/* ---------- routing ---------- */
const TABS = [["foryou", "For You"], ["upcoming", "Upcoming"], ["weekend", "This Weekend"], ["new", "New"], ["trending", "Trending"], ["month", "Month"], ["week", "Week"], ["map", "Map"], ["saved", "Saved"], ["signals", "Signals"], ["travel", "Worth Traveling"], ["following", "Following"], ["sources", "Sources"]];
const route = () => { const h = location.hash.replace(/^#\/?/, "").split("/"); return { v: [...TABS.map(t => t[0]), "settings"].includes(h[0]) ? h[0] : "foryou", p: h[1] || "" }; };
addEventListener("hashchange", () => { render(); scrollTo({ top: Math.min(scrollY, $("#tabs").offsetTop - 70), behavior: "smooth" }); });

/* ---------- top: cities, hero, tabs, filters ---------- */
let globe = null;
function drawCities() {
  const list = S.cities.filter(c => c.followed);
  $("#cityBar").innerHTML = list.map(c => `<button class="city ${S.cityId === c.id ? "on" : ""}" data-city="${esc(c.id)}" role="tab" aria-selected="${S.cityId === c.id}">${esc(c.name)}</button>`).join("")
    + `<button class="city ${S.cityId === "all" ? "on" : ""}" data-city="all">Everywhere</button><button class="city add" id="addCity" title="Add any city">＋ City</button>`;
  $$("[data-city]").forEach(b => b.onclick = () => setCity(b.dataset.city));
  $("#addCity").onclick = cityModal;
}
function setCity(id) {
  S.cityId = id; localStorage.setItem("zrCity", id); S.f.from = S.f.to = ""; const h = $("#heroCity"); h.classList.remove("swap"); void h.offsetWidth; h.classList.add("swap");
  if (globe && city(id)) globe.focus(city(id)); render(); maybeAutoRefresh();
}
function drawHero() {
  const c = curCity(), today = todayIn(tzNow()), wkEnd = addDays(today, 7);
  const scope = S.events.filter(e => (S.cityId === "all" || e.city_id === S.cityId) && e.local_date >= today);
  const wk = scope.filter(e => e.local_date <= wkEnd).length, nw = scope.filter(e => e.is_new).length, top = scope.filter(e => sc(e).score >= 65).length;
  const saved = Object.values(S.marks).filter(m => m.saved || ["interested", "attending"].includes(m.state)).length;
  $("#heroEyebrow").textContent = c ? [c.region, c.country].filter(Boolean).join(" · ") + (c.tz ? " · " + new Date().toLocaleTimeString([], { timeZone: c.tz, hour: "numeric", minute: "2-digit" }) + " local" : "") : "All cities you follow — and wherever your artists go";
  $("#heroCity").textContent = c ? c.name : "Everywhere";
  $("#heroStats").innerHTML = `<a href="#/upcoming"><b>${wk}</b>this week</a><a href="#/foryou"><b>${top}</b>strong matches</a><a href="#/new"><b>${nw}</b>newly announced</a><a href="#/saved"><b>${saved}</b>on your list</a>`;
  if (globe) globe.setMarkers(S.cities.filter(c => c.followed).map(c => ({ id: c.id, name: c.name, lat: c.lat, lng: c.lng })));
}
const ASK = ["What should I do this weekend?", "Which artists I follow are playing?", "What events should I attend for networking?", "What new venues are opening?", "Which festivals should I consider performing at?", "Where should I travel next?", "What opportunities am I missing?"];
function drawAsk() { $("#askChips").innerHTML = ASK.map(q => `<button class="chip" data-ask="${esc(q)}">${esc(q)}</button>`).join(""); $$("[data-ask]").forEach(b => b.onclick = () => ask(b.dataset.ask)); }
function ask(text) {
  const t = text.toLowerCase(); resetFilters(); $("#askIn").value = text;
  const named = S.cities.find(c => t.includes(c.name.toLowerCase()) || (c.id === "nyc" && /\bnyc\b|new york/.test(t)));
  if (named && named.id !== S.cityId) setCity(named.id);
  let v = "foryou";
  if (/weekend/.test(t)) v = "weekend";
  else if (/follow/.test(t)) S.f.followsOnly = true;
  else if (/network/.test(t)) S.f.cls = "Networking Opportunity";
  else if (/venue|opening/.test(t)) S.f.cats.add("Nightlife & Openings");
  else if (/festival/.test(t)) { S.f.cats.add("Festivals"); v = /perform|play|book/.test(t) ? "travel" : "foryou"; if (v === "travel") S.f.cls = ""; }
  else if (/travel|where in the world/.test(t)) v = "travel";
  else if (/missing|opportunit/.test(t)) v = "signals";
  else if (/trip|during/.test(t)) { v = "upcoming"; toast("Set your trip dates in the filters"); }
  else if (/tonight|today/.test(t)) { v = "upcoming"; S.f.from = S.f.to = todayIn(tzNow()); }
  else if (/booking|dj|gig/.test(t)) S.f.cls = "Potential DJ Booking";
  else { S.f.q = text.replace(/[?]/g, "").replace(/^(what|show|find)( me)?( is| are)?/i, "").trim(); v = "upcoming"; }
  location.hash = "#/" + v; render();
}
function resetFilters() { S.f = { q: "", cats: new Set(), genre: "", priceMax: "", cls: "", from: "", to: "", followsOnly: false, showPassed: false }; }
function drawTabs(r) {
  const n = { saved: Object.values(S.marks).filter(m => m.saved || ["interested", "attending"].includes(m.state)).length, signals: signals().length, new: base().filter(e => e.is_new).length };
  $("#tabs").innerHTML = TABS.map(([k, l]) => `<a href="#/${k}" class="${r.v === k ? "on" : ""}">${l}${n[k] ? `<span class="n">${n[k]}</span>` : ""}</a>`).join("");
}
function drawFilters(r) {
  if (["sources", "following", "settings", "signals"].includes(r.v)) return $("#filters").innerHTML = "";
  const f = S.f, genres = Object.keys(S.prefs.genres);
  $("#filters").innerHTML = `<input class="f" id="fq" placeholder="Artist, venue, promoter, keyword…" value="${esc(f.q)}">
    <div class="chips">${Object.keys(CAT_COLOR).map(c => `<button class="chip ${f.cats.has(c) ? "on" : ""}" data-cat="${esc(c)}">${esc(c)}</button>`).join("")}</div>
    <select class="sel" id="fg"><option value="">Any sound</option>${genres.map(g => `<option ${f.genre === g ? "selected" : ""}>${esc(g)}</option>`).join("")}</select>
    <select class="sel" id="fc"><option value="">Any purpose</option>${Z.CLASSES.map(c => `<option ${f.cls === c ? "selected" : ""}>${esc(c)}</option>`).join("")}</select>
    <select class="sel" id="fp"><option value="">Any price</option>${[0, 20, 40, 75, 150].map(p => `<option value="${p}" ${String(f.priceMax) === String(p) ? "selected" : ""}>${p ? "Under $" + p : "Free"}</option>`).join("")}</select>
    <input class="f" style="width:150px" type="date" id="ffrom" value="${esc(f.from)}" title="From"><input class="f" style="width:150px" type="date" id="fto" value="${esc(f.to)}" title="To">
    <label class="toggle"><input type="checkbox" id="ffol" ${f.followsOnly ? "checked" : ""}> Following only</label>
    <label class="toggle"><input type="checkbox" id="fpass" ${f.showPassed ? "checked" : ""}> Show passed</label>
    <span class="sp"></span>${active() ? `<button class="btn sm" id="fclear">Clear</button>` : ""}`;
  const go = () => { S.scored = S.scored; renderMain(); drawTabs(route()); };
  let t; $("#fq").oninput = e => { clearTimeout(t); t = setTimeout(() => { f.q = e.target.value; go(); }, 180); };
  $$("[data-cat]").forEach(b => b.onclick = () => { const c = b.dataset.cat; f.cats.has(c) ? f.cats.delete(c) : f.cats.add(c); b.classList.toggle("on"); go(); });
  $("#fg").onchange = e => { f.genre = e.target.value; go(); }; $("#fc").onchange = e => { f.cls = e.target.value; go(); }; $("#fp").onchange = e => { f.priceMax = e.target.value; go(); };
  $("#ffrom").onchange = e => { f.from = e.target.value; go(); }; $("#fto").onchange = e => { f.to = e.target.value; go(); };
  $("#ffol").onchange = e => { f.followsOnly = e.target.checked; go(); }; $("#fpass").onchange = e => { f.showPassed = e.target.checked; go(); };
  if ($("#fclear")) $("#fclear").onclick = () => { resetFilters(); render(); };
}
const active = () => { const f = S.f; return f.q || f.cats.size || f.genre || f.priceMax !== "" || f.cls || f.from || f.to || f.followsOnly || f.showPassed; };

/* ---------- event card ---------- */
function card(e) {
  const r = sc(e), m = S.marks[e.id] || {}, d = new Date(e.local_date + "T12:00");
  const flags = [e.is_new ? `<span class="flag new">New</span>` : "", e.status === "cancelled" ? `<span class="flag bad">Cancelled</span>` : e.status === "postponed" ? `<span class="flag bad">Postponed</span>` : e.status === "unlisted" ? `<span class="flag warn">No longer listed</span>` : (e.changes || []).length ? `<span class="flag warn">Updated</span>` : "",
    e.verification === "verified" ? "" : `<span class="flag warn">Needs confirmation</span>`, !e.city_id || (S.cityId === "all" && e.city_id) ? `<span class="flag">${esc(e.locality || (city(e.city_id) || {}).name || "")}</span>` : ""].join("");
  const img = url(e.image_url);
  return `<article class="card ${m.state === "not_interested" || m.hidden ? "dim" : ""}" data-open="${esc(e.id)}" style="--c:${colorOf(e)}">
    <div class="art">${img ? `<img src="${esc(img)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.remove()">` : ""}<div class="ph">${esc((e.title || "?").replace(/^the\s+/i, "").slice(0, 2).toUpperCase())}</div>
      <div class="datebadge"><small>${d.toLocaleDateString(undefined, { weekday: "short" })}</small><b>${d.getDate()}</b><small>${d.toLocaleDateString(undefined, { month: "short" })}</small></div>
      <div class="ring" style="--p:${r.score}" title="Relevance ${r.score}/100"><span>${r.score}</span></div><div class="flags">${flags}</div></div>
    <div class="body"><h3 class="title">${esc(e.title)}</h3>
      <div class="meta">${[e.local_time && !e.all_day ? fmtTime(e.local_time) : "", esc(e.venue_name), esc(price(e))].filter(Boolean).join('<span class="dot">•</span>')}</div>
      ${(e.artists || []).length ? `<div class="meta" style="color:#cfcdc6">${esc(e.artists.slice(0, 4).join(", "))}${e.artists.length > 4 ? " +" + (e.artists.length - 4) : ""}</div>` : ""}
      <div class="why">${esc(Z.why(r))}</div>
      <div class="acts"><button class="act ${m.saved ? "on" : ""}" data-save="${esc(e.id)}" title="Save to watchlist">${m.saved ? "♥ Saved" : "♡ Save"}</button><button class="act ${m.state === "interested" ? "on" : ""}" data-st="interested:${esc(e.id)}">Interested</button><button class="act ${m.state === "attending" ? "on" : ""}" data-st="attending:${esc(e.id)}">Going</button><button class="act no ${m.state === "not_interested" ? "on" : ""}" data-st="not_interested:${esc(e.id)}" title="Not for me">✕</button></div></div></article>`;
}
function wire() {
  $$("[data-open]").forEach(el => el.onclick = ev => { if (ev.target.closest("button")) return; openEvent(el.dataset.open); });
  $$("[data-save]").forEach(b => b.onclick = () => { const m = S.marks[b.dataset.save] || {}; setMark(b.dataset.save, { saved: !m.saved }); });
  $$("[data-st]").forEach(b => b.onclick = () => { const [st, id] = b.dataset.st.split(/:(.+)/); const m = S.marks[id] || {}; setMark(id, { state: m.state === st ? "" : st }); });
  $$("[data-ev]").forEach(b => b.onclick = () => openEvent(b.dataset.ev));
}
const grid = list => `<div class="grid">${list.map(card).join("")}</div>`;
function byDay(list, empty) {
  if (!list.length) return empty;
  const g = {}; list.forEach(e => (g[e.local_date] ||= []).push(e)); const T = todayIn(tzNow());
  return Object.keys(g).sort().map(d => `<div class="day"><h3>${d === T ? "Today" : d === addDays(T, 1) ? "Tomorrow" : esc(fmtDay(d, { weekday: "long" }))}</h3><span>${esc(fmtDay(d, { month: "long", day: "numeric" }))} · ${g[d].length}</span></div>${grid(byScore(g[d]))}`).join("");
}
function emptyState(title, sub) {
  const runnable = S.sources.filter(s => s.enabled && (!s.city_id || S.cityId === "all" || s.city_id === S.cityId));
  const ok = runnable.filter(s => s.status === "ok").length;
  return `<div class="empty"><h3>${esc(title)}</h3><div>${sub || (S.events.length ? "Nothing matches right now — loosen a filter or scan another city." : ok ? "Your sources ran but returned nothing for this view yet." : "No live sources here yet. Connect one and the radar fills itself — every event comes from a real listing.")}</div>
    <div class="row" style="justify-content:center;margin-top:12px"><a class="btn gold" href="#/sources">Manage sources</a><button class="btn" data-add-ev>Add an event</button>${active() ? `<button class="btn" data-clear>Clear filters</button>` : ""}</div></div>`;
}

/* ---------- views ---------- */
function vForYou() {
  const T = todayIn(tzNow()), list = byScore(base().filter(e => e.local_date <= addDays(T, 75) && e.status !== "cancelled")).slice(0, 48);
  return list.length ? `<div class="row spread" style="margin-bottom:12px"><span class="meta">Ranked by how well each matches your sound, your worlds, who you follow and what you've saved. Tap ✕ to teach it.</span></div>` + grid(list) : emptyState("Your radar is quiet");
}
const vUpcoming = () => byDay(byDate(base()).slice(0, 300), emptyState("Nothing upcoming"));
function weekendRange() { const T = todayIn(tzNow()), d = dow(T); const fri = d === 0 ? addDays(T, -2) : d === 6 ? addDays(T, -1) : addDays(T, 5 - d); return [d >= 5 || d === 0 ? T : fri, addDays(fri, 2)]; }
function vWeekend() { const [a, b] = weekendRange(); const list = base().filter(e => e.local_date >= a && e.local_date <= b); return `<div class="meta" style="margin-bottom:6px">${esc(fmtDay(a, { weekday: "long", month: "short", day: "numeric" }))} → ${esc(fmtDay(b, { weekday: "long", month: "short", day: "numeric" }))}. Best matches first each day.</div>` + byDay(list, emptyState("A quiet weekend on the radar")); }
function vNew() { const list = base().filter(e => e.is_new).sort((a, b) => b.first_seen_at.localeCompare(a.first_seen_at)); return list.length ? `<div class="meta" style="margin-bottom:12px">Announced since your sources were first scanned (last 7 days).</div>` + grid(list) : emptyState("No new announcements this week", "New events show up here when a source lists something it didn't have before."); }
function trendScore(e) { const r = sc(e); return (e.sources || []).length * 12 + r.follows.length * 15 + (e.is_new ? 10 : 0) + (S.marks[e.id] ? 4 : 0) + r.score * .3; }
function vTrending() { const list = base().filter(e => e.status === "scheduled").sort((a, b) => trendScore(b) - trendScore(a)).slice(0, 36); return list.length ? `<div class="meta" style="margin-bottom:12px">Momentum signals: listed by several sources, freshly announced, or involving people you follow.</div>` + grid(list) : emptyState("No trends yet"); }
function vMonth() {
  const T = todayIn(tzNow()); S.monthCur ||= T.slice(0, 7);
  const [y, mo] = S.monthCur.split("-").map(Number), first = new Date(y, mo - 1, 1), start = addDays(ymd(first), -((first.getDay() + 6) % 7));
  const list = base(), by = {}; list.forEach(e => (by[e.local_date] ||= []).push(e));
  let cells = ""; for (let i = 0; i < 42; i++) { const d = addDays(start, i), evs = byScore(by[d] || []), out = Number(d.slice(5, 7)) !== mo;
    if (i === 35 && out) break;
    cells += `<div class="cell ${out ? "out" : ""} ${d === T ? "today" : ""}"><div class="d">${Number(d.slice(8))}</div>${evs.slice(0, 4).map(e => `<div class="ev" style="--c:${colorOf(e)}" data-ev="${esc(e.id)}" title="${esc(e.title)}">${e.local_time ? `<b>${fmtTime(e.local_time)}</b> ` : ""}${esc(e.title)}</div>`).join("")}${evs.length > 4 ? `<div class="more" data-day="${d}">+${evs.length - 4} more</div>` : ""}</div>`; }
  return `<div class="cal-head"><button class="icon" data-mnav="-1" aria-label="Previous month">‹</button><h2>${first.toLocaleDateString(undefined, { month: "long", year: "numeric" })}</h2><button class="btn sm" data-mnav="0">Today</button><button class="icon" data-mnav="1" aria-label="Next month">›</button></div>
    <div class="month">${["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map(d => `<div class="dow">${d}</div>`).join("")}${cells}</div>${legend()}`;
}
const legend = () => `<div class="row" style="margin-top:12px;gap:14px">${Object.entries(CAT_COLOR).map(([k, c]) => `<span class="meta" style="font-size:12px"><span style="display:inline-block;width:8px;height:8px;border-radius:2px;background:${c};margin-right:5px"></span>${esc(k)}</span>`).join("")}</div>`;
function vWeek() {
  const T = todayIn(tzNow()); S.weekCur ||= addDays(T, -((dow(T) + 6) % 7));
  const list = base(), by = {}; list.forEach(e => (by[e.local_date] ||= []).push(e));
  const cols = [...Array(7)].map((_, i) => { const d = addDays(S.weekCur, i); return `<div class="col ${d === T ? "today" : ""}"><h4>${fmtDay(d, { weekday: "short" })}<b>${Number(d.slice(8))}</b></h4>${byDate(by[d] || []).map(e => `<div class="wev" style="--c:${colorOf(e)}" data-ev="${esc(e.id)}">${esc(e.title)}<small>${[fmtTime(e.local_time), e.venue_name].filter(Boolean).map(esc).join(" · ")}</small><small style="color:var(--gold2)">${sc(e).score}% match</small></div>`).join("") || `<div class="meta" style="font-size:12px">—</div>`}</div>`; }).join("");
  return `<div class="cal-head"><button class="icon" data-wnav="-7" aria-label="Previous week">‹</button><h2>Week of ${fmtDay(S.weekCur, { month: "long", day: "numeric" })}</h2><button class="btn sm" data-wnav="0">This week</button><button class="icon" data-wnav="7" aria-label="Next week">›</button></div><div class="week">${cols}</div>`;
}
let map = null;
function vMap() { return `<div id="map"></div><div class="meta" style="margin-top:8px" id="mapNote"></div>`; }
function drawMap() {
  if (!window.L) return setTimeout(drawMap, 150);
  const c = curCity(), list = base().filter(e => e.lat != null && e.lng != null);
  if (map) { map.remove(); map = null; }
  map = L.map("map", { zoomControl: true, attributionControl: true }).setView(c ? [c.lat, c.lng] : [33, -90], c ? 11 : 3);
  L.tileLayer("https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png", { attribution: '&copy; OpenStreetMap &copy; CARTO', subdomains: "abcd", maxZoom: 19 }).addTo(map);
  const groups = {}; list.forEach(e => { const k = e.lat.toFixed(4) + "," + e.lng.toFixed(4); (groups[k] ||= []).push(e); });
  const icon = L.divIcon({ className: "", html: '<div class="pin"></div>', iconSize: [14, 14] }), pts = [];
  Object.values(groups).forEach(g => { const e0 = g[0]; pts.push([e0.lat, e0.lng]);
    L.marker([e0.lat, e0.lng], { icon }).addTo(map).bindPopup(`<b>${esc(e0.venue_name || "Venue")}</b><br>${byDate(g).slice(0, 8).map(e => `<a href="#" data-ev="${esc(e.id)}">${esc(fmtDay(e.local_date, { month: "short", day: "numeric" }))} · ${esc(e.title)}</a>`).join("<br>")}`); });
  map.on("popupopen", () => $$(".leaflet-popup [data-ev]").forEach(a => a.onclick = ev => { ev.preventDefault(); openEvent(a.dataset.ev); }));
  if (pts.length > 1 && S.cityId === "all") map.fitBounds(pts, { padding: [30, 30] });
  $("#mapNote").textContent = `${list.length} of ${base().length} events have map coordinates from their source.`;
}
function vSaved() {
  const all = S.events.filter(e => { const m = S.marks[e.id]; return m && (m.saved || ["interested", "attending"].includes(m.state)); }), T = todayIn(tzNow());
  const sec = (t, l) => l.length ? `<div class="day"><h3>${t}</h3><span>${l.length}</span></div>${grid(byDate(l))}` : "";
  const up = all.filter(e => e.local_date >= T);
  return up.length ? sec("Going", up.filter(e => S.marks[e.id].state === "attending")) + sec("Interested", up.filter(e => S.marks[e.id].state === "interested")) + sec("Watchlist", up.filter(e => !["attending", "interested"].includes(S.marks[e.id].state)))
    : emptyState("Nothing saved yet", "Save events with ♡ — they stay here, separate from your real calendar, until you choose to add them.");
}
function signals() {
  const T = todayIn(tzNow()), out = [], soon = addDays(T, 14);
  S.events.filter(e => e.local_date >= T).forEach(e => {
    const r = sc(e), m = S.marks[e.id];
    if (m && (m.saved || m.state) && m.state !== "not_interested" && (e.changes || []).length) { const c = e.changes[e.changes.length - 1]; if (Date.now() - new Date(c.at) < 14 * 864e5) out.push({ e, k: "change", t: c.field === "status" ? `Status is now ${c.to}` : `${c.field.replace("_", " ")} changed` }); }
    if (e.is_new && r.follows.length) out.push({ e, k: "follow", t: `New: ${r.follows.map(f => f.name).join(", ")}` });
    if (e.on_sale_at && e.on_sale_at.slice(0, 10) >= T && e.on_sale_at.slice(0, 10) <= soon && (r.score >= 55 || m)) out.push({ e, k: "sale", t: "Tickets on sale " + new Date(e.on_sale_at).toLocaleString(undefined, { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) });
    if (e.is_new && !r.follows.length && r.score >= 70) out.push({ e, k: "match", t: "Strong new match" });
    if (!m && r.score >= 75 && classesOf(e).some(c => ["Potential DJ Booking", "Networking Opportunity", "Potential Collaboration"].includes(c)) && e.local_date <= addDays(T, 45)) out.push({ e, k: "opp", t: classesOf(e).filter(c => ["Potential DJ Booking", "Networking Opportunity", "Potential Collaboration"].includes(c)).join(" · ") });
  });
  return out;
}
function vSignals() {
  const L = signals(), groups = [["change", "Changes to events on your list"], ["follow", "From artists, venues & promoters you follow"], ["sale", "Ticket releases"], ["opp", "Opportunities you might be missing"], ["match", "Strong new matches"]];
  if (!L.length) return emptyState("No signals right now", "Signals light up when something on your list changes, someone you follow announces a date, tickets drop, or a strong opportunity appears.");
  return groups.map(([k, t]) => { const l = L.filter(x => x.k === k); return l.length ? `<div class="panel"><h3>${t}</h3>${l.map(x => `<div class="env" style="cursor:pointer" data-ev="${esc(x.e.id)}"><span><b>${esc(x.e.title)}</b><br><span class="meta">${esc(fmtDay(x.e.local_date, { weekday: "short", month: "short", day: "numeric" }))} · ${esc(x.e.venue_name)} · ${esc((city(x.e.city_id) || {}).name || x.e.locality || "")}</span></span><span class="st ${k === "change" ? "needs_url" : "ok"}">${esc(x.t)}</span></div>`).join("")}</div>` : ""; }).join("");
}
function vTravel() {
  const home = S.prefs.homeCity, T = todayIn(tzNow());
  const list = S.events.filter(e => e.local_date >= T && e.city_id !== home && e.status !== "cancelled" && !(S.marks[e.id] || {}).hidden && (S.marks[e.id] || {}).state !== "not_interested")
    .map(e => ({ e, s: sc(e).score + ((e.categories || []).includes("Festivals") || (e.categories || []).includes("Worth Traveling For") ? 12 : 0) + sc(e).follows.length * 8 })).filter(x => x.s >= 55)
    .filter(x => { const f = S.f; return (!f.cats.size || (x.e.categories || []).some(c => f.cats.has(c))) && (!f.q || Z.norm(x.e.title + " " + (x.e.artists || []).join(" ")).includes(Z.norm(f.q))); });
  if (!list.length) return emptyState("Nothing worth the flight — yet", "Follow artists (their worldwide dates come from Bandsintown), add cities, and festivals or special editions elsewhere will surface here.");
  const by = {}; list.forEach(x => { const k = (city(x.e.city_id) || {}).name || x.e.locality || "Elsewhere"; (by[k] ||= []).push(x); });
  return `<div class="meta" style="margin-bottom:6px">Ranked destinations by the experiences waiting there.</div>` + Object.entries(by).sort((a, b) => b[1].reduce((s, x) => s + x.s, 0) - a[1].reduce((s, x) => s + x.s, 0))
    .map(([k, l]) => `<div class="day"><h3>${esc(k)}</h3><span>${l.length} worth considering</span></div>${grid(l.sort((a, b) => b.s - a.s).slice(0, 6).map(x => x.e))}`).join("");
}
function vFollowing() {
  const kinds = [["artist", "Artists"], ["venue", "Venues"], ["promoter", "Promoters"], ["brand", "Event brands"]];
  const co = coBilled();
  return `<div class="cols2">${kinds.map(([k, l]) => { const fs = S.follows.filter(f => f.kind === k);
    return `<div class="panel"><h3>${l}</h3><p class="sub">${k === "artist" ? "Worldwide tour dates via Bandsintown + boosted everywhere they appear." : k === "venue" ? "Every show at these rooms gets boosted." : "Events they organize get boosted and signaled."}</p>
    <form class="row" data-fadd="${k}"><input class="f" style="flex:1" placeholder="Add ${l.toLowerCase().slice(0, -1)}…"><button class="btn gold">Follow</button></form>
    <div class="people" style="margin-top:12px">${fs.map(f => { const n = S.events.filter(e => Z.followHits(e, [f]).length && e.local_date >= todayIn(tzNow())).length; return `<span class="person">${esc(f.name)} <span class="meta" style="font-size:11px">${n} upcoming</span><button data-unf="${esc(f.kind)}|${esc(f.name)}" class="on">✓</button></span>`; }).join("") || `<span class="meta">None yet.</span>`}</div></div>`; }).join("")}</div>
    ${co.length ? `<div class="panel"><h3>Discover similar artists</h3><p class="sub">Artists sharing lineups with people you follow.</p><div class="people">${co.map(([n, c]) => `<span class="person">${esc(n)} <span class="meta" style="font-size:11px">${c}× billed together</span><button data-fol="artist|${esc(n)}">Follow</button></span>`).join("")}</div></div>` : ""}`;
}
function coBilled() {
  const fol = new Set(S.follows.filter(f => f.kind === "artist").map(f => f.norm)), cnt = {};
  S.events.forEach(e => { const a = e.artists || []; if (!a.some(x => fol.has(Z.norm(x)))) return; a.forEach(x => { if (!fol.has(Z.norm(x))) cnt[x] = (cnt[x] || 0) + 1; }); });
  return Object.entries(cnt).sort((a, b) => b[1] - a[1]).slice(0, 24);
}
const KIND_LABEL = { ticketmaster: "Ticketmaster API", bandsintown: "Bandsintown API", ics: "Calendar feed (.ics)", jsonld: "Official page (schema.org)", eventbrite: "Eventbrite organizer", partner: "Platform", manual: "Manual" };
function vSources() {
  const scope = S.cityId === "all" ? S.sources : S.sources.filter(s => !s.city_id || s.city_id === S.cityId);
  const live = scope.filter(s => s.kind !== "partner"), partners = S.sources.filter(s => s.kind === "partner");
  const row = s => `<tr><td><b>${esc(s.name)}</b><div class="meta" style="font-size:12px">${esc(KIND_LABEL[s.kind] || s.kind)}${s.city_id ? " · " + esc((city(s.city_id) || {}).name || "") : " · global"}${s.official ? " · official" : ""}</div>${s.url ? `<div class="meta" style="font-size:11.5px;word-break:break-all">${esc(s.url)}</div>` : ""}${s.last_error ? `<div class="changes">${esc(s.last_error)}</div>` : s.notes && s.status !== "ok" ? `<div class="meta" style="font-size:12px">${esc(s.notes)}</div>` : ""}</td>
    <td><span class="st ${esc(s.status)}">${esc(s.status.replace("_", " "))}</span></td><td class="hide-sm meta">${s.last_ok_at ? `${s.last_count} events · ${ago(s.last_ok_at)}` : "—"}</td>
    <td style="text-align:right;white-space:nowrap"><label class="toggle" title="Enabled"><input type="checkbox" data-sen="${s.id}" ${s.enabled ? "checked" : ""}></label> <button class="btn sm" data-srun="${s.id}" ${s.enabled ? "" : "disabled"}>Run</button> <button class="btn sm" data-sedit="${s.id}">Edit</button></td></tr>`;
  const run = S.runs[0];
  return `<div class="panel"><div class="row spread"><div><h3>Source directory${S.cityId !== "all" && curCity() ? " · " + esc(curCity().name) : ""}</h3><p class="sub">Every event comes from one of these. Official sources are marked verified; everything else says "needs confirmation".</p></div><div class="row"><button class="btn" id="runAll">↻ Refresh now</button><button class="btn gold" id="addSrc">+ Add source</button></div></div>
    <table class="tbl"><thead><tr><th>Source</th><th>Status</th><th class="hide-sm">Last good run</th><th></th></tr></thead><tbody>${live.map(row).join("") || `<tr><td colspan="4" class="meta">No sources for this city yet.</td></tr>`}</tbody></table>
    ${run ? `<p class="meta" style="margin:12px 0 0;font-size:12px">Last refresh ${ago(run.finished_at || run.started_at)} (${esc(run.trigger)}) · ${run.new_count} new · ${run.changed_count} changed</p>` : ""}</div>
    <div class="panel"><h3>Platforms</h3><p class="sub">Where each major platform stands. None of these are pretended — paste any of their event links with <b>Add an event → From a link</b> meanwhile.</p>
    <table class="tbl"><tbody>${partners.map(s => `<tr><td><b>${esc(s.name)}</b><div class="meta" style="font-size:12px">${esc(s.notes)}</div></td><td><span class="st ${esc(s.status)}">${esc(s.status.replace("_", " "))}</span></td></tr>`).join("")}</tbody></table></div>`;
}
function vSettings() {
  const env = S.env || {}, E = k => !S.env ? `<span class="st">checking…</span>` : env[k] ? `<span class="st ok">connected</span>` : `<span class="st needs_credentials">not set</span>`;
  const sl = (grp, k, v) => `<div class="slider"><span>${esc(k)}</span><input type="range" min="0" max="5" step="1" value="${v}" data-pref="${grp}|${esc(k)}"><b>${v}</b></div>`;
  return `<div class="cols2"><div class="panel"><h3>What moves you</h3><p class="sub">Weights for each world (0 = never show me, 5 = always surface).</p>${Object.entries(S.prefs.weights).map(([k, v]) => sl("weights", k, v)).join("")}</div>
    <div><div class="panel"><h3>Your sound</h3>${Object.entries(S.prefs.genres).map(([k, v]) => sl("genres", k, v)).join("")}</div>
    <div class="panel"><h3>Basics</h3><label class="meta">Home city (sets "Worth Traveling")</label><select class="sel" id="homeCity" style="width:100%;margin:4px 0 12px">${S.cities.map(c => `<option value="${esc(c.id)}" ${S.prefs.homeCity === c.id ? "selected" : ""}>${esc(c.name)}</option>`).join("")}</select>
    <label class="meta">Cities on your radar</label><div class="people" style="margin-top:6px">${S.cities.map(c => `<span class="person">${esc(c.name)}<button data-cfol="${esc(c.id)}" class="${c.followed ? "on" : ""}">${c.followed ? "On" : "Off"}</button></span>`).join("")}<button class="btn sm" id="addCity2">＋ City</button></div></div></div></div>
    <div class="panel"><h3>Integrations</h3><p class="sub">Keys live in Vercel → zen-radar → Settings → Environment Variables. Nothing here is faked: a source without its key simply doesn't run.</p>
      <div class="env"><span><b>Ticketmaster Discovery</b> — <code>TICKETMASTER_API_KEY</code><br><span class="meta">Free key at developer.ticketmaster.com → My Apps.</span></span>${E("TICKETMASTER_API_KEY")}</div>
      <div class="env"><span><b>Bandsintown</b> — <code>BANDSINTOWN_APP_ID</code><br><span class="meta">Request an app id from Bandsintown's API program; unlocks tour dates for artists you follow.</span></span>${E("BANDSINTOWN_APP_ID")}</div>
      <div class="env"><span><b>Eventbrite</b> — <code>EVENTBRITE_TOKEN</code><br><span class="meta">Private token from eventbrite.com/platform; then add organizers as sources.</span></span>${E("EVENTBRITE_TOKEN")}</div>
      <div class="env"><span><b>Daily automatic refresh</b> — <code>SUPABASE_SERVICE_ROLE_KEY</code> + <code>CRON_SECRET</code><br><span class="meta">Without these the radar refreshes when you open it (every 12h) or tap ↻.</span></span>${E("SUPABASE_SERVICE_ROLE_KEY")}</div>
      <div class="env"><span><b>Spotify listening</b> · <b>Google Calendar availability</b> · <b>Travel plans</b> · <b>Professional network</b><br><span class="meta">Planned. Each will need your explicit authorization before it reads anything.</span></span><span class="st">next</span></div></div>
    <div class="panel"><h3>ZENTE'S WORLD</h3><p class="sub">ZEN RADAR shares your ZENTE'S WORLD login and database but keeps its own tables (<code>zr_*</code>). Recommendations never become commitments — only events you send with "Add to ZENTE'S WORLD" land in your agenda.</p><div class="row"><a class="btn" href="https://zentes-world.vercel.app/hq/#calendar" target="_blank" rel="noopener">Open Command Center ↗</a><button class="btn" id="signOut">Sign out</button></div></div>`;
}

/* ---------- render ---------- */
function renderMain() {
  const r = route(), V = { foryou: vForYou, upcoming: vUpcoming, weekend: vWeekend, new: vNew, trending: vTrending, month: vMonth, week: vWeek, map: vMap, saved: vSaved, signals: vSignals, travel: vTravel, following: vFollowing, sources: vSources, settings: vSettings };
  $("#main").innerHTML = V[r.v]();
  wire(); wireView(r);
  if (r.v === "map") drawMap(); else if (map) { map.remove(); map = null; }
}
function render() { if (!S.ready) return; const r = route(); drawCities(); drawHero(); drawTabs(r); drawFilters(r); renderMain(); const run = S.runs[0]; $("#footStatus").textContent = run ? "Sources refreshed " + ago(run.finished_at || run.started_at) : ""; }
function wireView(r) {
  $$("[data-add-ev]").forEach(b => b.onclick = addModal); $$("[data-clear]").forEach(b => b.onclick = () => { resetFilters(); render(); });
  $$("[data-mnav]").forEach(b => b.onclick = () => { const n = +b.dataset.mnav; if (!n) S.monthCur = todayIn(tzNow()).slice(0, 7); else { const [y, m] = S.monthCur.split("-").map(Number); const d = new Date(y, m - 1 + n, 1); S.monthCur = ymd(d).slice(0, 7); } renderMain(); });
  $$("[data-day]").forEach(b => b.onclick = () => { S.f.from = S.f.to = b.dataset.day; location.hash = "#/upcoming"; });
  $$("[data-wnav]").forEach(b => b.onclick = () => { const n = +b.dataset.wnav; S.weekCur = n ? addDays(S.weekCur, n) : ""; renderMain(); });
  $$("[data-fadd]").forEach(f => f.onsubmit = ev => { ev.preventDefault(); const v = f.querySelector("input").value.trim(); if (v) follow(f.dataset.fadd, v); });
  $$("[data-unf],[data-fol]").forEach(b => b.onclick = ev => { ev.stopPropagation(); const [k, n] = (b.dataset.unf || b.dataset.fol).split(/\|(.+)/); follow(k, n); });
  $$("[data-pref]").forEach(i => i.oninput = () => { const [g, k] = i.dataset.pref.split("|"); S.prefs[g][k] = +i.value; i.nextElementSibling.textContent = i.value; clearTimeout(i._t); i._t = setTimeout(savePrefs, 400); });
  if ($("#homeCity")) $("#homeCity").onchange = e => { S.prefs.homeCity = e.target.value; savePrefs(); };
  $$("[data-cfol]").forEach(b => b.onclick = async () => { const c = city(b.dataset.cfol); c.followed = !c.followed; await sb.from("zr_cities").update({ followed: c.followed }).eq("id", c.id); render(); });
  if ($("#addCity2")) $("#addCity2").onclick = cityModal;
  if ($("#signOut")) $("#signOut").onclick = async () => { await sb.auth.signOut(); location.reload(); };
  if ($("#addSrc")) $("#addSrc").onclick = () => sourceModal();
  if ($("#runAll")) $("#runAll").onclick = () => refresh();
  $$("[data-sedit]").forEach(b => b.onclick = () => sourceModal(S.sources.find(s => s.id === b.dataset.sedit)));
  $$("[data-srun]").forEach(b => b.onclick = () => refresh({ sourceId: b.dataset.srun }));
  $$("[data-sen]").forEach(i => i.onchange = async () => { const s = S.sources.find(x => x.id === i.dataset.sen); s.enabled = i.checked; await sb.from("zr_sources").update({ enabled: s.enabled }).eq("id", s.id); renderMain(); });
  if (r.v === "settings" && !S.env) api("/api/config").then(j => { S.env = j.env; if (route().v === "settings") renderMain(); }).catch(() => { S.env = {}; });
}

/* ---------- event detail ---------- */
function openEvent(id) {
  const e = S.events.find(x => x.id === id); if (!e) return;
  const r = sc(e), m = S.marks[e.id] || {}, sugg = Z.suggestClasses(e, { prefs: S.prefs }), mine = m.classes || [], c = city(e.city_id);
  const when = `${fmtDay(e.local_date)}${e.local_time && !e.all_day ? " · " + fmtTime(e.local_time) : ""}${e.ends_at ? " – " + new Date(e.ends_at).toLocaleString(undefined, { timeZone: c ? c.tz : undefined, ...(e.ends_at.slice(0, 10) > e.local_date ? { weekday: "short" } : {}), hour: "numeric", minute: "2-digit" }) : ""}`;
  const ppl = (list, kind) => (list || []).map(n => `<span class="person">${esc(n)}<button data-fol="${kind}|${esc(n)}" class="${isFollowing(kind, n) ? "on" : ""}">${isFollowing(kind, n) ? "Following" : "Follow"}</button></span>`).join("");
  const similar = S.events.filter(x => x.id !== e.id && x.local_date >= todayIn(tzNow()) && ((x.artists || []).some(a => (e.artists || []).includes(a)) || (x.venue_name && x.venue_name === e.venue_name) || (x.genres || []).some(g => (e.genres || []).includes(g)) && x.city_id === e.city_id)).sort((a, b) => sc(b).score - sc(a).score).slice(0, 4);
  const img = url(e.image_url), tix = url(e.ticket_url), page = url(e.event_url);
  $("#drawerIn").innerHTML = `<div class="dhero ${img ? "" : "noimg"}">${img ? `<img src="${esc(img)}" alt="" referrerpolicy="no-referrer" onerror="this.remove()">` : ""}<button class="icon dclose" id="dClose" aria-label="Close">✕</button></div>
  <div class="dbody"><div class="row" style="margin-bottom:6px">${(e.categories || []).map(k => `<span class="flag" style="color:${CAT_COLOR[k]}">${esc(k)}</span>`).join("")}${(e.genres || []).map(g => `<span class="flag">${esc(g)}</span>`).join("")}</div>
  <h2>${esc(e.title)}</h2><div class="why" style="font-size:14px">${r.score}% match — ${esc(Z.why(r))}</div>
  <dl class="kv"><dt>When</dt><dd>${esc(when)}</dd><dt>Where</dt><dd>${esc(e.venue_name || "TBA")}${e.venue_address ? `<br><span class="meta">${esc(e.venue_address)}</span>` : ""}${e.lat != null ? `<br><a class="meta" target="_blank" rel="noopener" href="https://www.google.com/maps/search/?api=1&query=${e.lat},${e.lng}">Open in Maps ↗</a>` : ""}</dd>
    <dt>City</dt><dd>${esc(c ? c.name : e.locality || "—")}</dd><dt>Tickets</dt><dd>${esc(price(e) || "Price not listed")}${e.on_sale_at ? `<br><span class="meta">On sale ${esc(new Date(e.on_sale_at).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" }))}</span>` : ""}</dd></dl>
  <div class="row">${tix ? `<a class="btn solid" href="${esc(tix)}" target="_blank" rel="noopener">Tickets ↗</a>` : ""}${page && page !== tix ? `<a class="btn" href="${esc(page)}" target="_blank" rel="noopener">Official page ↗</a>` : ""}</div>
  <div class="verify ${e.verification === "verified" ? "ok" : "warn"}" style="margin-top:16px"><span>${e.verification === "verified" ? "✓" : "!"}</span><div><b>${e.verification === "verified" ? "Verified from an official source" : "Needs confirmation"}</b>
    <span class="meta">${e.last_verified_at ? "Last verified " + ago(e.last_verified_at) : "Not yet confirmed by an official listing"} · first seen ${ago(e.first_seen_at)}</span>
    <div class="srcs">${(e.sources || []).map(s => `${esc(s.name)}${url(s.url) ? ` · <a href="${esc(s.url)}" target="_blank" rel="noopener">source ↗</a>` : ""} <span class="meta">(seen ${ago(s.seen_at)}${s.miss ? `, missing from last ${s.miss} scan${s.miss > 1 ? "s" : ""}` : ""})</span>`).join("<br>")}</div>
    ${e.status !== "scheduled" ? `<div class="changes">Status: ${esc(e.status)}${e.status === "unlisted" ? " — the source stopped listing it; check before you go." : ""}</div>` : ""}
    ${(e.changes || []).slice(-4).map(x => `<div class="changes">${esc(ago(x.at))}: ${esc(x.field.replace("_", " "))} ${esc(String(x.from).slice(0, 40))} → ${esc(String(x.to).slice(0, 40))}</div>`).join("")}</div></div>
  <div class="sec"><h4>Your move</h4><div class="acts">${[["interested", "Interested"], ["attending", "Going"], ["not_interested", "Not for me"]].map(([k, l]) => `<button class="act ${m.state === k ? "on" : ""}" data-dst="${k}">${l}</button>`).join("")}<button class="act ${m.saved ? "on" : ""}" data-dsave>${m.saved ? "♥ Saved" : "♡ Save"}</button><button class="act ${m.hidden ? "on" : ""}" data-dhide title="Hide from recommendations">Hide</button></div></div>
  <div class="sec"><h4>Why I'd go</h4><div class="people">${Z.CLASSES.map(k => `<button class="chip ${mine.includes(k) ? "on" : ""}" data-cls="${esc(k)}" style="${!mine.length && sugg.includes(k) ? "border-style:dashed;color:var(--gold2)" : ""}">${esc(k)}</button>`).join("")}</div><div class="meta" style="font-size:12px;margin-top:6px">${mine.length ? "Your classification." : "Dashed = suggested. Tap to set your own."}</div></div>
  ${(e.artists || []).length ? `<div class="sec"><h4>Artists</h4><div class="people">${ppl(e.artists, "artist")}</div></div>` : ""}
  <div class="sec"><h4>Venue & organizers</h4><div class="people">${e.venue_name ? ppl([e.venue_name], "venue") : ""}${ppl(e.organizers, "promoter")}</div></div>
  ${e.description ? `<div class="sec"><h4>About</h4><div class="desc">${esc(e.description)}</div></div>` : ""}
  <div class="sec"><h4>Take it further</h4><div class="row"><a class="btn" target="_blank" rel="noopener" href="${esc(gcalLink(e))}">Google Calendar ↗</a><button class="btn" data-ics>Download .ics</button><button class="btn gold" data-zw>${m.agenda_id ? "✓ In ZENTE'S WORLD" : "Add to ZENTE'S WORLD"}</button></div>
    <textarea class="f" id="dNote" placeholder="Private note — who to meet, set times, travel ideas…" style="width:100%;margin-top:10px;min-height:70px">${esc(m.note || "")}</textarea></div>
  ${similar.length ? `<div class="sec"><h4>More like this</h4>${similar.map(x => `<div class="env" style="cursor:pointer" data-ev="${esc(x.id)}"><span>${esc(x.title)}<br><span class="meta">${esc(fmtDay(x.local_date, { weekday: "short", month: "short", day: "numeric" }))} · ${esc(x.venue_name)}</span></span><span class="st ok">${sc(x).score}%</span></div>`).join("")}</div>` : ""}
  </div>`;
  $("#drawer").classList.add("show"); $("#scrim").classList.add("show"); $("#drawer").setAttribute("aria-hidden", "false"); $("#drawer").scrollTop = 0;
  const re = () => setTimeout(() => openEvent(id), 0);
  $("#dClose").onclick = closeDrawer;
  $$("#drawerIn [data-dst]").forEach(b => b.onclick = () => { setMark(id, { state: m.state === b.dataset.dst ? "" : b.dataset.dst }); re(); });
  $("#drawerIn [data-dsave]").onclick = () => { setMark(id, { saved: !m.saved }); re(); };
  $("#drawerIn [data-dhide]").onclick = () => { setMark(id, { hidden: !m.hidden }); re(); };
  $$("#drawerIn [data-cls]").forEach(b => b.onclick = () => { const k = b.dataset.cls, cur = new Set(mine); cur.has(k) ? cur.delete(k) : cur.add(k); setMark(id, { classes: [...cur] }); re(); });
  $$("#drawerIn [data-fol]").forEach(b => b.onclick = async () => { const [k, n] = b.dataset.fol.split(/\|(.+)/); await follow(k, n); re(); });
  $$("#drawerIn [data-ev]").forEach(b => b.onclick = () => openEvent(b.dataset.ev));
  $("#drawerIn [data-ics]").onclick = () => downloadIcs(e);
  $("#drawerIn [data-zw]").onclick = () => zwModal(e);
  $("#dNote").onchange = ev => setMark(id, { note: ev.target.value });
}
function closeDrawer() { $("#drawer").classList.remove("show"); $("#scrim").classList.remove("show"); $("#drawer").setAttribute("aria-hidden", "true"); }
$("#scrim").onclick = closeDrawer;
addEventListener("keydown", ev => { if (ev.key === "Escape") { closeDrawer(); closeModal(); } if (ev.key === "/" && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) { ev.preventDefault(); const q = $("#fq") || $("#askIn"); q.focus(); } });
const stamp = iso => iso.replace(/[-:]/g, "").replace(/\.\d+/, "");
function gcalLink(e) {
  const s = e.all_day ? e.local_date.replace(/-/g, "") : stamp(new Date(e.starts_at).toISOString()), en = e.all_day ? addDays(e.local_date, 1).replace(/-/g, "") : stamp(new Date(e.ends_at || new Date(new Date(e.starts_at).getTime() + 4 * 36e5)).toISOString());
  return "https://calendar.google.com/calendar/render?" + new URLSearchParams({ action: "TEMPLATE", text: e.title, dates: s + "/" + en, location: [e.venue_name, e.venue_address].filter(Boolean).join(", "), details: [url(e.ticket_url) || url(e.event_url), "Via ZEN RADAR"].filter(Boolean).join("\n") });
}
function downloadIcs(e) {
  const x = s => String(s || "").replace(/[\\,;]/g, m => "\\" + m).replace(/\n/g, "\\n");
  const s = e.all_day ? ";VALUE=DATE:" + e.local_date.replace(/-/g, "") : ":" + stamp(new Date(e.starts_at).toISOString());
  const ics = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//ZEN RADAR//EN", "BEGIN:VEVENT", "UID:" + e.id + "@zen-radar", "DTSTAMP:" + stamp(new Date().toISOString()), "DTSTART" + s, e.ends_at && !e.all_day ? "DTEND:" + stamp(new Date(e.ends_at).toISOString()) : "", "SUMMARY:" + x(e.title), "LOCATION:" + x([e.venue_name, e.venue_address].filter(Boolean).join(", ")), "URL:" + (url(e.ticket_url) || url(e.event_url)), "DESCRIPTION:" + x((e.description || "").slice(0, 900)), "END:VEVENT", "END:VCALENDAR"].filter(Boolean).join("\r\n");
  const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([ics], { type: "text/calendar" })); a.download = (e.title || "event").replace(/[^\w]+/g, "-").slice(0, 60) + ".ics"; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

/* ---------- modals ---------- */
function modal(html, onOpen) { $("#modal").innerHTML = html; $("#modalBg").classList.add("show"); onOpen && onOpen(); const x = $("#modal [data-x]"); if (x) x.onclick = closeModal; const f = $("#modal input,#modal select"); f && f.focus(); }
function closeModal() { $("#modalBg").classList.remove("show"); }
$("#modalBg").onclick = ev => { if (ev.target.id === "modalBg") closeModal(); };

async function zwModal(e) {
  if (!S.projects) { const { data } = await sb.from("projects").select("slug,name,status").order("sort"); S.projects = (data || []).filter(p => p.status !== "Archived"); }
  const m = S.marks[e.id] || {};
  modal(`<h3>Add to ZENTE'S WORLD</h3><p class="meta">Puts this on your Command Center agenda as a commitment. It won't touch Google Calendar unless you add it there too.</p>
    <label>Link to a project (optional)</label><select class="sel" id="zwP"><option value="">— None —</option>${S.projects.map(p => `<option value="${esc(p.slug)}">${esc(p.name)}</option>`).join("")}</select>
    <label>Why</label><select class="sel" id="zwW">${["", ...Z.CLASSES].map(k => `<option ${(m.classes || [])[0] === k ? "selected" : ""}>${esc(k)}</option>`).join("")}</select>
    <div class="foot"><button class="btn" data-x>Cancel</button><button class="btn solid" id="zwGo">${m.agenda_id ? "Update agenda item" : "Add to agenda"}</button></div>`, () => {
    $("#zwGo").onclick = async () => {
      const id = m.agenda_id || "radar-" + e.id, why = $("#zwW").value;
      const data = { title: e.title, date: e.local_date, time: e.all_day ? "" : e.local_time, location: [e.venue_name, (city(e.city_id) || {}).name || e.locality].filter(Boolean).join(", "), project: $("#zwP").value, notes: [why && "Why: " + why, url(e.ticket_url) || url(e.event_url), m.note, "From ZEN RADAR"].filter(Boolean).join("\n"), toGoogle: false, radarId: e.id, created: Date.now(), updated: Date.now() };
      const { error } = await sb.from("docs").upsert({ collection: "events", id, data, updated_at: new Date().toISOString() });
      if (error) return toast("Couldn't add: " + error.message);
      await setMark(e.id, { agenda_id: id, state: m.state || "attending" }); closeModal(); toast("Added to your ZENTE'S WORLD agenda"); openEvent(e.id);
    };
  });
}
function cityModal() {
  modal(`<h3>Add a city</h3><p class="meta">Search anywhere in the world. A Ticketmaster source is set up for it automatically; add venue feeds after.</p><input class="f" id="cq" placeholder="Berlin, Tulum, Ibiza, Mexico City…" style="margin-top:10px"><div id="cres" style="margin-top:10px"></div><div class="foot"><button class="btn" data-x>Close</button></div>`, () => {
    let t; $("#cq").oninput = ev => { clearTimeout(t); t = setTimeout(async () => { const q = ev.target.value.trim(); if (q.length < 2) return;
      try { const j = await (await fetch("https://geocoding-api.open-meteo.com/v1/search?count=6&language=en&format=json&name=" + encodeURIComponent(q))).json();
        $("#cres").innerHTML = (j.results || []).map((r, i) => `<div class="env" style="cursor:pointer" data-ci="${i}"><span><b>${esc(r.name)}</b><br><span class="meta">${esc([r.admin1, r.country].filter(Boolean).join(", "))}</span></span><span class="btn sm">Add</span></div>`).join("") || `<div class="meta">No matches.</div>`;
        $$("[data-ci]").forEach(b => b.onclick = () => addCity(j.results[+b.dataset.ci]));
      } catch { $("#cres").innerHTML = `<div class="meta">Couldn't reach the city search.</div>`; } }, 250); };
  });
}
async function addCity(r) {
  let id = Z.norm(r.name).replace(/ /g, "-"); if (S.cities.some(c => c.id === id)) id += "-" + Z.norm(r.country_code || r.country || "x").replace(/ /g, "");
  const row = { id, name: r.name, region: r.admin1 || "", country: r.country || "", lat: r.latitude, lng: r.longitude, tz: r.timezone || "UTC", followed: true, sort: 100 + S.cities.length };
  const { error } = await sb.from("zr_cities").insert(row); if (error) return toast(error.message);
  await sb.from("zr_sources").insert({ city_id: id, name: "Ticketmaster · " + r.name, kind: "ticketmaster", official: true, enabled: true, status: "idle", config: { radius_miles: 30 } });
  closeModal(); await load(); setCity(id); toast(r.name + " is on your radar"); refresh({ cityId: id, quiet: true });
}
function sourceModal(s) {
  const isNew = !s; s = s || { kind: "ics", name: "", url: "", official: true, city_id: S.cityId === "all" ? (S.cities[0] || {}).id : S.cityId, config: {} };
  const help = { ics: "Paste a calendar feed — venue/promoter .ics, a Luma calendar's iCal link, a Meetup group feed or a public Google Calendar.", jsonld: "An official events page (venue, festival, promoter). Works when the page publishes schema.org Event data — most ticketing pages do.", ticketmaster: "Area search around the city. Optional keywords focus it (e.g. house, techno, festival).", eventbrite: "Events from one Eventbrite organizer (needs EVENTBRITE_TOKEN).", bandsintown: "Tour dates for everyone you follow (needs BANDSINTOWN_APP_ID).", partner: "Platform placeholder — no automatic access yet." };
  modal(`<h3>${isNew ? "Add a source" : "Edit source"}</h3>
    <div class="g2"><div><label>Type</label><select class="sel" id="sk">${Object.entries(KIND_LABEL).filter(([k]) => k !== "manual").map(([k, l]) => `<option value="${k}" ${s.kind === k ? "selected" : ""}>${l}</option>`).join("")}</select></div>
    <div><label>City</label><select class="sel" id="sc"><option value="">Global</option>${S.cities.map(c => `<option value="${esc(c.id)}" ${s.city_id === c.id ? "selected" : ""}>${esc(c.name)}</option>`).join("")}</select></div></div>
    <p class="meta" id="sh" style="font-size:12.5px;margin:8px 0 0"></p>
    <label>Name</label><input class="f" id="sn" value="${esc(s.name)}" placeholder="e.g. Kingdom — official calendar">
    <label id="sul">URL</label><input class="f" id="su" value="${esc(s.url)}" placeholder="https://…">
    <label>Keywords / organizer id <span class="meta">(optional, comma separated)</span></label><input class="f" id="scf" value="${esc((s.config && (s.config.keywords || []).join(", ")) || (s.config && s.config.organizer_id) || "")}">
    <label class="toggle" style="margin-top:12px"><input type="checkbox" id="so" ${s.official ? "checked" : ""}> Official source (venue/organizer/ticketing) — its events count as verified</label>
    <div class="foot">${isNew ? "" : `<button class="btn" id="sdel" style="margin-right:auto;color:var(--bad)">Remove</button>`}<button class="btn" data-x>Cancel</button><button class="btn solid" id="ssave">${isNew ? "Add & scan" : "Save"}</button></div>`, () => {
    const upd = () => { const k = $("#sk").value; $("#sh").textContent = help[k] || ""; $("#su").disabled = ["ticketmaster", "bandsintown", "eventbrite"].includes(k); };
    $("#sk").onchange = upd; upd();
    if ($("#sdel")) $("#sdel").onclick = async () => { if (!confirm("Remove this source? Its events stay until they pass.")) return; await sb.from("zr_sources").delete().eq("id", s.id); S.sources = S.sources.filter(x => x.id !== s.id); closeModal(); render(); };
    $("#ssave").onclick = async () => {
      const kind = $("#sk").value, raw = $("#scf").value.trim(), u = $("#su").value.trim();
      if (["ics", "jsonld"].includes(kind) && u && !/^(https?|webcal):\/\//i.test(u)) return toast("URL should start with https://");
      const config = { ...(s.config || {}) }; if (kind === "ticketmaster") config.keywords = raw ? raw.split(",").map(x => x.trim()).filter(Boolean) : []; if (kind === "eventbrite") config.organizer_id = raw;
      const row = { kind, city_id: $("#sc").value || null, name: $("#sn").value.trim() || u || KIND_LABEL[kind], url: u, official: $("#so").checked, config, enabled: kind !== "partner" && (!!u || !["ics", "jsonld"].includes(kind)), status: ["ics", "jsonld"].includes(kind) && !u ? "needs_url" : "idle" };
      const q = isNew ? sb.from("zr_sources").insert(row).select().single() : sb.from("zr_sources").update(row).eq("id", s.id).select().single();
      const { data, error } = await q; if (error) return toast(error.message);
      closeModal(); await load(); render(); if (data.enabled) refresh({ sourceId: data.id });
    };
  });
}
function addModal() {
  const c = curCity() || S.cities[0] || {};
  modal(`<h3>Add an event</h3><p class="meta">Paste any event link (RA, DICE, POSH, Eventbrite, a venue page…) — the radar reads what the page itself states. Or enter it by hand.</p>
    <div class="row" style="margin-top:10px"><input class="f" id="lu" placeholder="https://…" style="flex:1"><button class="btn gold" id="lgo">Read link</button></div><div id="lres" style="margin-top:10px"></div>
    <details style="margin-top:14px"><summary class="meta" style="cursor:pointer">Enter manually</summary>
      <label>Title</label><input class="f" id="mt"><div class="g2"><div><label>Date</label><input class="f" type="date" id="md"></div><div><label>Start time</label><input class="f" type="time" id="mtm"></div></div>
      <div class="g2"><div><label>Venue</label><input class="f" id="mv"></div><div><label>City</label><select class="sel" id="mc">${S.cities.map(x => `<option value="${esc(x.id)}" ${x.id === c.id ? "selected" : ""}>${esc(x.name)}</option>`).join("")}</select></div></div>
      <label>Artists (comma separated)</label><input class="f" id="ma"><div class="g2"><div><label>Ticket link</label><input class="f" id="ml"></div><div><label>Price</label><input class="f" id="mp" placeholder="$25, free, sold out…"></div></div>
      <label>Description</label><textarea id="mdesc"></textarea><p class="meta" style="font-size:12px">Hand-entered events are marked "needs confirmation" until an official source lists them.</p>
      <div class="foot"><button class="btn solid" id="msave">Add to radar</button></div></details>
    <div class="foot"><button class="btn" data-x>Close</button></div>`, () => {
    $("#lgo").onclick = async () => {
      const u = $("#lu").value.trim(); if (!/^https?:\/\//i.test(u)) return toast("Paste a full https:// link");
      $("#lres").innerHTML = `<div class="meta">Reading the page…</div>`;
      try { const j = await api("/api/extract", { url: u, tz: c.tz });
        if (j.kind === "structured") { $("#lres").innerHTML = `<div class="meta" style="margin-bottom:6px">Found ${j.events.length} event${j.events.length > 1 ? "s" : ""} in the page's structured data:</div>` + j.events.map((x, i) => `<label class="env"><span><input type="checkbox" data-li="${i}" ${i < 10 ? "checked" : ""}> <b>${esc(x.title)}</b><br><span class="meta">${esc(String(x.start).replace("T", " ").slice(0, 16))} · ${esc(x.venue || "")}</span></span></label>`).join("") + `<div class="foot"><button class="btn solid" id="lsave">Add selected</button></div>`;
          $("#lsave").onclick = () => ingest(j.events.filter((_, i) => $(`[data-li="${i}"]`).checked), { official: true, url: u }); }
        else if (j.kind === "partial") { $("#lres").innerHTML = `<div class="meta">That page doesn't publish structured event data, so only its title came through — finish the details below (it'll be marked "needs confirmation").</div>`; $("details").open = true; $("#mt").value = j.draft.title; $("#ml").value = u; $("#mdesc").value = j.draft.description || ""; }
        else $("#lres").innerHTML = `<div class="meta">${j.kind === "unreachable" ? "That site didn't let the radar read it (" + esc(j.detail || "") + "). Enter it manually below." : "Nothing readable there — enter it manually below."}</div>`;
      } catch (err) { $("#lres").innerHTML = `<div class="meta">${esc(err.message)}</div>`; }
    };
    $("#msave").onclick = () => { const t = $("#mt").value.trim(), d = $("#md").value; if (!t || !d) return toast("Title and date are required");
      const cc = city($("#mc").value) || c; const p = $("#mp").value.trim(), n = Number(p.replace(/[^0-9.]/g, ""));
      ingest([{ title: t, start: d + ($("#mtm").value ? "T" + $("#mtm").value : ""), tz: cc.tz, venue: $("#mv").value.trim(), artists: $("#ma").value.split(",").map(x => x.trim()).filter(Boolean), ticketUrl: $("#ml").value.trim(), url: $("#ml").value.trim(), priceText: p, priceMin: /free/i.test(p) ? 0 : p && !isNaN(n) && n ? n : null, description: $("#mdesc").value }], { official: false, cityId: cc.id }); };
  });
}
async function ingest(events, opt) {
  if (!events.length) return;
  try { const j = await api("/api/ingest", { events, ...opt, cityId: opt.cityId || (S.cityId === "all" ? "" : S.cityId) }); closeModal(); await load(); render(); toast(`${j.added} added${j.merged ? ", " + j.merged + " matched existing" : ""}`); if (j.ids && j.ids[0]) openEvent(j.ids[0]); }
  catch (e) { toast("Couldn't add: " + e.message); }
}

/* ---------- refresh ---------- */
let refreshing = false;
async function refresh(o = {}) {
  if (refreshing) return; refreshing = true; $("#refreshBtn").classList.add("spin");
  try { const j = await api("/api/refresh", { cityId: o.cityId, sourceId: o.sourceId });
    const bad = j.results.filter(r => !r.ok), ok = j.results.filter(r => r.ok);
    if (!o.quiet) toast(j.results.length ? `${ok.length}/${j.results.length} sources · ${j.new} new · ${j.changed} changed${bad.length ? " · " + bad.length + " need attention" : ""}` : "No enabled sources to refresh");
    await load(); render();
  } catch (e) { if (!o.quiet) toast("Refresh failed: " + e.message); }
  refreshing = false; $("#refreshBtn").classList.remove("spin");
}
function maybeAutoRefresh() {
  const runnable = S.sources.filter(s => s.enabled && s.kind !== "partner" && s.status !== "needs_credentials" && s.status !== "needs_url" && (!s.city_id || S.cityId === "all" || s.city_id === S.cityId));
  const stale = runnable.some(s => !s.last_run_at || Date.now() - new Date(s.last_run_at) > 12 * 36e5);
  if (runnable.length && stale) refresh({ cityId: S.cityId === "all" ? undefined : S.cityId, quiet: true });
}

/* ---------- boot ---------- */
async function boot() {
  try { await load(); }
  catch (e) { $("#main").innerHTML = `<div class="empty"><h3>The radar isn't wired up yet</h3><div>${/zr_|relation|does not exist|schema cache/i.test(e.message || "") ? "The ZEN RADAR tables haven't been created in the database yet — apply <code>supabase/migrations/001_zen_radar.sql</code>." : esc(e.message || e)}</div></div>`; return; }
  globe = window.ZRGlobe ? window.ZRGlobe($("#globe")) : null;
  drawAsk(); render(); if (globe && curCity()) globe.focus(curCity());
  $("#askForm").onsubmit = ev => { ev.preventDefault(); const v = $("#askIn").value.trim(); if (v) ask(v); };
  $("#refreshBtn").onclick = () => refresh({ cityId: S.cityId === "all" ? undefined : S.cityId });
  $("#addBtn").onclick = addModal; $("#searchBtn").onclick = () => { const q = $("#fq"); if (q) q.focus(); else location.hash = "#/upcoming"; };
  maybeAutoRefresh();
  setInterval(() => drawHero(), 60e3);
}
sb.auth.getSession().then(async ({ data }) => { if (data.session && await ownerOk()) boot(); else gate(); });
})();
