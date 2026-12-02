// ZEN RADAR — source adapters. Each returns raw events (see toEvent in normalize.js) from a legitimate source.
// Nothing here invents data: if a source can't be read, the adapter throws and the run records the error.
const UA = "ZEN-RADAR/1.0 (personal event discovery" + (process.env.RADAR_CONTACT ? "; " + process.env.RADAR_CONTACT : "") + ")";

export async function get(url, { json = false, headers = {}, timeout = 9000 } = {}) {
  const r = await fetch(url, { headers: { "User-Agent": UA, Accept: json ? "application/json" : "text/html,text/calendar,application/ld+json,*/*", ...headers }, redirect: "follow", signal: AbortSignal.timeout(timeout) });
  if (!r.ok) { const e = new Error(`HTTP ${r.status} from ${new URL(url).host}`); e.status = r.status; throw e; }
  return json ? r.json() : r.text();
}
const need = (name) => { const v = process.env[name]; if (!v) { const e = new Error(`Add ${name} in Vercel → Settings → Environment Variables`); e.code = "needs_credentials"; throw e; } return v; };
const dec = s => String(s || "").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#0?39;|&apos;/g, "'").replace(/&nbsp;/g, " ").replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n));

/* ---------- Ticketmaster Discovery API (official) ---------- */
export async function ticketmaster(source, city) {
  const key = need("TICKETMASTER_API_KEY");
  const cfg = source.config || {}, out = [];
  const start = new Date().toISOString().replace(/\.\d+Z$/, "Z"), end = new Date(Date.now() + (cfg.days || 120) * 864e5).toISOString().replace(/\.\d+Z$/, "Z");
  const queries = (cfg.keywords && cfg.keywords.length ? cfg.keywords : [""]).slice(0, 6);
  for (const kw of queries) {
    for (let page = 0; page < (cfg.pages || 3); page++) {
      const q = new URLSearchParams({ apikey: key, latlong: `${city.lat},${city.lng}`, radius: String(cfg.radius_miles || 30), unit: "miles", size: "200", page: String(page), sort: "date,asc", startDateTime: start, endDateTime: end });
      if (kw) q.set("keyword", kw);
      if (cfg.segment !== "all") q.set("classificationName", cfg.classification || "music");
      const j = await get("https://app.ticketmaster.com/discovery/v2/events.json?" + q, { json: true });
      const list = (j._embedded && j._embedded.events) || [];
      list.forEach(e => out.push(tmEvent(e, city)));
      if (!j.page || page + 1 >= j.page.totalPages) break;
    }
  }
  return out;
}
export function tmEvent(e, city) {
  const v = (e._embedded && e._embedded.venues && e._embedded.venues[0]) || {};
  const img = (e.images || []).filter(i => i.ratio === "16_9").sort((a, b) => b.width - a.width)[0] || (e.images || [])[0];
  const pr = (e.priceRanges || [])[0];
  const cl = (e.classifications || [])[0] || {};
  const sc = ((e.dates || {}).status || {}).code || "";
  const st = e.dates && e.dates.start || {};
  return {
    externalId: e.id, title: e.name, url: e.url, ticketUrl: e.url,
    start: st.dateTime || (st.localDate ? st.localDate + (st.localTime ? "T" + st.localTime : "") : ""), tz: (e.dates && e.dates.timezone) || v.timezone || city.tz,
    venue: v.name, address: [v.address && v.address.line1, v.city && v.city.name, v.state && v.state.stateCode].filter(Boolean).join(", "), locality: v.city && v.city.name,
    lat: v.location && v.location.latitude, lng: v.location && v.location.longitude,
    artists: ((e._embedded && e._embedded.attractions) || []).map(a => a.name), organizers: e.promoter ? [e.promoter.name] : [],
    description: [e.info, e.pleaseNote].filter(Boolean).join("\n\n"), image: img && img.url,
    priceMin: pr && pr.min, priceMax: pr && pr.max, currency: pr && pr.currency,
    onSale: e.sales && e.sales.public && e.sales.public.startDateTime,
    status: sc === "cancelled" ? "cancelled" : sc === "postponed" ? "postponed" : sc === "rescheduled" ? "rescheduled" : "scheduled",
    genres: [cl.genre && cl.genre.name, cl.subGenre && cl.subGenre.name].filter(x => x && !/undefined|other/i.test(x))
  };
}

/* ---------- Bandsintown (official artist API, per followed artist) ---------- */
export async function bandsintown(source, _city, ctx) {
  const id = need("BANDSINTOWN_APP_ID");
  const artists = (ctx.follows || []).filter(f => f.kind === "artist").slice(0, 120), out = [];
  if (!artists.length) return out;
  await Promise.all(artists.map(async a => {
    try {
      const list = await get(`https://rest.bandsintown.com/artists/${encodeURIComponent(a.name)}/events?app_id=${encodeURIComponent(id)}&date=upcoming`, { json: true, timeout: 7000 });
      (Array.isArray(list) ? list : []).forEach(e => out.push(bitEvent(e, a.name)));
    } catch (_) { /* unknown artist names just return nothing */ }
  }));
  return out;
}
export function bitEvent(e, artist) {
  const v = e.venue || {}, off = (e.offers || []).find(o => o.type === "Tickets") || (e.offers || [])[0];
  return {
    externalId: e.id, title: e.title || ((e.lineup || [artist]).join(", ") + (v.name ? " at " + v.name : "")), url: e.url, ticketUrl: off && off.url,
    start: e.datetime, tz: "", venue: v.name, address: [v.street_address, v.city, v.region, v.country].filter(Boolean).join(", "), locality: v.city,
    lat: v.latitude, lng: v.longitude, artists: e.lineup && e.lineup.length ? e.lineup : [artist], description: e.description || "",
    onSale: e.on_sale_datetime, status: "scheduled"
  };
}

/* ---------- iCalendar feeds (venues, Luma, Meetup groups, Google calendars) ---------- */
export async function ics(source, city) {
  if (!source.url) { const e = new Error("Add the calendar's .ics URL"); e.code = "needs_url"; throw e; }
  return parseICS(await get(source.url.replace(/^webcal:/i, "https:")), city ? city.tz : "UTC");
}
export function parseICS(text, defTz) {
  const lines = String(text).replace(/\r\n[ \t]/g, "").replace(/\n[ \t]/g, "").split(/\r?\n/);
  const out = []; let cur = null, calTz = "";
  const unesc = s => s.replace(/\\n/gi, "\n").replace(/\\([,;\\])/g, "$1");
  for (const line of lines) {
    if (line.startsWith("X-WR-TIMEZONE:")) calTz = line.slice(14).trim();
    if (line === "BEGIN:VEVENT") { cur = {}; continue; }
    if (line === "END:VEVENT") { if (cur) out.push(cur); cur = null; continue; }
    if (!cur) continue;
    const i = line.indexOf(":"); if (i < 0) continue;
    const [name, ...params] = line.slice(0, i).split(";"); const val = line.slice(i + 1);
    const P = Object.fromEntries(params.map(p => p.split("=")));
    cur[name] = { val, P };
  }
  const when = (x) => {
    if (!x) return { v: "" };
    const v = x.val;
    if (/^\d{8}$/.test(v)) return { v: `${v.slice(0, 4)}-${v.slice(4, 6)}-${v.slice(6, 8)}` };
    const m = v.match(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})(Z?)$/); if (!m) return { v };
    return { v: `${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6]}${m[7] ? "Z" : ""}`, tz: x.P.TZID ? x.P.TZID.replace(/"/g, "") : "" };
  };
  const now = Date.now() - 864e5;
  return out.map(c => {
    const s = when(c.DTSTART), e = when(c.DTEND), loc = c.LOCATION ? unesc(c.LOCATION.val) : "";
    const geo = c.GEO ? c.GEO.val.split(";").map(Number) : [];
    const desc = c.DESCRIPTION ? unesc(c.DESCRIPTION.val) : "";
    const st = c.STATUS ? c.STATUS.val.toUpperCase() : "";
    return {
      externalId: c.UID && c.UID.val, title: c.SUMMARY ? unesc(c.SUMMARY.val) : "", start: s.v, end: e.v, tz: s.tz || calTz || defTz,
      venue: loc.split(",")[0], address: loc, lat: geo[0], lng: geo[1], description: desc,
      url: c.URL ? c.URL.val : ((desc.match(/https?:\/\/\S+/) || [])[0] || ""), status: st === "CANCELLED" ? "cancelled" : "scheduled",
      organizers: c.ORGANIZER && c.ORGANIZER.P.CN ? [c.ORGANIZER.P.CN.replace(/"/g, "")] : []
    };
  }).filter(e => e.start && new Date(e.start.length === 10 ? e.start + "T23:59:59Z" : e.start.replace(/Z?$/, "Z")).getTime() > now);
}

/* ---------- schema.org Event JSON-LD on official pages (venue calendars, event pages) ---------- */
export async function jsonld(source, city) {
  if (!source.url) { const e = new Error("Add the venue's official events page URL"); e.code = "needs_url"; throw e; }
  const html = await get(source.url);
  const ev = extractJsonLd(html, source.url, city ? city.tz : "UTC");
  if (!ev.length) { const e = new Error("No schema.org events on that page — try its .ics feed or a different page"); e.code = "no_structured_data"; throw e; }
  return ev;
}
const EVENT_TYPES = /Event$|^Festival$/;
export function extractJsonLd(html, pageUrl, defTz) {
  const blocks = [...String(html).matchAll(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)].map(m => m[1]);
  const found = [];
  const walk = n => {
    if (!n || typeof n !== "object") return;
    if (Array.isArray(n)) return n.forEach(walk);
    const t = [].concat(n["@type"] || []);
    if (t.some(x => EVENT_TYPES.test(String(x)))) found.push(n);
    ["@graph", "itemListElement", "item", "subEvent", "event", "events"].forEach(k => n[k] && walk(n[k]));
  };
  blocks.forEach(b => { try { walk(JSON.parse(b.trim().replace(/^<!--|-->$/g, ""))); } catch (_) { /* malformed block */ } });
  const abs = u => { try { return u ? new URL(u, pageUrl).href : ""; } catch { return ""; } };
  const names = x => [].concat(x || []).map(p => typeof p === "string" ? p : p && p.name).filter(Boolean).map(dec);
  return found.map(n => {
    const loc = [].concat(n.location || [])[0] || {}, addr = loc.address || {};
    const offers = [].concat(n.offers || []), prices = offers.flatMap(o => [o.price, o.lowPrice, o.highPrice]).filter(x => x !== undefined && x !== null && x !== "").map(Number).filter(x => !isNaN(x) && x >= 0);
    const status = String(n.eventStatus || "");
    const img = [].concat(n.image || [])[0];
    return {
      externalId: n["@id"] || n.url || "", title: dec(n.name), start: n.startDate, end: n.endDate, tz: defTz,
      venue: dec(typeof loc === "string" ? loc : loc.name), address: dec(typeof addr === "string" ? addr : [addr.streetAddress, addr.addressLocality, addr.addressRegion].filter(Boolean).join(", ")),
      locality: typeof addr === "object" ? addr.addressLocality : "", lat: loc.geo && loc.geo.latitude, lng: loc.geo && loc.geo.longitude,
      artists: names(n.performer), organizers: names(n.organizer), description: dec(n.description),
      image: abs(typeof img === "string" ? img : img && (img.url || img.contentUrl)), url: abs(n.url || pageUrl),
      ticketUrl: abs(offers[0] && offers[0].url), priceMin: prices.length ? Math.min(...prices) : null, priceMax: prices.length ? Math.max(...prices) : null,
      currency: offers[0] && offers[0].priceCurrency, onSale: offers[0] && offers[0].validFrom,
      status: /Cancelled/i.test(status) ? "cancelled" : /Postponed/i.test(status) ? "postponed" : /Rescheduled/i.test(status) ? "rescheduled" : "scheduled"
    };
  }).filter(e => e.title && e.start);
}
// Open Graph fallback for "Add from link" — gives a draft that must be confirmed by hand.
export function extractOpenGraph(html, pageUrl) {
  const meta = k => { const m = String(html).match(new RegExp(`<meta[^>]+(?:property|name)=["']${k}["'][^>]*content=["']([^"']*)["']`, "i")) || String(html).match(new RegExp(`<meta[^>]+content=["']([^"']*)["'][^>]*(?:property|name)=["']${k}["']`, "i")); return m ? dec(m[1]) : ""; };
  const title = meta("og:title") || dec((String(html).match(/<title>([^<]*)<\/title>/i) || [])[1] || "");
  return title ? { title: title.trim(), description: meta("og:description") || meta("description"), image: meta("og:image"), url: meta("og:url") || pageUrl } : null;
}

/* ---------- Eventbrite (organizer events; public search was retired) ---------- */
export async function eventbrite(source, city) {
  const token = need("EVENTBRITE_TOKEN");
  const org = (source.config || {}).organizer_id; if (!org) { const e = new Error("Add the Eventbrite organizer id"); e.code = "needs_url"; throw e; }
  const j = await get(`https://www.eventbriteapi.com/v3/organizers/${encodeURIComponent(org)}/events/?status=live&order_by=start_asc&expand=venue,ticket_availability,organizer`, { json: true, headers: { Authorization: "Bearer " + token } });
  return (j.events || []).map(e => {
    const v = e.venue || {}, a = v.address || {}, ta = e.ticket_availability || {};
    return {
      externalId: e.id, title: e.name && e.name.text, url: e.url, ticketUrl: e.url, start: e.start && e.start.local, end: e.end && e.end.local, tz: e.start && e.start.timezone || (city && city.tz),
      venue: v.name, address: a.localized_address_display, locality: a.city, lat: a.latitude, lng: a.longitude, description: (e.description && e.description.text) || e.summary,
      image: e.logo && e.logo.url, organizers: e.organizer ? [e.organizer.name] : [],
      priceMin: ta.minimum_ticket_price && ta.minimum_ticket_price.major_value, priceMax: ta.maximum_ticket_price && ta.maximum_ticket_price.major_value, currency: ta.minimum_ticket_price && ta.minimum_ticket_price.currency,
      status: e.status === "canceled" ? "cancelled" : "scheduled"
    };
  });
}

/* ---------- SeatGeek Platform API (official; free client id) ---------- */
export async function seatgeek(source, city) {
  const id = need("SEATGEEK_CLIENT_ID"), cfg = source.config || {}, out = [];
  const gte = new Date().toISOString().slice(0, 19), lte = new Date(Date.now() + (cfg.days || 120) * 864e5).toISOString().slice(0, 19);
  for (let page = 1; page <= (cfg.pages || 4); page++) {
    const q = new URLSearchParams({ client_id: id, lat: String(city.lat), lon: String(city.lng), range: (cfg.radius_miles || 30) + "mi", per_page: "100", page: String(page), "datetime_utc.gte": gte, "datetime_utc.lte": lte, sort: "datetime_utc.asc" });
    if (cfg.taxonomies !== "all") q.set("taxonomies.name", "concert");
    if (process.env.SEATGEEK_CLIENT_SECRET) q.set("client_secret", process.env.SEATGEEK_CLIENT_SECRET);
    const j = await get("https://api.seatgeek.com/2/events?" + q, { json: true });
    (j.events || []).forEach(e => out.push(sgEvent(e, city)));
    if (!j.meta || page * 100 >= j.meta.total) break;
  }
  return out;
}
export function sgEvent(e, city) {
  const v = e.venue || {}, perf = e.performers || [], st = e.stats || {};
  const img = (perf.find(p => p.primary) || perf[0] || {}).image;
  return {
    externalId: "sg" + e.id, title: e.title || e.short_title, url: e.url, ticketUrl: e.url,
    start: e.datetime_tbd ? (e.datetime_local || "").slice(0, 10) : e.datetime_local, tz: v.timezone || city.tz,
    venue: v.name, address: [v.address, v.extended_address].filter(Boolean).join(", "), locality: v.city,
    lat: v.location && v.location.lat, lng: v.location && v.location.lon,
    artists: perf.map(p => p.name), description: e.description || "", image: img,
    priceMin: st.lowest_price, priceMax: st.highest_price, currency: "USD",
    genres: [...new Set(perf.flatMap(p => (p.genres || []).map(g => g.name)))].slice(0, 5),
    categories: (e.taxonomies || []).some(t => /festival/i.test(t.name)) ? ["Festivals"] : [],
    status: e.status === "cancelled" ? "cancelled" : e.status === "postponed" ? "postponed" : "scheduled"
  };
}

export const ADAPTERS = { ticketmaster, seatgeek, bandsintown, ics, jsonld, eventbrite };
export const ENV_FOR = { ticketmaster: "TICKETMASTER_API_KEY", seatgeek: "SEATGEEK_CLIENT_ID", bandsintown: "BANDSINTOWN_APP_ID", eventbrite: "EVENTBRITE_TOKEN" };
