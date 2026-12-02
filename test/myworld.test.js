import test from "node:test";
import assert from "node:assert/strict";
import "../sdk/myworld.js";
const MW = globalThis.MyWorld;
const E = (o) => ({ id: "x", title: "", description: "", artists: [], organizers: [], venue_name: "", categories: [], genres: [], sources: [{ kind: "jsonld" }], local_date: "2027-01-10", city_id: "miami", status: "scheduled", ...o });
const ent = (kind, name, relation = "favorite", weight = 3, extra = {}) => ({ id: kind + name, kind, name, norm: MW.norm(name), relation, weight, status: "active", ...extra });
const W = { profile: MW.DEFAULT_PROFILE, entities: [
  ent("artist", "Bedouin"), ent("artist", "Sam Friend", "friend"), ent("promoter", "Secret Disco Society", "network"),
  ent("venue", "Club Space", "booking_target", 4), ent("label", "Cafe De Anatolia"), ent("account", "acllive", "follow", 3, { handle: "@acllive" }),
  ent("experience", "Desert Hearts Austin 2025", "attended"), ent("genre", "Techno", "favorite", 1), ent("artist", "Nope Artist", "favorite", -4) ],
  trips: [{ city: "Miami", city_id: "miami", starts_on: "2027-01-08", ends_on: "2027-01-12", status: "planned" }] };
const idx = MW.index(W, { venues: [{ name: "Tiny Room", cap: "180" }] });

test("matches lineup, venue, label in description, handle, and explains", () => {
  const r = MW.score(E({ title: "Desert Hearts Miami", artists: ["Bedouin", "Sam Friend"], venue_name: "Club Space Miami", description: "Label showcase by Cafe De Anatolia records", genres: ["Organic House"], categories: ["Underground Electronic"] }), idx);
  const labels = r.contributions.map(c => c.label).join(" | ");
  assert.match(labels, /Bedouin/); assert.match(labels, /Sam Friend/); assert.match(labels, /Club Space/); assert.match(labels, /Cafe De Anatolia/);
  assert.match(labels, /You'll be in Miami/); assert.match(labels, /Desert Hearts Austin 2025/);
  assert.ok(r.circle.length && r.industry.length); assert.ok(r.score > 80);
  assert.ok(MW.inMode("circle", E({}), r) && MW.inMode("industry", E({}), r) && MW.inMode("travel", E({}), r));
  assert.ok(MW.suggestClasses(E({ categories: ["Underground Electronic"] }), idx, r).includes("Potential DJ Booking"));
});
test("negative weights and short ambiguous names", () => {
  const r = MW.score(E({ artists: ["Nope Artist"] }), idx); assert.ok(r.contributions.some(c => c.type === "avoid" && c.pts < 0));
  assert.equal(MW.match("a night of space and disco", idx).length, 0, "single words don't match venues in text");
  assert.equal(MW.matchEvent(E({ organizers: ["ACL Live"] }), idx)[0].ent.kind, "account");
});
test("gems, genre weights from entities, modes", () => {
  const r = MW.score(E({ venue_name: "Tiny Room", genres: ["Techno"] }), idx);
  assert.ok(r.gem); assert.ok(r.contributions.some(c => /Techno — your sound \(1\/5\)/.test(c.label)));
  assert.ok(MW.inMode("zen", E({ title: "Full moon sound bath" }), r));
});
