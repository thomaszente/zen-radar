import test from "node:test";
import assert from "node:assert/strict";
import { parseICS, extractJsonLd, extractOpenGraph, tmEvent } from "../api/_lib/adapters.js";
import { toEvent, mergeEvent, markMisses, sameEvent, parseWhen, classify } from "../api/_lib/normalize.js";
import { runRefresh } from "../api/_lib/engine.js";

const austin = { id: "austin", name: "Austin", lat: 30.2672, lng: -97.7431, tz: "America/Chicago", radius_km: 40 };
const nyc = { id: "nyc", name: "New York City", lat: 40.7128, lng: -74.006, tz: "America/New_York", radius_km: 40 };
const src = { id: "s1", kind: "jsonld", name: "Venue", official: true };
const future = (d = 20) => new Date(Date.now() + d * 864e5).toISOString().slice(0, 10);

test("parseWhen honours timezones", () => {
  const w = parseWhen("2027-03-14T22:00:00", "America/Chicago");
  assert.equal(w.date, "2027-03-14"); assert.equal(w.time, "22:00"); assert.equal(w.at.toISOString(), "2027-03-15T03:00:00.000Z");
  const z = parseWhen("2027-03-15T03:00:00Z", "America/Chicago"); assert.equal(z.date, "2027-03-14"); assert.equal(z.time, "22:00");
  assert.equal(parseWhen("2027-03-14", "UTC").allDay, true);
});

test("ICS parsing: folding, TZID, all-day, cancelled, past filtered", () => {
  const d = future().replace(/-/g, "");
  const ics = ["BEGIN:VCALENDAR", "X-WR-TIMEZONE:America/Chicago", "BEGIN:VEVENT", "UID:a1", `DTSTART;TZID=America/Chicago:${d}T220000`, "SUMMARY:Sunset Sessions: melodic h", " ouse all night", "LOCATION:NOWHERE\\, 415 E St Elmo\\, Austin", "STATUS:CONFIRMED", "END:VEVENT",
    "BEGIN:VEVENT", "UID:a2", `DTSTART;VALUE=DATE:${d}`, "SUMMARY:Breathwork circle", "STATUS:CANCELLED", "END:VEVENT",
    "BEGIN:VEVENT", "UID:old", "DTSTART:20200101T200000Z", "SUMMARY:Old", "END:VEVENT", "END:VCALENDAR"].join("\r\n");
  const ev = parseICS(ics, "UTC");
  assert.equal(ev.length, 2);
  assert.equal(ev[0].title, "Sunset Sessions: melodic house all night");
  assert.equal(ev[0].venue, "NOWHERE"); assert.equal(ev[0].tz, "America/Chicago");
  assert.equal(ev[1].status, "cancelled");
  const n = toEvent(ev[0], { source: src, city: austin });
  assert.ok(n.genres.includes("Melodic House")); assert.ok(n.categories.includes("Underground Electronic"));
  assert.equal(n.local_time, "22:00"); assert.equal(n.verification, "verified");
});

test("JSON-LD extraction incl. @graph, offers, performers, status", () => {
  const html = `<script type="application/ld+json">{"@context":"https://schema.org","@graph":[{"@type":"Organization","name":"X"},{"@type":"MusicEvent","name":"Organic House Sunday &amp; Friends","startDate":"${future()}T16:00:00-06:00","location":{"@type":"Place","name":"The Far Out Lounge","address":{"addressLocality":"Austin"}},"performer":[{"name":"Artist A"},"Artist B"],"offers":[{"price":"25","priceCurrency":"USD","url":"/tix"},{"price":"40"}],"eventStatus":"https://schema.org/EventPostponed","image":"/img.jpg"}]}</script>`;
  const [e] = extractJsonLd(html, "https://venue.example/events", "America/Chicago");
  assert.equal(e.title, "Organic House Sunday & Friends"); assert.deepEqual(e.artists, ["Artist A", "Artist B"]);
  assert.equal(e.priceMin, 25); assert.equal(e.priceMax, 40); assert.equal(e.ticketUrl, "https://venue.example/tix"); assert.equal(e.status, "postponed");
  assert.equal(e.image, "https://venue.example/img.jpg");
  assert.equal(extractOpenGraph('<meta property="og:title" content="Party">', "u").title, "Party");
  assert.equal(extractJsonLd("<html>nothing</html>", "u", "UTC").length, 0);
});

test("Ticketmaster mapping", () => {
  const e = tmEvent({ id: "tm1", name: "Big Show", url: "https://tm/x", dates: { start: { localDate: "2027-01-02", localTime: "20:00:00", dateTime: "2027-01-03T02:00:00Z" }, timezone: "America/Chicago", status: { code: "cancelled" } }, priceRanges: [{ min: 30, max: 90, currency: "USD" }], classifications: [{ genre: { name: "Dance/Electronic" }, subGenre: { name: "House" } }], _embedded: { venues: [{ name: "Moody", city: { name: "Austin" }, location: { latitude: "30.28", longitude: "-97.73" } }], attractions: [{ name: "DJ One" }] } }, austin);
  const n = toEvent(e, { source: { id: "tm", kind: "ticketmaster", name: "TM", official: true }, city: austin });
  assert.equal(n.local_date, "2027-01-02"); assert.equal(n.status, "cancelled"); assert.equal(n.price_min, 30); assert.ok(n.genres.includes("House"));
});

test("city assignment by distance and locality", () => {
  const n = toEvent({ title: "Gig", start: "2027-02-01T21:00:00", lat: 40.70, lng: -73.95 }, { source: src, cities: [austin, nyc] });
  assert.equal(n.city_id, "nyc");
  const far = toEvent({ title: "Gig", start: "2027-02-01T21:00:00", lat: 52.37, lng: 4.9 }, { source: src, cities: [austin, nyc] });
  assert.equal(far.city_id, null);
});

test("dedupe across sources + change log + verification", () => {
  const now = "2027-01-01T00:00:00Z";
  const a = toEvent({ title: "Kindred presents: Desert Hearts", start: "2027-02-05T22:00:00", venue: "Kingdom Austin" }, { source: { id: "ics", kind: "ics", name: "Promoter cal", official: false }, city: austin });
  const b = toEvent({ title: "Desert Hearts", start: "2027-02-05T23:00:00", venue: "Kingdom", artists: ["Lee Reynolds"] }, { source: { id: "tm", kind: "ticketmaster", name: "TM", official: true }, city: austin });
  assert.ok(sameEvent(a, b));
  const first = mergeEvent(null, a, now).row; assert.equal(first.verification, "needs_confirmation");
  const m = mergeEvent(first, b, now);
  assert.equal(m.row.verification, "verified"); assert.equal(m.row.sources.length, 2);
  assert.equal(m.changes[0].field, "starts_at"); assert.deepEqual(m.row.artists, ["Lee Reynolds"]);
  assert.equal(m.row.id, first.id);
});

test("unlisted after two consecutive misses", () => {
  const today = "2027-01-01";
  let r = { id: "x", local_date: "2027-02-01", status: "scheduled", sources: [{ source_id: "s1", kind: "ics", name: "V" }] };
  r = markMisses([r], "s1", new Set(), today, "t")[0]; assert.equal(r.status, "scheduled");
  r = markMisses([r], "s1", new Set(), today, "t")[0]; assert.equal(r.status, "unlisted");
});

test("classify covers wellness, tech, networking", () => {
  assert.ok(classify({ title: "Full moon breathwork + sound bath" }).categories.includes("Wellness & Conscious"));
  assert.ok(classify({ title: "AI founders mixer" }).categories.includes("Tech & AI"));
  assert.ok(classify({ title: "Miami Music Week industry panel" }).categories.includes("Networking & Conferences"));
});

test("runRefresh end-to-end with fake db + fake fetch", async () => {
  const d = future(10);
  const page = `<script type="application/ld+json">[{"@type":"Event","name":"Afro House Rooftop","startDate":"${d}T21:00:00","location":{"name":"Rooftop X"}}]</script>`;
  global.fetch = async () => ({ ok: true, status: 200, text: async () => page, json: async () => ({}) });
  const T = { zr_cities: [austin], zr_sources: [{ id: "s1", city_id: "austin", name: "Rooftop X", kind: "jsonld", url: "https://rooftop.example", official: true, enabled: true, runs_ok: 0 }, { id: "s2", city_id: "austin", name: "TM", kind: "ticketmaster", enabled: true }], zr_follows: [], zr_events: [], zr_runs: [] };
  const db = {
    select: async t => T[t].filter(x => t !== "zr_sources" || x.enabled), selectAll: async t => T[t],
    upsert: async (t, rows) => rows.forEach(r => { const i = T[t].findIndex(x => x.id === r.id); i >= 0 ? T[t][i] = r : T[t].push(r); }),
    update: async (t, q, p) => { const id = (q.match(/id=eq\.(.+)/) || [])[1]; T[t].filter(x => x.id === id).forEach(x => Object.assign(x, p)); },
    insert: async (t, r) => T[t].push(r)
  };
  delete process.env.TICKETMASTER_API_KEY;
  const r1 = await runRefresh(db, {});
  assert.equal(T.zr_events.length, 1); assert.equal(T.zr_events[0].is_new, false, "first sweep isn't 'newly announced'");
  assert.equal(r1.results.find(x => x.kind === "ticketmaster").code, "needs_credentials");
  assert.equal(T.zr_sources[0].status, "ok"); assert.equal(T.zr_sources[0].runs_ok, 1);
  const page2 = page.replace("]", `,{"@type":"Event","name":"Techno Warehouse","startDate":"${d}T23:00:00","location":{"name":"Rooftop X"}}]`);
  global.fetch = async () => ({ ok: true, status: 200, text: async () => page2, json: async () => ({}) });
  const r2 = await runRefresh(db, {});
  assert.equal(T.zr_events.length, 2); assert.equal(r2.new, 1); assert.equal(T.zr_events.find(e => e.title === "Techno Warehouse").is_new, true);
});

test("SeatGeek mapping", async () => {
  const { sgEvent } = await import("../api/_lib/adapters.js");
  const r = sgEvent({ id: 9, title: "Lane 8", datetime_local: "2027-03-04T21:00:00", venue: { name: "Stubb's", city: "Austin", timezone: "America/Chicago", location: { lat: 30.26, lon: -97.73 } }, performers: [{ name: "Lane 8", primary: true, image: "https://x/i.jpg", genres: [{ name: "Electronic" }] }], stats: { lowest_price: 45 }, taxonomies: [{ name: "concert" }] }, austin);
  const n = toEvent(r, { source: { id: "sg", kind: "seatgeek", name: "SeatGeek", official: true }, city: austin });
  assert.equal(n.local_time, "21:00"); assert.equal(n.price_min, 45); assert.equal(n.artists[0], "Lane 8"); assert.ok(n.categories.includes("Underground Electronic"));
});
