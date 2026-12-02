/* ZEN RADAR — Discover Your World. Front-end (vanilla JS, Supabase). Intelligence: /sdk/myworld.js (MY WORLD / TASTE DNA). */
(() => {
const SB_URL = "https://lglfsezwkfkpdamnvwoo.supabase.co", SB_KEY = "sb_publishable_RakT_oAPKgYw-MdxIi76Pw_6SANFeM-";
const sb = window.supabase.createClient(SB_URL, SB_KEY, { auth: { persistSession: true, autoRefreshToken: true } });
const MW = window.MyWorld;
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const esc = v => String(v ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const url = u => { u = String(u || "").trim(); return /^https?:\/\//i.test(u) ? u : ""; };
const toast = m => { const t = $("#toast"); t.textContent = m; t.classList.add("show"); clearTimeout(t._t); t._t = setTimeout(() => t.classList.remove("show"), 2800); };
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
const TYPE_COLOR = { taste: "#c9a961", circle: "#6fb7ae", industry: "#7aa2d6", travel: "#f0c27b", sound: "#e4cf9c", interest: "#9a88c6", learned: "#b8a4e0", fresh: "#7fa88a", gem: "#d0a3c4", avoid: "#d06c6c", price: "#d39a6a", status: "#d06c6c", scene: "#8f8e97" };

const S = { cities: [], sources: [], events: [], marks: {}, W: { profile: JSON.parse(JSON.stringify(MW.DEFAULT_PROFILE)), entities: [], trips: [], feedback: [], ready: false }, idx: null, venueIdx: [], env: null, runs: [], cityId: localStorage.getItem("zrCity") || "austin",
  f: { q: "", cats: new Set(), genre: "", priceMax: "", cls: "", from: "", to: "", when: "", showPassed: false }, monthCur: "", weekCur: "", scored: null, projects: null, ready: false, concierge: null };
Object.defineProperty(S, "prefs", { get: () => S.W.profile });

/* ---------- auth: public sign-up / sign-in (owner gets the admin + MY WORLD extras) ---------- */
async function gate() {
  const g = document.createElement("div"); g.id = "gate"; let mode = "up";
  const draw = () => {
    g.innerHTML = `<div class="landing"><div class="lhero"><div class="eyebrow">ZEN RADAR</div><h1>The best things happening around you — for you and your friends.</h1>
      <p>Underground parties, festivals, art, wellness and the nights worth traveling for, pulled live from event sites and ranked for your taste. Build shared lists with your crew.</p>
      <div class="lpreview" id="lPreview"></div></div>
      <form id="gForm"><h2>${mode === "up" ? "Create your radar" : "Welcome back"}</h2>
        ${mode === "up" ? `<input id="gName" autocomplete="name" placeholder="Your name" required>` : ""}
        <input id="gEmail" type="email" autocomplete="username" placeholder="Email" required>
        <input id="gPass" type="password" autocomplete="${mode === "up" ? "new-password" : "current-password"}" placeholder="Password (8+ characters)" minlength="8" required>
        <button>${mode === "up" ? "Sign up free" : "Sign in"}</button><div class="msg" id="gMsg"></div>
        <p class="alt">${mode === "up" ? `Have an account? <a id="gMode">Sign in</a>` : `New here? <a id="gMode">Create an account</a>`} · <a id="gMagic">Email me a sign-in link</a></p>
        <p class="fine">By continuing you agree to the <a href="/terms.html" target="_blank">Terms</a> and <a href="/privacy.html" target="_blank">Privacy Policy</a>.</p></form></div>`;
    const msg = t => g.querySelector("#gMsg").textContent = t;
    g.querySelector("#gMode").onclick = () => { mode = mode === "up" ? "in" : "up"; draw(); };
    g.querySelector("#gMagic").onclick = async () => { const email = g.querySelector("#gEmail").value.trim().toLowerCase(); if (!email) return msg("Enter your email first.");
      const { error } = await sb.auth.signInWithOtp({ email, options: { emailRedirectTo: location.origin + location.pathname + location.search } }); msg(error ? error.message : "Check your inbox for a sign-in link ✦"); };
    g.querySelector("#gForm").onsubmit = async ev => { ev.preventDefault(); msg(mode === "up" ? "Creating your radar…" : "Signing in…");
      const email = g.querySelector("#gEmail").value.trim().toLowerCase(), password = g.querySelector("#gPass").value;
      const r = mode === "up" ? await sb.auth.signUp({ email, password, options: { data: { name: g.querySelector("#gName").value.trim() }, emailRedirectTo: location.origin + location.pathname + location.search } }) : await sb.auth.signInWithPassword({ email, password });
      if (r.error) return msg(r.error.message);
      if (mode === "up" && !r.data.session) return msg("Almost there — confirm your email, then come back.");
      g.remove(); boot(); };
    preview();
  };
  // signed-out preview: real upcoming events (readable publicly once the public schema is live)
  async function preview() {
    const { data } = await sb.from("zr_events").select("id,title,local_date,venue_name,image_url,city_id").gte("local_date", ymd(new Date())).eq("status", "scheduled").order("starts_at").limit(6);
    const el = g.querySelector("#lPreview"); if (!el || !data || !data.length) return;
    el.innerHTML = data.map(e => `<div class="lp">${url(e.image_url) ? `<img src="${esc(url(e.image_url))}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.remove()">` : ""}<b>${esc(e.title)}</b><small>${esc(fmtDay(e.local_date, { weekday: "short", month: "short", day: "numeric" }))} · ${esc(e.venue_name || "")}</small></div>`).join("");
  }
  draw(); document.body.append(g);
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
  const { data: u } = await sb.auth.getUser(); S.user = u && u.user;
  S.owner = await ownerOk();
  const q = await Promise.all([
    sb.from("zr_cities").select("*").order("sort"), S.owner ? sb.from("zr_sources").select("*").order("created_at") : Promise.resolve({ data: [] }),
    sb.from("zr_events").select("*").gte("local_date", since).order("starts_at").limit(5000),
    S.owner ? sb.from("zr_runs").select("*").order("started_at", { ascending: false }).limit(5) : Promise.resolve({ data: [] })
  ]);
  const bad = q.find(r => r.error); if (bad) throw bad.error;
  [S.cities, S.sources, S.events] = [q[0].data, q[1].data, q[2].data]; S.runs = q[3].data || [];
  // per-user marks (public schema) with fallback to the owner's original table
  const um = await sb.from("zr_user_marks").select("*");
  S.multi = !um.error;
  const marks = S.multi ? um.data : ((await sb.from("zr_marks").select("*")).data || []);
  S.marks = Object.fromEntries(marks.map(m => [m.event_id, m]));
  if (S.multi) { const p = await sb.from("zr_profiles").select("*").eq("id", S.user.id).maybeSingle(); S.profile = p.data || null; }
  await loadWorld();
  if (S.multi) await loadLists();
  if (!S.cities.some(c => c.id === S.cityId) && S.cityId !== "all") S.cityId = (S.cities.find(c => c.id === S.prefs.homeCity) || S.cities[0] || {}).id || "all";
  S.ready = true;
}
async function loadWorld() {
  if (S.owner) {
    S.W = await MW.load(sb);
    if (!S.W.ready) { const [f, s] = await Promise.all([sb.from("zr_follows").select("*"), sb.from("zr_settings").select("*").eq("id", "prefs").maybeSingle()]);
      S.W.entities = (f.data || []).map(x => ({ ...x, relation: "follow", weight: 3, status: "active" })); if (s.data && s.data.data) S.W.profile = Object.assign(S.W.profile, s.data.data); }
    if (!S.venueIdx.length) S.venueIdx = await window.ZRImport.venueIndex(sb).catch(() => []);
  } else { // everyone else: taste from their profile + their own follows
    const f = await sb.from("zr_user_follows").select("*");
    S.W = { ready: false, profile: Object.assign(JSON.parse(JSON.stringify(MW.DEFAULT_PROFILE)), (S.profile && S.profile.prefs) || {}), entities: (f.data || []).map(x => ({ id: x.kind + x.norm, kind: x.kind, name: x.name, norm: x.norm, relation: "follow", weight: x.weight, status: "active" })), trips: [], feedback: [] };
    if (S.profile && S.profile.home_city) S.W.profile.homeCity = S.profile.home_city;
  }
  reindex();
}
function reindex() { S.idx = MW.index(S.W, { venues: S.venueIdx }); S.scored = null; }
async function setMark(id, patch) {
  const cur = S.marks[id] || { event_id: id, state: "", saved: false, hidden: false, note: "" };
  const row = { ...cur, ...patch, updated_at: new Date().toISOString() }; S.marks[id] = row; S.scored = null; render();
  const clean = S.multi ? { event_id: id, state: row.state || "", saved: !!row.saved, hidden: !!row.hidden, note: row.note || "", updated_at: row.updated_at } : row;
  const { error } = await sb.from(S.multi ? "zr_user_marks" : "zr_marks").upsert(clean); if (error) toast("Couldn't save: " + error.message);
}
async function feedback(id, signal) {
  S.W.feedback.unshift({ event_id: id, signal, created_at: new Date().toISOString() }); S.scored = null;
  if (S.owner && S.W.ready) await sb.from("td_feedback").insert({ event_id: id, signal });
  else if (signal === "not_my_sound" || signal === "less") setMark(id, { hidden: true });
  toast({ more: "More like this — noted", less: "Less like this — noted", great: "Loved it — noted", not_my_sound: "Not your sound — noted", too_far: "Too far — noted", too_pricey: "Too pricey — noted" }[signal] || "Noted");
}
const ent = (kind, name) => { const n = MW.norm(name); return S.W.entities.find(e => e.kind === kind && e.norm === n); };
const isFollowing = (kind, name) => { const e = ent(kind, name); return !!e && e.weight > 0 && ["follow", "favorite", "friend", "collaborator"].includes(e.relation); };
async function follow(kind, name, opts = {}) {
  const n = MW.norm(name); if (!n) return;
  const ex = ent(kind, name);
  if (!S.owner) {
    if (ex) { await sb.from("zr_user_follows").delete().eq("kind", kind).eq("norm", n); toast("Unfollowed " + name); }
    else { const { error } = await sb.from("zr_user_follows").insert({ kind, name: name.trim(), norm: n, weight: opts.weight ?? 4 }); if (error) return toast(error.message); toast("Following " + name); }
    await loadWorld(); return render();
  }
  if (!S.W.ready) {
    const z = await sb.from("zr_follows").select("id").eq("kind", kind).eq("norm", n).maybeSingle();
    if (z.data) await sb.from("zr_follows").delete().eq("id", z.data.id); else await sb.from("zr_follows").insert({ kind, name: name.trim(), norm: n });
    await loadWorld(); render(); return toast(z.data ? "Unfollowed " + name : "Following " + name);
  }
  if (ex && isFollowing(kind, name) && !opts.relation) {
    const keep = ex.sources && ex.sources.some(s => s.source !== "manual");
    const { error } = await sb.from("td_entities").update({ relation: keep ? "network" : "follow", weight: keep ? 2 : 0, status: keep ? "active" : "muted", edited: true, updated_at: new Date().toISOString() }).eq("id", ex.id);
    if (error) return toast(error.message); toast("Unfollowed " + name);
  } else {
    const row = { kind, name: name.trim(), norm: n, relation: opts.relation || "follow", weight: opts.weight ?? 4, status: "active", edited: true, sources: [...((ex && ex.sources) || []).filter(s => s.source !== "manual"), { source: "manual", at: new Date().toISOString() }], updated_at: new Date().toISOString() };
    const { error } = await sb.from("td_entities").upsert(row, { onConflict: "owner_id,kind,norm" }); if (error) return toast(error.message);
    toast(`${name} is now part of your world` + (kind === "artist" ? " — tour dates arrive on next refresh" : ""));
  }
  await loadWorld(); render();
}
async function savePrefs() {
  reindex();
  if (!S.owner) { const { error } = await sb.from("zr_profiles").update({ prefs: S.prefs, home_city: S.prefs.homeCity || null }).eq("id", S.user.id); if (error) toast(error.message); return; }
  const q = S.W.ready ? sb.from("td_profile").upsert({ data: S.prefs, updated_at: new Date().toISOString() }, { onConflict: "owner_id" }) : sb.from("zr_settings").upsert({ id: "prefs", data: S.prefs, updated_at: new Date().toISOString() });
  const { error } = await q; if (error) toast(error.message);
}

/* ---------- shared lists ---------- */
async function loadLists() {
  const [l, i, m] = await Promise.all([sb.from("zr_lists").select("*").order("updated_at", { ascending: false }), sb.from("zr_list_items").select("*"), sb.from("zr_list_members").select("list_id,user_id,role")]);
  S.lists = (l.data || []).map(x => ({ ...x, items: (i.data || []).filter(y => y.list_id === x.id), members: (m.data || []).filter(y => y.list_id === x.id) }));
  const ids = [...new Set(S.lists.flatMap(x => [x.owner_id, ...x.members.map(y => y.user_id), ...x.items.map(y => y.added_by)]).filter(Boolean))];
  if (ids.length) { const { data } = await sb.from("zr_profiles").select("id,display_name,handle").in("id", ids); S.people = Object.fromEntries((data || []).map(p => [p.id, p])); }
}
const who = id => id === (S.user && S.user.id) ? "You" : ((S.people || {})[id] || {}).display_name || "A friend";

/* ---------- scoring cache ---------- */
function scored() {
  if (S.scored) return S.scored;
  const learned = MW.learn(S.events, S.marks, S.W.feedback);
  S.scored = new Map(S.events.map(e => { e._cityName = (city(e.city_id) || {}).name || ""; return [e.id, MW.score(e, S.idx, { learned })]; })); return S.scored;
}
const sc = e => scored().get(e.id) || { score: 0, reasons: [], contributions: [], follows: [], circle: [], industry: [], hits: [] };
const city = id => S.cities.find(c => c.id === id);
const curCity = () => city(S.cityId);
const tzNow = () => (curCity() || city(S.prefs.homeCity) || { tz: "America/Chicago" }).tz;
const classesOf = e => { const m = S.marks[e.id]; return m && m.classes && m.classes.length ? m.classes : MW.suggestClasses(e, S.idx, sc(e)); };

/* ---------- filtering ---------- */
function whenRange() {
  const T = todayIn(tzNow()), w = S.f.when;
  if (w === "today") return [T, T];
  if (w === "weekend") { const d = dow(T), fri = d === 0 ? addDays(T, -2) : d === 6 ? addDays(T, -1) : addDays(T, 5 - d); return [d >= 5 || d === 0 ? T : fri, addDays(fri, 2)]; }
  if (w === "7") return [T, addDays(T, 7)]; if (w === "30") return [T, addDays(T, 30)]; if (w === "90") return [T, addDays(T, 90)];
  return [S.f.from || T, S.f.to || ""];
}
function base({ scope = "city" } = {}) {
  const [from, to] = whenRange(), f = S.f, followed = new Set(S.cities.filter(c => c.followed).map(c => c.id));
  return S.events.filter(e => {
    if (scope === "city" && S.cityId !== "all" && e.city_id !== S.cityId) return false;
    if (scope === "city" && S.cityId === "all" && e.city_id && !followed.has(e.city_id) && !sc(e).trip) return false;
    if (e.local_date < from || (to && e.local_date > to)) return false;
    const m = S.marks[e.id] || {};
    if (!f.showPassed && (m.hidden || m.state === "not_interested")) return false;
    if (f.cats.size && !(e.categories || []).some(c => f.cats.has(c))) return false;
    if (f.genre && !(e.genres || []).includes(f.genre)) return false;
    if (f.priceMax !== "" && e.price_min != null && e.price_min > Number(f.priceMax)) return false;
    if (f.cls && !classesOf(e).includes(f.cls)) return false;
    if (f.q) { const hay = MW.norm([e.title, e.venue_name, (e.artists || []).join(" "), (e.organizers || []).join(" "), e.locality, (e.genres || []).join(" ")].join(" ")); if (!MW.norm(f.q).split(" ").every(w => hay.includes(w))) return false; }
    return true;
  });
}
const byScore = a => a.slice().sort((x, y) => sc(y).score - sc(x).score || x.starts_at.localeCompare(y.starts_at));
const byDate = a => a.slice().sort((x, y) => (x.starts_at || "").localeCompare(y.starts_at || ""));
function modeList(mode) {
  if (mode === "global") return byScore(base({ scope: "global" }).filter(e => e.status !== "cancelled")).slice(0, 120);
  if (mode === "travel") return byScore(base({ scope: "global" }).filter(e => sc(e).trip));
  if (mode === "explore") return byDate(base());
  if (mode === "circle") return base({ scope: S.cityId === "all" ? "global" : "city" }).filter(e => MW.inMode("circle", e, sc(e))).sort((a, b) => (sc(b).circle.length + sc(b).follows.length) - (sc(a).circle.length + sc(a).follows.length) || sc(b).score - sc(a).score);
  const l = base().filter(e => MW.inMode(mode, e, sc(e)) && e.status !== "cancelled");
  return mode === "foryou" ? byScore(l).slice(0, 90) : byScore(l);
}

/* ---------- routing: #/m/<mode>/<view> · #/saved · #/signals · #/sources · #/world/... ---------- */
const MODES = Object.keys(MW.MODES), VIEWS = [["cards", "Cards"], ["month", "Month"], ["week", "Week"], ["map", "Map"]];
const UTIL_ALL = [["saved", "Saved"], ["lists", "Lists"], ["signals", "Signals"], ["sources", "Sources"]];
const OWNER_ONLY_MODES = ["circle", "industry", "travel"];
const modesFor = () => S.owner ? MODES : MODES.filter(m => !OWNER_ONLY_MODES.includes(m));
const utilFor = () => S.owner ? UTIL_ALL : UTIL_ALL.filter(([k]) => k === "saved" || k === "lists");
const UTIL = UTIL_ALL;
function route() {
  const h = location.hash.replace(/^#\/?/, "").split("/");
  if (h[0] === "m" && MODES.includes(h[1])) return { area: "radar", mode: h[1], view: VIEWS.some(v => v[0] === h[2]) ? h[2] : "cards" };
  if (UTIL.some(u => u[0] === h[0])) return { area: h[0], p: h[1] || "" };
  if (h[0] === "me") return { area: "me" };
  if (h[0] === "world" || h[0] === "settings") return { area: "world", sub: h[0] === "settings" ? "profile" : h[1] || "dna", p: h[2] || "" };
  // legacy routes from V1
  const legacy = { foryou: ["foryou", "cards"], upcoming: ["explore", "cards"], weekend: ["foryou", "cards", "weekend"], new: ["foryou", "cards"], trending: ["global", "cards"], month: ["foryou", "month"], week: ["foryou", "week"], map: ["foryou", "map"], travel: ["travel", "cards"], following: null };
  if (h[0] === "following") return { area: "world", sub: "dna" };
  const L = legacy[h[0]]; if (L) { if (L[2]) S.f.when = L[2]; return { area: "radar", mode: L[0], view: L[1] }; }
  return { area: "radar", mode: "foryou", view: "cards" };
}
const go = (mode, view) => { const r = route(); location.hash = `#/m/${mode || r.mode || "foryou"}/${view || (r.area === "radar" ? r.view : "cards")}`; };
addEventListener("hashchange", () => { if (typeof closeDrawer === "function") closeDrawer(); render(); const t = $("#tabs"); if (scrollY > t.offsetTop) scrollTo({ top: t.offsetTop - 70, behavior: "smooth" }); });
window.ZR = { S, sb, MW, $, $$, esc, url, toast, api, ago, fmtDay, todayIn, addDays, render: () => render(), reindex, loadWorld, follow, modal: (...a) => modal(...a), closeModal: () => closeModal(), city, savePrefs, refresh: o => refresh(o) };

/* ---------- top: cities, hero, concierge ---------- */
let globe = null;
function drawCities() {
  const list = S.cities.filter(c => c.followed);
  $("#cityBar").innerHTML = list.map(c => `<button class="city ${S.cityId === c.id ? "on" : ""}" data-city="${esc(c.id)}" role="tab" aria-selected="${S.cityId === c.id}">${esc(c.name)}</button>`).join("")
    + `<button class="city ${S.cityId === "all" ? "on" : ""}" data-city="all">All my cities</button><button class="city add" id="addCity" title="Add any city">＋ City</button>`;
  $$("[data-city]").forEach(b => b.onclick = () => setCity(b.dataset.city));
  $("#addCity").onclick = cityModal;
}
function setCity(id) {
  S.cityId = id; localStorage.setItem("zrCity", id); const h = $("#heroCity"); h.classList.remove("swap"); void h.offsetWidth; h.classList.add("swap");
  if (globe && city(id)) globe.focus(city(id)); render(); maybeAutoRefresh();
}
function drawHero() {
  const c = curCity(), today = todayIn(tzNow()), wkEnd = addDays(today, 7);
  const scope = S.events.filter(e => (S.cityId === "all" || e.city_id === S.cityId) && e.local_date >= today);
  const wk = scope.filter(e => e.local_date <= wkEnd).length, top = scope.filter(e => sc(e).score >= 65).length, circ = scope.filter(e => sc(e).circle.length).length;
  const nextTrip = S.idx.trips.find(t => t.ends_on >= today);
  $("#heroEyebrow").textContent = c ? [c.region, c.country].filter(Boolean).join(" · ") + (c.tz ? " · " + new Date().toLocaleTimeString([], { timeZone: c.tz, hour: "numeric", minute: "2-digit" }) + " local" : "") : "Every city on your radar — and wherever you're headed";
  $("#heroCity").textContent = c ? c.name : "My World";
  $("#heroStats").innerHTML = `<a href="#/m/foryou/cards"><b>${wk}</b>this week</a><a href="#/m/foryou/cards"><b>${top}</b>strong matches</a>${S.owner ? `<a href="#/m/circle/cards"><b>${circ}</b>with your circle</a>` : `<a href="#/lists"><b>${(S.lists || []).length}</b>shared lists</a>`}${nextTrip ? `<a href="#/m/travel/cards"><b>${esc(nextTrip.city)}</b>next trip · ${esc(fmtDay(nextTrip.starts_on, { month: "short", day: "numeric" }))}</a>` : S.owner ? `<a href="#/world/dna"><b>${S.W.entities.length}</b>in your Taste DNA</a>` : `<a href="#/saved"><b>${Object.values(S.marks).filter(m => m.saved || m.state === "attending").length}</b>saved & going</a>`}`;
  if (globe) globe.setMarkers([...S.cities.filter(c => c.followed), ...S.idx.trips.filter(t => t.lat != null && !t.city_id).map(t => ({ id: "trip-" + t.id, name: t.city, lat: t.lat, lng: t.lng }))].map(c => ({ id: c.id, name: c.name, lat: c.lat, lng: c.lng })));
}
const ASK = ["What's happening this weekend that I'd genuinely love?", "Who from my network is performing in Miami?", "What underground events am I missing?", "What could lead to new DJ bookings or collaborations?", "Where should I travel next?", "What are the most interesting experiences across my cities?", "Find my zen this week"];
const ASK_PUBLIC = ["What's happening this weekend that I'd love?", "What underground events am I missing?", "Best things on tonight", "Find my zen this week", "What are the most interesting experiences across my cities?", "Festivals worth traveling for"];
function drawAsk() { $("#askChips").innerHTML = (S.owner ? ASK : ASK_PUBLIC).map(q => `<button class="chip" data-ask="${esc(q)}">${esc(q)}</button>`).join(""); $$("[data-ask]").forEach(b => b.onclick = () => ask(b.dataset.ask)); }
function resetFilters() { S.f = { q: "", cats: new Set(), genre: "", priceMax: "", cls: "", from: "", to: "", when: "", showPassed: false }; }
// Rule-based concierge: understands intent, picks a mode + filters, and explains its answer. AI (if enabled) adds prose on top.
async function ask(text) {
  const t = text.toLowerCase(); resetFilters(); $("#askIn").value = text;
  const named = S.cities.find(c => new RegExp("\\b" + c.name.toLowerCase().replace(/[^a-z ]/g, "") + "\\b").test(t) || (c.id === "nyc" && /\bnyc\b|new york|brooklyn/.test(t)));
  if (named) { S.cityId = named.id; localStorage.setItem("zrCity", named.id); if (globe) globe.focus(named); }
  else if (/across my cities|all my cities|everywhere|world/.test(t)) S.cityId = "all";
  if (/weekend/.test(t)) S.f.when = "weekend"; else if (/tonight|today/.test(t)) S.f.when = "today"; else if (/this week|next few days/.test(t)) S.f.when = "7"; else if (/this month|next month|30 days/.test(t)) S.f.when = "30";
  let mode = "foryou", lead = "";
  if (/network|friend|circle|people i know|who from|collaborator/.test(t)) { mode = "circle"; lead = "People from your world on upcoming lineups"; }
  else if (/booking|gig|collab|industry|career|opportunit/.test(t)) { mode = "industry"; lead = "Rooms, promoters and people that could open doors"; }
  else if (/underground|missing|hidden|gem|secret|off the radar/.test(t)) { mode = "hidden"; lead = "Under-the-radar events the big platforms miss"; }
  else if (/zen|wellness|breath|sound bath|meditat|ceremony|yoga|heal/.test(t)) { mode = "zen"; lead = "Conscious gatherings and sound journeys"; }
  else if (/travel|where should|trip|fly|go next/.test(t)) { mode = "travel"; lead = "Where your world is pulling you"; }
  else if (/most interesting|best|top|across/.test(t)) { mode = S.cityId === "all" ? "global" : "foryou"; lead = "The strongest matches for your world"; }
  else if (!/weekend|tonight|today|week|love/.test(t)) { S.f.q = text.replace(/[?]/g, "").replace(/^(what|show|find|any)( me)?( is| are)?( there)?/i, "").trim(); mode = "explore"; lead = `Searching for “${S.f.q}”`; }
  else lead = "Picked for how deeply they match your world";
  if (!S.owner && OWNER_ONLY_MODES.includes(mode)) { mode = mode === "travel" ? "global" : mode === "industry" ? "hidden" : "foryou"; if (mode === "foryou") lead = "Picked for your taste"; }
  location.hash = `#/m/${mode}/cards`;
  const list = mode === "travel" ? travelPlaces().slice(0, 5).map(x => x.top) : modeList(mode).slice(0, 6);
  S.concierge = { q: text, lead, mode, ids: list.map(e => e.id), ai: null };
  render();
  if (list.length) try {
    const j = await api("/api/ask", { question: text, world: worldSummary(), events: modeList(mode === "travel" ? "global" : mode).slice(0, 60).map(e => ({ id: e.id, title: e.title, date: e.local_date, time: e.local_time, city: (city(e.city_id) || {}).name || e.locality, venue: e.venue_name, artists: (e.artists || []).slice(0, 6), price: price(e), match: sc(e).score, why: sc(e).contributions.slice(0, 4).map(c => c.label) })) });
    if (j.configured && j.text && S.concierge && S.concierge.q === text) { S.concierge.ai = j.text; if (j.ids && j.ids.length) S.concierge.ids = j.ids; drawConcierge(); }
  } catch (_) { /* AI optional */ }
}
function worldSummary() {
  const top = k => (S.idx.byKind[k] || []).filter(e => e.weight >= 3).sort((a, b) => b.weight - a.weight).slice(0, 25).map(e => e.name).join(", ");
  return [`Home: ${(city(S.prefs.homeCity) || {}).name || "Austin"}`, `Sound: ${Object.entries(S.idx.genreW).filter(([, w]) => w >= 4).map(([g]) => g).join(", ")}`, `Artists: ${top("artist")}`, `Venues: ${top("venue")}`, `Promoters/brands: ${top("promoter")} ${top("brand")}`, `Labels: ${top("label")}`, `Trips: ${S.idx.trips.map(t => `${t.city} ${t.starts_on}→${t.ends_on}`).join("; ")}`, `Goals: ${(S.idx.byKind.goal || []).slice(0, 8).map(g => g.name).join("; ")}`].join("\n");
}
function drawConcierge() {
  const C = S.concierge, el = $("#concierge"); if (!el) return;
  if (!C) return el.innerHTML = "";
  const evs = C.ids.map(id => S.events.find(e => e.id === id)).filter(Boolean);
  el.innerHTML = `<div class="concierge"><div class="row spread"><div><div class="eyebrow">Concierge</div><h3>${esc(C.q)}</h3></div><button class="icon" id="cClose" aria-label="Close">✕</button></div>
    ${C.ai ? `<div class="ai">${esc(C.ai).replace(/\[(e_[a-z0-9]+)\]/g, (m, id) => { const e = S.events.find(x => x.id === id); return e ? `<a href="#" data-ev="${id}">${esc(e.title)}</a>` : ""; }).replace(/\n/g, "<br>")}</div>` : `<p class="meta">${esc(C.lead)}${evs.length ? ` — ${evs.length} standouts below, full list in <b>${esc(MW.MODES[C.mode].label)}</b>.` : ". Nothing on the radar fits yet — add sources, follow artists or plan a trip in My World."}</p>`}
    <div class="c-picks">${evs.map(e => { const r = sc(e); return `<button class="c-pick" data-ev="${esc(e.id)}"><span class="ring sm" style="--p:${r.score}"><span>${r.score}</span></span><span><b>${esc(e.title)}</b><small>${esc(fmtDay(e.local_date, { weekday: "short", month: "short", day: "numeric" }))} · ${esc(e.venue_name || "")} · ${esc((city(e.city_id) || {}).name || e.locality || "")}</small><small class="why">${esc(MW.why(r))}</small></span></button>`; }).join("")}</div></div>`;
  $("#cClose").onclick = () => { S.concierge = null; drawConcierge(); };
  $$("#concierge [data-ev]").forEach(b => b.onclick = ev => { ev.preventDefault(); openEvent(b.dataset.ev); });
}

/* ---------- tabs & filters ---------- */
function drawTabs(r) {
  const n = { saved: Object.values(S.marks).filter(m => m.saved || ["interested", "attending"].includes(m.state)).length, signals: signals().length };
  const counts = {}; if (r.area === "radar") modesFor().forEach(m => { if (m !== "explore" && m !== "global") counts[m] = modeList(m).length; });
  $("#tabs").innerHTML = modesFor().map(m => `<a href="#/m/${m}/${r.view || "cards"}" class="${r.mode === m ? "on" : ""}" title="${esc(MW.MODES[m].desc)}">${esc(MW.MODES[m].label)}${counts[m] ? `<span class="n">${counts[m]}</span>` : ""}</a>`).join("")
    + `<span class="tsep"></span>` + utilFor().map(([k, l]) => `<a href="#/${k}" class="${r.area === k ? "on" : ""}">${l}${n[k] ? `<span class="n">${n[k]}</span>` : ""}</a>`).join("")
    + (S.owner ? `<a href="#/world/dna" class="world ${r.area === "world" ? "on" : ""}">✦ My World</a>` : `<a href="#/me" class="world ${r.area === "me" ? "on" : ""}">✦ Me</a>`);
  n.lists = (S.lists || []).length;
}
function drawFilters(r) {
  if (r.area !== "radar") return $("#filters").innerHTML = "";
  const f = S.f, genres = Object.keys(S.idx.genreW);
  $("#filters").innerHTML = `<div class="modehead"><div><h2>${esc(MW.MODES[r.mode].label)}</h2><p>${esc(MW.MODES[r.mode].desc)}</p></div><div class="seg">${VIEWS.map(([k, l]) => `<a href="#/m/${r.mode}/${k}" class="${r.view === k ? "on" : ""}">${l}</a>`).join("")}</div></div>
    <div class="chips">${Object.keys(CAT_COLOR).map(c => `<button class="chip ${f.cats.has(c) ? "on" : ""}" data-cat="${esc(c)}">${esc(c)}</button>`).join("")}</div>
    <input class="f" id="fq" placeholder="Artist, venue, promoter, keyword…" value="${esc(f.q)}">
    <select class="sel" id="fw">${[["", "Any time"], ["today", "Today"], ["weekend", "This weekend"], ["7", "Next 7 days"], ["30", "Next 30 days"], ["90", "Next 90 days"]].map(([v, l]) => `<option value="${v}" ${f.when === v ? "selected" : ""}>${l}</option>`).join("")}</select>
    <select class="sel" id="fg"><option value="">Any sound</option>${genres.map(g => `<option ${f.genre === g ? "selected" : ""}>${esc(g)}</option>`).join("")}</select>
    <select class="sel" id="fc" ${S.owner ? "" : 'hidden'}><option value="">Any purpose</option>${MW.CLASSES.map(c => `<option ${f.cls === c ? "selected" : ""}>${esc(c)}</option>`).join("")}</select>
    <select class="sel" id="fp"><option value="">Any price</option>${[0, 20, 40, 75, 150].map(p => `<option value="${p}" ${String(f.priceMax) === String(p) ? "selected" : ""}>${p ? "Under $" + p : "Free"}</option>`).join("")}</select>
    <label class="toggle"><input type="checkbox" id="fpass" ${f.showPassed ? "checked" : ""}> Show passed</label>
    <span class="sp"></span>${active() ? `<button class="btn sm" id="fclear">Clear</button>` : ""}`;
  const go2 = () => { renderMain(); drawTabs(route()); };
  let t; $("#fq").oninput = e => { clearTimeout(t); t = setTimeout(() => { f.q = e.target.value; go2(); }, 180); };
  $$("[data-cat]").forEach(b => b.onclick = () => { const c = b.dataset.cat; f.cats.has(c) ? f.cats.delete(c) : f.cats.add(c); b.classList.toggle("on"); go2(); });
  $("#fw").onchange = e => { f.when = e.target.value; go2(); }; $("#fg").onchange = e => { f.genre = e.target.value; go2(); }; $("#fc").onchange = e => { f.cls = e.target.value; go2(); }; $("#fp").onchange = e => { f.priceMax = e.target.value; go2(); };
  $("#fpass").onchange = e => { f.showPassed = e.target.checked; go2(); };
  if ($("#fclear")) $("#fclear").onclick = () => { resetFilters(); render(); };
}
const active = () => { const f = S.f; return f.q || f.cats.size || f.genre || f.priceMax !== "" || f.cls || f.when || f.showPassed; };

/* ---------- event card ---------- */
function card(e) {
  const r = sc(e), m = S.marks[e.id] || {}, d = new Date(e.local_date + "T12:00");
  const flags = [e.is_new ? `<span class="flag new">New</span>` : "", r.circle.length ? `<span class="flag circle">Your circle</span>` : "", r.trip ? `<span class="flag trip">On your trip</span>` : "",
    e.status === "cancelled" ? `<span class="flag bad">Cancelled</span>` : e.status === "postponed" ? `<span class="flag bad">Postponed</span>` : e.status === "unlisted" ? `<span class="flag warn">No longer listed</span>` : (e.changes || []).length ? `<span class="flag warn">Updated</span>` : "",
    e.verification === "verified" ? "" : `<span class="flag warn">Needs confirmation</span>`, (S.cityId === "all" || !e.city_id || e.city_id !== S.cityId) ? `<span class="flag">${esc((city(e.city_id) || {}).name || e.locality || "")}</span>` : ""].join("");
  const img = url(e.image_url);
  return `<article class="card ${m.state === "not_interested" || m.hidden ? "dim" : ""}" data-open="${esc(e.id)}" style="--c:${colorOf(e)}">
    <div class="art">${img ? `<img src="${esc(img)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.remove()">` : ""}<div class="ph">${esc((e.title || "?").replace(/^the\s+/i, "").slice(0, 2).toUpperCase())}</div>
      <div class="datebadge"><small>${d.toLocaleDateString(undefined, { weekday: "short" })}</small><b>${d.getDate()}</b><small>${d.toLocaleDateString(undefined, { month: "short" })}</small></div>
      <div class="ring" style="--p:${r.score}" title="Relevance ${r.score}/100 — open for the breakdown"><span>${r.score}</span></div><div class="flags">${flags}</div></div>
    <div class="body"><h3 class="title">${esc(e.title)}</h3>
      <div class="meta">${[e.local_time && !e.all_day ? fmtTime(e.local_time) : "", esc(e.venue_name), esc(price(e))].filter(Boolean).join('<span class="dot">•</span>')}</div>
      ${(e.artists || []).length ? `<div class="meta" style="color:#cfcdc6">${esc(e.artists.slice(0, 4).join(", "))}${e.artists.length > 4 ? " +" + (e.artists.length - 4) : ""}</div>` : ""}
      <div class="why">${esc(MW.why(r))}</div>
      <div class="acts"><button class="act ${m.saved ? "on" : ""}" data-save="${esc(e.id)}" title="Save to watchlist">${m.saved ? "♥ Saved" : "♡ Save"}</button>${S.multi ? `<button class="act ${m.state === "attending" ? "on" : ""}" data-st="attending:${esc(e.id)}">Going</button><button class="act ${(S.lists || []).some(l => l.items.some(i => i.event_id === e.id)) ? "on" : ""}" data-list="${esc(e.id)}" title="Add to a shared list">＋ List</button>` : `<button class="act ${m.state === "interested" ? "on" : ""}" data-st="interested:${esc(e.id)}">Interested</button><button class="act ${m.state === "attending" ? "on" : ""}" data-st="attending:${esc(e.id)}">Going</button>`}<button class="act no ${m.state === "not_interested" ? "on" : ""}" data-st="not_interested:${esc(e.id)}" title="Not for me — teaches the radar">✕</button></div></div></article>`;
}
function wire() {
  $$("[data-open]").forEach(el => el.onclick = ev => { if (ev.target.closest("button")) return; openEvent(el.dataset.open); });
  $$("[data-save]").forEach(b => b.onclick = () => { const m = S.marks[b.dataset.save] || {}; setMark(b.dataset.save, { saved: !m.saved }); });
  $$("[data-st]").forEach(b => b.onclick = () => { const [st, id] = b.dataset.st.split(/:(.+)/); const m = S.marks[id] || {}; setMark(id, { state: m.state === st ? "" : st }); });
  $$("[data-ev]").forEach(b => b.onclick = ev => { ev.preventDefault(); openEvent(b.dataset.ev); });
  $$("[data-list]").forEach(b => b.onclick = () => addToListModal(b.dataset.list));
  $$("[data-fol]").forEach(b => { if (!b.closest("#drawerIn") && !b.onclick) b.onclick = async ev => { ev.stopPropagation(); const [k, n] = b.dataset.fol.split(/\|(.+)/); await follow(k, n); }; });
}
const grid = list => `<div class="grid">${list.map(card).join("")}</div>`;
function byDay(list, empty) {
  if (!list.length) return empty;
  const g = {}; list.forEach(e => (g[e.local_date] ||= []).push(e)); const T = todayIn(tzNow());
  return Object.keys(g).sort().map(d => `<div class="day"><h3>${d === T ? "Today" : d === addDays(T, 1) ? "Tomorrow" : esc(fmtDay(d, { weekday: "long" }))}</h3><span>${esc(fmtDay(d, { month: "long", day: "numeric" }))} · ${g[d].length}</span></div>${grid(byScore(g[d]))}`).join("");
}
function emptyState(title, sub) {
  const ok = S.sources.filter(s => s.enabled && s.status === "ok").length;
  return `<div class="empty"><h3>${esc(title)}</h3><div>${sub || (S.events.length ? "Nothing matches right now — loosen a filter, switch mode or scan another city." : ok ? "Your sources ran but returned nothing for this view yet." : "No live sources yet. Connect one and the radar fills itself — every event comes from a real listing.")}</div>
    <div class="row" style="justify-content:center;margin-top:12px">${S.owner ? `<a class="btn gold" href="#/sources">Manage sources</a><a class="btn" href="#/world/connections">Connect your world</a>` : `<a class="btn gold" href="#/m/global/cards">See the Global Radar</a>`}${active() ? `<button class="btn" data-clear>Clear filters</button>` : ""}</div></div>`;
}

/* ---------- radar views (mode × view) ---------- */
const MODE_EMPTY = {
  circle: ["No one from your circle is on a lineup yet", "Sync ZENTE'S WORLD (Rolodex, bookings) and follow artists in My World — the radar matches them against every lineup and promoter."],
  industry: ["No industry signals yet", "Booking targets, promoters and venues from ZENTI BOOKING and your Rolodex light this up. Sync them in My World → Connections."],
  hidden: ["No hidden gems found yet", "Add venue and promoter calendars (ICS or official pages) in Sources — that's where the underground lives."],
  zen: ["Nothing conscious on the radar yet", "Add wellness studios, sound healers and Luma calendars as sources."],
  travel: ["No trips planned", "Add a trip in My World → Trips (or detect them from Google Calendar) and every event there during your dates shows up here."]
};
function vMode(r) {
  const list = modeList(r.mode);
  if (r.view === "month") return vMonth(list);
  if (r.view === "week") return vWeek(list);
  if (r.view === "map") return `<div id="map"></div><div class="meta" style="margin-top:8px" id="mapNote"></div>`;
  if (r.mode === "travel") return vTravel(list);
  if (!list.length) return emptyState(...(MODE_EMPTY[r.mode] || ["Your radar is quiet"]));
  if (r.mode === "explore") return byDay(list.slice(0, 300), "");
  return grid(list.slice(0, 90));
}
function vMonth(list) {
  const T = todayIn(tzNow()); S.monthCur ||= T.slice(0, 7);
  const [y, mo] = S.monthCur.split("-").map(Number), first = new Date(y, mo - 1, 1), start = addDays(ymd(first), -((first.getDay() + 6) % 7));
  const by = {}; list.forEach(e => (by[e.local_date] ||= []).push(e));
  let cells = ""; for (let i = 0; i < 42; i++) { const d = addDays(start, i), evs = byScore(by[d] || []), out = Number(d.slice(5, 7)) !== mo;
    if (i === 35 && out) break;
    cells += `<div class="cell ${out ? "out" : ""} ${d === T ? "today" : ""}"><div class="d">${Number(d.slice(8))}</div>${evs.slice(0, 4).map(e => `<div class="ev" style="--c:${colorOf(e)}" data-ev="${esc(e.id)}" title="${esc(e.title)} · ${sc(e).score}%">${e.local_time ? `<b>${fmtTime(e.local_time)}</b> ` : ""}${esc(e.title)}</div>`).join("")}${evs.length > 4 ? `<div class="more" data-day="${d}">+${evs.length - 4} more</div>` : ""}</div>`; }
  return `<div class="cal-head"><button class="icon" data-mnav="-1" aria-label="Previous month">‹</button><h2>${first.toLocaleDateString(undefined, { month: "long", year: "numeric" })}</h2><button class="btn sm" data-mnav="0">Today</button><button class="icon" data-mnav="1" aria-label="Next month">›</button></div>
    <div class="month">${["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map(d => `<div class="dow">${d}</div>`).join("")}${cells}</div>${legend()}`;
}
const legend = () => `<div class="row" style="margin-top:12px;gap:14px">${Object.entries(CAT_COLOR).map(([k, c]) => `<span class="meta" style="font-size:12px"><span style="display:inline-block;width:8px;height:8px;border-radius:2px;background:${c};margin-right:5px"></span>${esc(k)}</span>`).join("")}</div>`;
function vWeek(list) {
  const T = todayIn(tzNow()); S.weekCur ||= addDays(T, -((dow(T) + 6) % 7));
  const by = {}; list.forEach(e => (by[e.local_date] ||= []).push(e));
  const cols = [...Array(7)].map((_, i) => { const d = addDays(S.weekCur, i); return `<div class="col ${d === T ? "today" : ""}"><h4>${fmtDay(d, { weekday: "short" })}<b>${Number(d.slice(8))}</b></h4>${byDate(by[d] || []).map(e => `<div class="wev" style="--c:${colorOf(e)}" data-ev="${esc(e.id)}">${esc(e.title)}<small>${[fmtTime(e.local_time), e.venue_name].filter(Boolean).map(esc).join(" · ")}</small><small style="color:var(--gold2)">${sc(e).score}% match</small></div>`).join("") || `<div class="meta" style="font-size:12px">—</div>`}</div>`; }).join("");
  return `<div class="cal-head"><button class="icon" data-wnav="-7" aria-label="Previous week">‹</button><h2>Week of ${fmtDay(S.weekCur, { month: "long", day: "numeric" })}</h2><button class="btn sm" data-wnav="0">This week</button><button class="icon" data-wnav="7" aria-label="Next week">›</button></div><div class="week">${cols}</div>`;
}
let map = null;
function drawMap(list) {
  if (!window.L) return setTimeout(() => drawMap(list), 150);
  const c = curCity(), pts0 = list.filter(e => e.lat != null && e.lng != null);
  if (map) { map.remove(); map = null; }
  map = L.map("map").setView(c ? [c.lat, c.lng] : [33, -90], c ? 11 : 3);
  L.tileLayer("https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png", { attribution: '&copy; OpenStreetMap &copy; CARTO', subdomains: "abcd", maxZoom: 19 }).addTo(map);
  const groups = {}; pts0.forEach(e => { const k = e.lat.toFixed(4) + "," + e.lng.toFixed(4); (groups[k] ||= []).push(e); });
  const icon = L.divIcon({ className: "", html: '<div class="pin"></div>', iconSize: [14, 14] }), pts = [];
  Object.values(groups).forEach(g => { const e0 = g[0]; pts.push([e0.lat, e0.lng]);
    L.marker([e0.lat, e0.lng], { icon }).addTo(map).bindPopup(`<b>${esc(e0.venue_name || "Venue")}</b><br>${byDate(g).slice(0, 8).map(e => `<a href="#" data-ev="${esc(e.id)}">${esc(fmtDay(e.local_date, { month: "short", day: "numeric" }))} · ${esc(e.title)} · ${sc(e).score}%</a>`).join("<br>")}`); });
  map.on("popupopen", () => $$(".leaflet-popup [data-ev]").forEach(a => a.onclick = ev => { ev.preventDefault(); openEvent(a.dataset.ev); }));
  if (pts.length > 1 && (S.cityId === "all" || route().mode === "global" || route().mode === "travel")) map.fitBounds(pts, { padding: [30, 30] });
  $("#mapNote").textContent = `${pts0.length} of ${list.length} events have map coordinates from their source.`;
}
function travelPlaces() {
  const home = S.prefs.homeCity, T = todayIn(tzNow()), by = {};
  S.events.filter(e => e.local_date >= T && e.city_id !== home && e.status !== "cancelled" && !(S.marks[e.id] || {}).hidden && (S.marks[e.id] || {}).state !== "not_interested").forEach(e => {
    const r = sc(e); const s = r.score + ((e.categories || []).includes("Festivals") || (e.categories || []).includes("Worth Traveling For") ? 12 : 0) + r.circle.length * 6 + r.follows.length * 8;
    if (s < 55) return; const k = (city(e.city_id) || {}).name || e.locality || "Elsewhere"; (by[k] ||= []).push({ e, s }); });
  return Object.entries(by).map(([k, l]) => ({ city: k, total: l.reduce((a, x) => a + x.s, 0), list: l.sort((a, b) => b.s - a.s), top: l.sort((a, b) => b.s - a.s)[0].e })).sort((a, b) => b.total - a.total);
}
function vTravel(list) {
  const trips = S.idx.trips.filter(t => t.ends_on >= todayIn(tzNow())), places = travelPlaces();
  const tripHtml = trips.map(t => { const l = list.filter(e => sc(e).trip === t); return `<div class="day"><h3>${esc(t.city)}</h3><span>${esc(fmtDay(t.starts_on, { month: "short", day: "numeric" }))} → ${esc(fmtDay(t.ends_on, { month: "short", day: "numeric" }))}${t.purpose ? " · " + esc(t.purpose) : ""} · ${l.length} on the radar</span></div>${l.length ? grid(l.slice(0, 12)) : `<div class="empty" style="padding:24px">Nothing listed there for those dates yet — <a href="#/sources">add sources for ${esc(t.city)}</a>.</div>`}`; }).join("");
  return (trips.length ? `<div class="meta" style="margin-bottom:4px">Your trips — <a href="#/world/trips">manage trips</a></div>` + tripHtml : emptyState(...MODE_EMPTY.travel))
    + (places.length ? `<div class="panel" style="margin-top:28px"><h3>Where your world says to go next</h3><p class="sub">Destinations ranked by the experiences waiting there for you.</p>${places.slice(0, 8).map(p => `<div class="env"><span><b>${esc(p.city)}</b> <span class="meta">${p.list.length} strong match${p.list.length > 1 ? "es" : ""}</span><br><span class="meta">${p.list.slice(0, 3).map(x => `<a href="#" data-ev="${esc(x.e.id)}">${esc(x.e.title)}</a> (${esc(fmtDay(x.e.local_date, { month: "short", day: "numeric" }))})`).join(" · ")}</span></span><span class="st ok">${Math.round(p.total / p.list.length)}% avg</span></div>`).join("")}</div>` : "");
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
const KIND_LABEL = { ticketmaster: "Ticketmaster API", seatgeek: "SeatGeek API", bandsintown: "Bandsintown API", ics: "Calendar feed (.ics)", jsonld: "Official page (schema.org)", eventbrite: "Eventbrite organizer", partner: "Platform", manual: "Manual" };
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

/* ---------- render ---------- */
function renderMain() {
  const r = route();
  if (r.area === "world") { $("#main").innerHTML = window.ZRWorld ? window.ZRWorld.view(r) : ""; window.ZRWorld && window.ZRWorld.wire(r); wire(); return; }
  if (!S.owner && ["world", "sources", "signals"].includes(r.area)) { location.hash = "#/m/foryou/cards"; return; }
  if (!S.owner && r.area === "radar" && OWNER_ONLY_MODES.includes(r.mode)) { location.hash = "#/m/foryou/" + r.view; return; }
  if (r.area === "me") { $("#main").innerHTML = vMe(); wire(); wireMe(); return; }
  if (r.area === "lists") { $("#main").innerHTML = vLists(); wire(); wireLists(); return; }
  const V = { saved: vSaved, signals: vSignals, sources: vSources };
  $("#main").innerHTML = r.area === "radar" ? vMode(r) : V[r.area]();
  wire(); wireView(r);
  if (r.area === "radar" && r.view === "map") drawMap(modeList(r.mode)); else if (map) { map.remove(); map = null; }
}
function render() { if (!S.ready) return; const ft = document.querySelector(".foot span"); if (ft && !S.owner) ft.textContent = "ZEN RADAR · events from official event sites"; const r = route(); drawCities(); drawHero(); drawTabs(r); drawFilters(r); drawConcierge(); renderMain(); const run = S.runs[0]; $("#footStatus").textContent = run ? "Sources refreshed " + ago(run.finished_at || run.started_at) : ""; }
function wireView(r) {
  $$("[data-clear]").forEach(b => b.onclick = () => { resetFilters(); render(); });
  $$("[data-mnav]").forEach(b => b.onclick = () => { const n = +b.dataset.mnav; if (!n) S.monthCur = todayIn(tzNow()).slice(0, 7); else { const [y, m] = S.monthCur.split("-").map(Number); S.monthCur = ymd(new Date(y, m - 1 + n, 1)).slice(0, 7); } renderMain(); });
  $$("[data-day]").forEach(b => b.onclick = () => { S.f.from = S.f.to = b.dataset.day; S.f.when = ""; location.hash = `#/m/${r.mode}/cards`; });
  $$("[data-wnav]").forEach(b => b.onclick = () => { const n = +b.dataset.wnav; S.weekCur = n ? addDays(S.weekCur, n) : ""; renderMain(); });
  if ($("#addSrc")) $("#addSrc").onclick = () => sourceModal();
  if ($("#runAll")) $("#runAll").onclick = () => refresh();
  $$("[data-sedit]").forEach(b => b.onclick = () => sourceModal(S.sources.find(s => s.id === b.dataset.sedit)));
  $$("[data-srun]").forEach(b => b.onclick = () => refresh({ sourceId: b.dataset.srun }));
  $$("[data-sen]").forEach(i => i.onchange = async () => { const s = S.sources.find(x => x.id === i.dataset.sen); s.enabled = i.checked; await sb.from("zr_sources").update({ enabled: s.enabled }).eq("id", s.id); renderMain(); });
}

/* ---------- event detail with explainable score ---------- */
function openEvent(id) {
  const e = S.events.find(x => x.id === id); if (!e) return;
  const r = sc(e), m = S.marks[e.id] || {}, sugg = MW.suggestClasses(e, S.idx, r), mine = m.classes || [], c = city(e.city_id);
  const when = `${fmtDay(e.local_date)}${e.local_time && !e.all_day ? " · " + fmtTime(e.local_time) : ""}${e.ends_at ? " – " + new Date(e.ends_at).toLocaleString(undefined, { timeZone: c ? c.tz : undefined, ...(e.ends_at.slice(0, 10) > e.local_date ? { weekday: "short" } : {}), hour: "numeric", minute: "2-digit" }) : ""}`;
  const ppl = (list, kind) => (list || []).map(n => { const x = ent(kind, n) || S.W.entities.find(z => z.norm === MW.norm(n)); const tag = x && x.relation && !["follow", "favorite"].includes(x.relation) ? `<span class="rel">${esc(MW.RELATIONS[x.relation] || x.relation)}</span>` : "";
    return `<span class="person">${esc(n)}${tag}<button data-fol="${kind}|${esc(n)}" class="${isFollowing(kind, n) ? "on" : ""}">${isFollowing(kind, n) ? "Following" : "Follow"}</button></span>`; }).join("");
  const similar = S.events.filter(x => x.id !== e.id && x.local_date >= todayIn(tzNow()) && ((x.artists || []).some(a => (e.artists || []).includes(a)) || (x.venue_name && x.venue_name === e.venue_name) || (x.genres || []).some(g => (e.genres || []).includes(g)) && x.city_id === e.city_id)).sort((a, b) => sc(b).score - sc(a).score).slice(0, 4);
  const img = url(e.image_url), tix = url(e.ticket_url), page = url(e.event_url);
  const maxPts = Math.max(...r.contributions.map(x => Math.abs(x.pts)), 1);
  $("#drawerIn").innerHTML = `<div class="dhero ${img ? "" : "noimg"}">${img ? `<img src="${esc(img)}" alt="" referrerpolicy="no-referrer" onerror="this.remove()">` : ""}<button class="icon dclose" id="dClose" aria-label="Close">✕</button></div>
  <div class="dbody"><div class="row" style="margin-bottom:6px">${(e.categories || []).map(k => `<span class="flag" style="color:${CAT_COLOR[k]}">${esc(k)}</span>`).join("")}${(e.genres || []).map(g => `<span class="flag">${esc(g)}</span>`).join("")}</div>
  <h2>${esc(e.title)}</h2>
  <dl class="kv"><dt>When</dt><dd>${esc(when)}</dd><dt>Where</dt><dd>${esc(e.venue_name || "TBA")}${e.venue_address ? `<br><span class="meta">${esc(e.venue_address)}</span>` : ""}${e.lat != null ? `<br><a class="meta" target="_blank" rel="noopener" href="https://www.google.com/maps/search/?api=1&query=${e.lat},${e.lng}">Open in Maps ↗</a>` : ""}</dd>
    <dt>City</dt><dd>${esc(c ? c.name : e.locality || "—")}</dd><dt>Tickets</dt><dd>${esc(price(e) || "Price not listed")}${e.on_sale_at ? `<br><span class="meta">On sale ${esc(new Date(e.on_sale_at).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" }))}</span>` : ""}</dd></dl>
  <div class="row">${tix ? `<a class="btn solid" href="${esc(tix)}" target="_blank" rel="noopener">Tickets ↗</a>` : ""}${page && page !== tix ? `<a class="btn" href="${esc(page)}" target="_blank" rel="noopener">Official page ↗</a>` : ""}</div>
  <div class="sec explain"><h4>Why it matches your world <span class="big">${r.score}</span></h4>
    ${r.contributions.map(x => `<div class="contrib"><span class="lbl"><i style="background:${TYPE_COLOR[x.type] || "#888"}"></i>${esc(x.label)}</span><span class="bar"><span style="width:${Math.round(Math.abs(x.pts) / maxPts * 100)}%;background:${x.pts < 0 ? "var(--bad)" : TYPE_COLOR[x.type] || "var(--gold)"}"></span></span><b class="${x.pts < 0 ? "neg" : ""}">${x.pts > 0 ? "+" : ""}${x.pts}</b></div>`).join("")}
    <div class="fb"><span class="meta">Teach the radar:</span>${[["more", "More like this"], ["less", "Less like this"], ["not_my_sound", "Not my sound"], ["too_far", "Too far"], ["too_pricey", "Too pricey"]].map(([k, l]) => `<button class="chip" data-fb="${k}">${l}</button>`).join("")}</div></div>
  <div class="verify ${e.verification === "verified" ? "ok" : "warn"}" style="margin-top:16px"><span>${e.verification === "verified" ? "✓" : "!"}</span><div><b>${e.verification === "verified" ? "Verified from an official source" : "Needs confirmation"}</b>
    <span class="meta">${e.last_verified_at ? "Last verified " + ago(e.last_verified_at) : "Not yet confirmed by an official listing"} · first seen ${ago(e.first_seen_at)}</span>
    <div class="srcs">${(e.sources || []).map(s => `${esc(s.name)}${url(s.url) ? ` · <a href="${esc(s.url)}" target="_blank" rel="noopener">source ↗</a>` : ""} <span class="meta">(seen ${ago(s.seen_at)}${s.miss ? `, missing from last ${s.miss} scan${s.miss > 1 ? "s" : ""}` : ""})</span>`).join("<br>")}</div>
    ${e.status !== "scheduled" ? `<div class="changes">Status: ${esc(e.status)}${e.status === "unlisted" ? " — the source stopped listing it; check before you go." : ""}</div>` : ""}
    ${(e.changes || []).slice(-4).map(x => `<div class="changes">${esc(ago(x.at))}: ${esc(x.field.replace("_", " "))} ${esc(String(x.from).slice(0, 40))} → ${esc(String(x.to).slice(0, 40))}</div>`).join("")}</div></div>
  <div class="sec"><h4>Your move</h4><div class="acts">${[["interested", "Interested"], ["attending", "Going"], ["not_interested", "Not for me"]].map(([k, l]) => `<button class="act ${m.state === k ? "on" : ""}" data-dst="${k}">${l}</button>`).join("")}<button class="act ${m.saved ? "on" : ""}" data-dsave>${m.saved ? "♥ Saved" : "♡ Save"}</button><button class="act ${m.hidden ? "on" : ""}" data-dhide title="Hide from recommendations">Hide</button></div></div>
  ${!S.owner ? "" : `<div class="sec"><h4>Why I'd go</h4><div class="people">${MW.CLASSES.map(k => `<button class="chip ${mine.includes(k) ? "on" : ""}" data-cls="${esc(k)}" style="${!mine.length && sugg.includes(k) ? "border-style:dashed;color:var(--gold2)" : ""}">${esc(k)}</button>`).join("")}</div><div class="meta" style="font-size:12px;margin-top:6px">${mine.length ? "Your classification." : "Dashed = suggested from your world. Tap to set your own."}</div></div>`}
  ${(e.artists || []).length ? `<div class="sec"><h4>Artists</h4><div class="people">${ppl(e.artists, "artist")}</div></div>` : ""}
  <div class="sec"><h4>Venue & organizers</h4><div class="people">${e.venue_name ? ppl([e.venue_name], "venue") : ""}${ppl(e.organizers, "promoter")}</div></div>
  ${e.description ? `<div class="sec"><h4>About</h4><div class="desc">${esc(e.description)}</div></div>` : ""}
  <div class="sec"><h4>Take it further</h4><div class="row"><a class="btn" target="_blank" rel="noopener" href="${esc(gcalLink(e))}">Google Calendar ↗</a><button class="btn" data-ics>Download .ics</button>${S.multi ? `<button class="btn gold" data-dlist>＋ Add to a list</button>` : ""}${S.owner ? `<button class="btn ${S.multi ? "" : "gold"}" data-zw>${m.agenda_id ? "✓ In ZENTE'S WORLD" : "Add to ZENTE'S WORLD"}</button>` : ""}</div>
    <textarea class="f" id="dNote" placeholder="Private note — who to meet, set times, travel ideas…" style="width:100%;margin-top:10px;min-height:70px">${esc(m.note || "")}</textarea></div>
  ${similar.length ? `<div class="sec"><h4>More like this</h4>${similar.map(x => `<div class="env" style="cursor:pointer" data-ev="${esc(x.id)}"><span>${esc(x.title)}<br><span class="meta">${esc(fmtDay(x.local_date, { weekday: "short", month: "short", day: "numeric" }))} · ${esc(x.venue_name)}</span></span><span class="st ok">${sc(x).score}%</span></div>`).join("")}</div>` : ""}
  </div>`;
  $("#drawer").classList.add("show"); $("#scrim").classList.add("show"); $("#drawer").setAttribute("aria-hidden", "false"); $("#drawer").scrollTop = 0;
  const re = () => setTimeout(() => openEvent(id), 0);
  $("#dClose").onclick = closeDrawer;
  $$("#drawerIn [data-dst]").forEach(b => b.onclick = () => { setMark(id, { state: m.state === b.dataset.dst ? "" : b.dataset.dst }); re(); });
  $("#drawerIn [data-dsave]").onclick = () => { setMark(id, { saved: !m.saved }); re(); };
  $("#drawerIn [data-dhide]").onclick = () => { setMark(id, { hidden: !m.hidden }); re(); };
  $$("#drawerIn [data-fb]").forEach(b => b.onclick = async () => { b.classList.add("on"); await feedback(id, b.dataset.fb); render(); });
  $$("#drawerIn [data-cls]").forEach(b => b.onclick = () => { const k = b.dataset.cls, cur = new Set(mine); cur.has(k) ? cur.delete(k) : cur.add(k); setMark(id, { classes: [...cur] }); re(); });
  $$("#drawerIn [data-fol]").forEach(b => b.onclick = async () => { const [k, n] = b.dataset.fol.split(/\|(.+)/); await follow(k, n); re(); });
  $$("#drawerIn [data-ev]").forEach(b => b.onclick = () => openEvent(b.dataset.ev));
  $("#drawerIn [data-ics]").onclick = () => downloadIcs(e);
  if ($("#drawerIn [data-zw]")) $("#drawerIn [data-zw]").onclick = () => zwModal(e);
  if ($("#drawerIn [data-dlist]")) $("#drawerIn [data-dlist]").onclick = () => addToListModal(e.id);
  $("#dNote").onchange = ev => setMark(id, { note: ev.target.value });
}
window.ZR.openEvent = id => openEvent(id);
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
    <label>Why</label><select class="sel" id="zwW">${["", ...MW.CLASSES].map(k => `<option ${(m.classes || [])[0] === k ? "selected" : ""}>${esc(k)}</option>`).join("")}</select>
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
  if (!S.owner) { try { const j = await api("/api/city", { name: r.name, region: r.admin1 || "", country: r.country || "", lat: r.latitude, lng: r.longitude, tz: r.timezone || "UTC" }); closeModal(); await load(); setCity(j.id); toast(`${r.name} is on the radar — events arrive in a minute`); } catch (e) { toast(e.message); } return; }
  let id = MW.norm(r.name).replace(/ /g, "-"); if (S.cities.some(c => c.id === id)) id += "-" + MW.norm(r.country_code || r.country || "x").replace(/ /g, "");
  const row = { id, name: r.name, region: r.admin1 || "", country: r.country || "", lat: r.latitude, lng: r.longitude, tz: r.timezone || "UTC", followed: true, sort: 100 + S.cities.length };
  const { error } = await sb.from("zr_cities").insert(row); if (error) return toast(error.message);
  await sb.from("zr_sources").insert([{ city_id: id, name: "Ticketmaster · " + r.name, kind: "ticketmaster", official: true, enabled: true, status: "idle", config: { radius_miles: 30 } }, { city_id: id, name: "SeatGeek · " + r.name, kind: "seatgeek", official: true, enabled: true, status: "idle", config: { radius_miles: 30 } }]);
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



/* ---------- shared lists UI ---------- */
function vLists() {
  const r = route();
  if (!S.multi) return emptyState("Shared lists are almost here", "They switch on with the public version of ZEN RADAR.");
  if (r.p) return vList(r.p);
  const L = S.lists || [];
  return `<div class="row spread" style="margin-bottom:14px"><div><h2 class="vt">Lists</h2><p class="meta">Plan nights out with your crew — share a link, everyone adds and votes.</p></div><button class="btn gold" id="newList">＋ New list</button></div>
    ${L.length ? `<div class="lists">${L.map(l => { const evs = l.items.map(i => S.events.find(e => e.id === i.event_id)).filter(Boolean); const img = evs.map(e => url(e.image_url)).find(Boolean);
      return `<a class="listcard" href="#/lists/${l.id}">${img ? `<img src="${esc(img)}" alt="" referrerpolicy="no-referrer" onerror="this.remove()">` : ""}<div><span class="emo">${esc(l.emoji || "✦")}</span><b>${esc(l.title)}</b><small>${evs.length} event${evs.length === 1 ? "" : "s"} · ${l.members.length + 1} ${l.members.length ? "people" : "person"}${l.city_id ? " · " + esc((city(l.city_id) || {}).name || "") : ""}</small></div></a>`; }).join("")}</div>`
      : `<div class="empty"><h3>No lists yet</h3><div>Make one for this weekend, a trip, or a festival — then send the link to your friends.</div><div class="row" style="justify-content:center;margin-top:12px"><button class="btn gold" data-newlist>＋ New list</button></div></div>`}`;
}
function vList(id) {
  const l = (S.lists || []).find(x => x.id === id); if (!l) return emptyState("List not found", "It may have been deleted, or you're not a member.");
  const items = l.items.map(i => ({ i, e: S.events.find(e => e.id === i.event_id) })).filter(x => x.e).sort((a, b) => (b.i.votes || []).length - (a.i.votes || []).length || a.e.starts_at.localeCompare(b.e.starts_at));
  const mine = l.owner_id === S.user.id, link = location.origin + "/?join=" + l.share_code;
  return `<div class="row spread" style="margin-bottom:14px"><div><a class="meta" href="#/lists">← Lists</a><h2 class="vt">${esc(l.emoji || "✦")} ${esc(l.title)}</h2><p class="meta">${[who(l.owner_id), ...l.members.filter(m => m.user_id !== l.owner_id).map(m => who(m.user_id))].map(esc).join(" · ")}</p></div>
    <div class="row">${l.visibility === "link" ? `<button class="btn gold" id="shareList">Share invite link</button>` : ""}${mine ? `<button class="btn" id="delList">Delete</button>` : `<button class="btn" id="leaveList">Leave</button>`}</div></div>
    ${items.length ? `<div class="litems">${items.map(({ i, e }) => { const v = i.votes || [], me = v.includes(S.user.id);
      return `<div class="litem"><div class="li-main" data-ev="${esc(e.id)}"><div class="datebadge sm"><small>${new Date(e.local_date + "T12:00").toLocaleDateString(undefined, { weekday: "short" })}</small><b>${Number(e.local_date.slice(8))}</b><small>${new Date(e.local_date + "T12:00").toLocaleDateString(undefined, { month: "short" })}</small></div><div><b>${esc(e.title)}</b><small>${esc([fmtTime(e.local_time), e.venue_name, (city(e.city_id) || {}).name, price(e)].filter(Boolean).join(" · "))}</small><small class="by">added by ${esc(who(i.added_by))}</small></div></div>
        <div class="row"><button class="vote ${me ? "on" : ""}" data-vote="${esc(e.id)}">▲ ${v.length}</button><button class="icon sm" data-unlist="${esc(e.id)}" title="Remove">✕</button></div></div>`; }).join("")}</div>`
      : `<div class="empty"><h3>Empty list</h3><div>Tap <b>＋ List</b> on any event to add it here.</div></div>`}
    <input type="hidden" id="shareLink" value="${esc(link)}">`;
}
function wireLists() {
  $$("#newList,[data-newlist]").forEach(b => b.onclick = () => newListModal());
  const r = route(), l = r.p && (S.lists || []).find(x => x.id === r.p);
  if ($("#shareList")) $("#shareList").onclick = async () => { const link = $("#shareLink").value;
    if (navigator.share) { try { await navigator.share({ title: l.title + " · ZEN RADAR", text: "Join my list on ZEN RADAR", url: link }); return; } catch (_) {} }
    try { await navigator.clipboard.writeText(link); toast("Invite link copied"); } catch (_) { prompt("Copy this invite link", link); } };
  if ($("#delList")) $("#delList").onclick = async () => { if (!confirm(`Delete “${l.title}” for everyone? This can't be undone.`)) return; await sb.from("zr_lists").delete().eq("id", l.id); await loadLists(); location.hash = "#/lists"; };
  if ($("#leaveList")) $("#leaveList").onclick = async () => { await sb.from("zr_list_members").delete().eq("list_id", l.id).eq("user_id", S.user.id); await loadLists(); location.hash = "#/lists"; };
  $$("[data-vote]").forEach(b => b.onclick = async () => { const { error } = await sb.rpc("zr_vote", { l: l.id, e: b.dataset.vote }); if (error) return toast(error.message); await loadLists(); renderMain(); });
  $$("[data-unlist]").forEach(b => b.onclick = async () => { await sb.from("zr_list_items").delete().eq("list_id", l.id).eq("event_id", b.dataset.unlist); await loadLists(); renderMain(); });
}
function newListModal(addEventId) {
  modal(`<h3>New list</h3><label>Name</label><input class="f" id="lt" placeholder="Austin this weekend, Miami Music Week, Tulum trip…">
    <div class="g2"><div><label>Emoji</label><input class="f" id="le" value="✦" maxlength="4"></div><div><label>City</label><select class="sel" id="lc"><option value="">Any</option>${S.cities.map(c => `<option value="${esc(c.id)}" ${S.cityId === c.id ? "selected" : ""}>${esc(c.name)}</option>`).join("")}</select></div></div>
    <label class="toggle" style="margin-top:12px"><input type="checkbox" id="lv" checked> Anyone with the invite link can join</label>
    <div class="foot"><button class="btn" data-x>Cancel</button><button class="btn solid" id="lgo2">Create</button></div>`, () => {
    $("#lgo2").onclick = async () => { const title = $("#lt").value.trim(); if (!title) return toast("Give it a name");
      const { data, error } = await sb.from("zr_lists").insert({ title, emoji: $("#le").value.trim() || "✦", city_id: $("#lc").value || null, visibility: $("#lv").checked ? "link" : "private" }).select().single();
      if (error) return toast(error.message);
      if (addEventId) await sb.from("zr_list_items").insert({ list_id: data.id, event_id: addEventId });
      closeModal(); await loadLists(); toast(addEventId ? `Added to “${title}”` : "List created"); location.hash = "#/lists/" + data.id; };
  });
}
function addToListModal(eventId) {
  if (!S.multi) return toast("Lists switch on with the public version");
  const L = S.lists || [];
  modal(`<h3>Add to a list</h3>${L.map(l => { const has = l.items.some(i => i.event_id === eventId); return `<button class="env pick" data-addl="${l.id}" ${has ? "disabled" : ""}><span>${esc(l.emoji || "✦")} <b>${esc(l.title)}</b> <span class="meta">${l.items.length} events</span></span><span class="st ${has ? "ok" : ""}">${has ? "added" : "add"}</span></button>`; }).join("") || `<p class="meta">No lists yet.</p>`}
    <div class="foot"><button class="btn" data-x>Close</button><button class="btn solid" id="nl">＋ New list</button></div>`, () => {
    $$("[data-addl]").forEach(b => b.onclick = async () => { const { error } = await sb.from("zr_list_items").insert({ list_id: b.dataset.addl, event_id: eventId }); if (error) return toast(error.message); await loadLists(); closeModal(); toast("Added to list"); renderMain(); });
    $("#nl").onclick = () => newListModal(eventId);
  });
}
async function joinFromLink(code) {
  const { data, error } = await sb.rpc("zr_join_list", { code });
  if (error) return toast("Couldn't join: " + error.message);
  await loadLists(); toast("You joined the list ✦"); location.hash = "#/lists/" + data;
}

/* ---------- my profile (everyone except the owner, who has MY WORLD) ---------- */
function vMe() {
  const P = S.prefs, sl = (grp, k, v) => `<div class="slider"><span>${esc(k)}</span><input type="range" min="0" max="5" step="1" value="${v}" data-pref="${grp}|${esc(k)}"><b>${v}</b></div>`;
  return `<div class="cols2"><div class="panel"><h3>${esc((S.profile && S.profile.display_name) || "Your radar")}</h3><p class="sub">${esc((S.user && S.user.email) || "")}</p>
      <label class="meta">Home city</label><select class="sel" id="homeCity" style="width:100%;margin:4px 0 12px">${S.cities.map(c => `<option value="${esc(c.id)}" ${P.homeCity === c.id ? "selected" : ""}>${esc(c.name)}</option>`).join("")}</select>
      <label class="meta">Artists & venues you follow</label><div class="people" style="margin:6px 0 12px">${S.W.entities.map(e => `<span class="person">${esc(e.name)}<button class="on" data-fol="${esc(e.kind)}|${esc(e.name)}">Following</button></span>`).join("") || `<span class="meta">Follow artists and venues from any event.</span>`}</div>
      <button class="btn" id="signOut">Sign out</button></div>
    <div><div class="panel"><h3>Your vibe</h3>${Object.entries(P.weights).map(([k, v]) => sl("weights", k, v)).join("")}</div><div class="panel"><h3>Your sound</h3>${Object.entries(P.genres).map(([k, v]) => sl("genres", k, v)).join("")}</div></div></div>`;
}
function wireMe() {
  $$("[data-pref]").forEach(i => i.oninput = () => { const [g, k] = i.dataset.pref.split("|"); S.prefs[g][k] = +i.value; i.nextElementSibling.textContent = i.value; clearTimeout(i._t); i._t = setTimeout(savePrefs, 400); });
  if ($("#homeCity")) $("#homeCity").onchange = e => { S.prefs.homeCity = e.target.value; savePrefs(); };
  if ($("#signOut")) $("#signOut").onclick = async () => { await sb.auth.signOut(); location.href = "/"; };
}
const VIBES = [["Underground Electronic", "Underground & club nights"], ["Festivals", "Festivals"], ["Concerts", "Concerts"], ["Immersive Art", "Immersive art"], ["Wellness & Conscious", "Wellness & conscious"], ["Art & Culture", "Art & culture"], ["Pop-ups & Secret", "Pop-ups & secret parties"], ["Creative Community", "Creative community"], ["Nightlife & Openings", "New spots & nightlife"], ["Tech & AI", "Tech & AI"]];
function onboard() {
  const pick = new Set(["Underground Electronic", "Festivals", "Immersive Art"]), sounds = new Set();
  modal(`<h3>Tune your radar</h3><p class="meta">Two taps and it starts ranking for you. Change it anytime.</p>
    <label>Your city</label><select class="sel" id="oc">${S.cities.map(c => `<option value="${esc(c.id)}" ${S.cityId === c.id ? "selected" : ""}>${esc(c.name)}</option>`).join("")}</select>
    <label>What do you love?</label><div class="people">${VIBES.map(([k, l]) => `<button class="chip ${pick.has(k) ? "on" : ""}" data-v="${esc(k)}">${esc(l)}</button>`).join("")}</div>
    <label>Your sound</label><div class="people">${Object.keys(MW.DEFAULT_PROFILE.genres).concat(["Hip-Hop", "Indie", "Jazz", "Latin"]).map(g => `<button class="chip" data-g="${esc(g)}">${esc(g)}</button>`).join("")}</div>
    <div class="foot"><button class="btn solid" id="ogo">Start exploring</button></div>`, () => {
    $$("[data-v]").forEach(b => b.onclick = () => { const k = b.dataset.v; pick.has(k) ? pick.delete(k) : pick.add(k); b.classList.toggle("on"); });
    $$("[data-g]").forEach(b => b.onclick = () => { const k = b.dataset.g; sounds.has(k) ? sounds.delete(k) : sounds.add(k); b.classList.toggle("on"); });
    $("#ogo").onclick = async () => {
      Object.keys(S.prefs.weights).forEach(k => S.prefs.weights[k] = pick.has(k) ? 5 : 2);
      Object.keys(S.prefs.genres).forEach(k => S.prefs.genres[k] = sounds.size ? (sounds.has(k) ? 5 : 1) : S.prefs.genres[k]); sounds.forEach(g => S.prefs.genres[g] = 5);
      S.prefs.homeCity = $("#oc").value; S.cityId = S.prefs.homeCity; localStorage.setItem("zrCity", S.cityId);
      await sb.from("zr_profiles").update({ prefs: S.prefs, home_city: S.prefs.homeCity, onboarded: true }).eq("id", S.user.id);
      if (S.profile) S.profile.onboarded = true; closeModal(); reindex(); render(); if (globe && curCity()) globe.focus(curCity());
    };
  });
}

/* ---------- boot ---------- */
async function boot() {
  try { await load(); }
  catch (e) { $("#main").innerHTML = `<div class="empty"><h3>The radar isn't wired up yet</h3><div>${/zr_|relation|does not exist|schema cache/i.test(e.message || "") ? "The ZEN RADAR tables haven't been created in the database yet." : esc(e.message || e)}</div></div>`; return; }
  globe = window.ZRGlobe ? window.ZRGlobe($("#globe")) : null;
  document.body.classList.toggle("is-owner", !!S.owner);
  const me = document.querySelector('a.icon[href="#/world/dna"]'); if (me && !S.owner) { me.href = "#/me"; me.title = "Your profile"; }
  if (!location.hash || location.hash === "#") history.replaceState(null, "", location.pathname + location.search + "#/m/foryou/cards");
  drawAsk(); render(); if (globe && curCity()) globe.focus(curCity());
  $("#askForm").onsubmit = ev => { ev.preventDefault(); const v = $("#askIn").value.trim(); if (v) ask(v); };
  $("#refreshBtn").onclick = () => refresh({ cityId: S.cityId === "all" ? undefined : S.cityId });
  $("#addBtn").onclick = () => addModal(); $("#searchBtn").onclick = () => { const q = $("#fq"); if (q) q.focus(); else location.hash = "#/m/explore/cards"; };
  const qs = new URLSearchParams(location.search);
  // Spotify OAuth return
  if (qs.get("code") && /^sp\./.test(qs.get("state") || "")) {
    history.replaceState(null, "", location.pathname + "#/world/connections");
    try { const j = await api("/api/connect/spotify", { action: "exchange", code: qs.get("code"), state: qs.get("state") }); if (j.error) throw new Error(j.detail || j.error); toast("Spotify connected — syncing your listening…"); window.ZRWorld && window.ZRWorld.syncSpotify(); }
    catch (e) { toast("Spotify: " + e.message); }
  } else if (qs.get("error") && /^sp\./.test(qs.get("state") || "")) { history.replaceState(null, "", location.pathname + "#/world/connections"); toast("Spotify connection was cancelled"); }
  // Share target (Android: Share → ZEN RADAR; iPhone: Shortcut that opens /?share=1&url=…)
  if (qs.get("share") || ((qs.get("url") || qs.get("text")) && !qs.get("code"))) {
    const shared = [qs.get("url"), qs.get("text"), qs.get("title")].filter(Boolean).join(" "), link = (shared.match(/https?:\/\/\S+/) || [])[0];
    history.replaceState(null, "", location.pathname + location.hash);
    addModal(); if (link) { $("#lu").value = link; $("#lgo").click(); }
  }
  if (S.owner && !S.W.ready) toast("Taste DNA tables aren't set up yet — My World is read-only until they are.");
  if (qs.get("join")) { history.replaceState(null, "", location.pathname + "#/lists"); if (S.multi) joinFromLink(qs.get("join")); }
  else if (S.multi && !S.owner && S.profile && !S.profile.onboarded) onboard();
  if (S.owner) maybeAutoRefresh();
  setInterval(() => drawHero(), 60e3);
}
sb.auth.getSession().then(async ({ data }) => { if (data.session) boot(); else gate(); });
sb.auth.onAuthStateChange((ev, session) => { if (ev === "SIGNED_IN" && session && !S.ready && document.getElementById("gate")) { document.getElementById("gate").remove(); boot(); } });
})();
