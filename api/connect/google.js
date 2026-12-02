// Google — reuses ZENTE'S WORLD's existing Google connection (no new OAuth app): the owner's session
// asks ZENTE'S WORLD's /api/google/token for a short-lived access token. Read-only use here.
//  action "trips":   Google Calendar → suggested trips (events located in other cities). Nothing is saved until confirmed.
//  action "tickets": Gmail headers only (gmail.metadata) → ticket confirmations from RA, DICE, POSH, Eventbrite… → past experiences.
import { ownerClient, body } from "../_lib/db.js";
export const config = { maxDuration: 60 };
const ZW = process.env.ZW_ORIGIN || "https://zentes-world.vercel.app";
async function gtoken(req, account) {
  const r = await fetch(ZW + "/api/google/token", { method: "POST", headers: { "Content-Type": "application/json", Authorization: req.headers.authorization }, body: JSON.stringify(account ? { account } : {}) });
  const j = await r.json().catch(() => ({})); if (!r.ok) throw Object.assign(new Error(j.error || "google_unavailable"), { code: j.error || "error" }); return j.access_token;
}
const g = (t, url) => fetch(url, { headers: { Authorization: "Bearer " + t } }).then(async r => { if (!r.ok) throw new Error("Google " + r.status); return r.json(); });
const TICKET_SENDERS = { "ra.co": "Resident Advisor", "residentadvisor.net": "Resident Advisor", "dice.fm": "DICE", "posh.vip": "POSH", "eventbrite.com": "Eventbrite", "ticketmaster.com": "Ticketmaster", "livenation.com": "Live Nation", "axs.com": "AXS", "seetickets": "See Tickets", "tixr.com": "Tixr", "shotgun.live": "Shotgun", "lu.ma": "Luma", "luma-mail.com": "Luma", "partiful.com": "Partiful", "ticketweb.com": "TicketWeb", "etix.com": "Etix", "frontgatetickets.com": "Front Gate", "bandsintown.com": "Bandsintown", "universe.com": "Universe", "fever": "Fever" };
const subjectTitle = s => String(s || "").replace(/^(re|fwd?):\s*/i, "").replace(/^(your|you'?re|you are|order|booking|ticket|tickets|confirmation|confirmed|receipt|reminder)[^:—\-|]*[:—\-|]\s*/i, "").replace(/\b(tickets?|order confirmation|your order|is confirmed|confirmed|receipt|e-?tickets?)\b/gi, "").replace(/\s{2,}/g, " ").trim();

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  const db = await ownerClient(req); if (!db) return res.status(401).json({ error: "not_signed_in" });
  const b = body(req);
  try {
    if (b.action === "status") {
      const [main, extra] = await Promise.all([db.select("google_tokens", "select=google_email,scopes").catch(() => []), db.select("google_accounts", "select=email,scopes").catch(() => [])]);
      return res.status(200).json({ calendar: main.map(x => x.google_email), gmail: extra.filter(x => /gmail/.test(x.scopes || "")).map(x => x.email) });
    }
    if (b.action === "trips") {
      const t = await gtoken(req); const from = new Date().toISOString(), to = new Date(Date.now() + 240 * 864e5).toISOString();
      const cals = await g(t, "https://www.googleapis.com/calendar/v3/users/me/calendarList?minAccessRole=reader");
      const events = [];
      for (const c of (cals.items || []).slice(0, 12)) {
        const j = await g(t, `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(c.id)}/events?` + new URLSearchParams({ timeMin: from, timeMax: to, singleEvents: "true", orderBy: "startTime", maxResults: "250" })).catch(() => ({ items: [] }));
        (j.items || []).forEach(e => events.push({ id: e.id, title: e.summary || "", location: e.location || "", start: (e.start && (e.start.date || e.start.dateTime) || "").slice(0, 10), end: (e.end && (e.end.date || e.end.dateTime) || "").slice(0, 10), calendar: c.summary }));
      }
      return res.status(200).json({ events }); // the browser matches these against known cities and proposes trips
    }
    if (b.action === "tickets") {
      const accts = (await db.select("google_accounts", "select=email,scopes").catch(() => [])).filter(x => /gmail/.test(x.scopes || ""));
      const out = [];
      for (const a of accts) {
        let t; try { t = await gtoken(req, a.email); } catch (e) { out.push({ account: a.email, error: e.code }); continue; }
        const ids = []; let page = "";
        for (let p = 0; p < 4; p++) { const j = await g(t, "https://gmail.googleapis.com/gmail/v1/users/me/messages?" + new URLSearchParams({ maxResults: "500", labelIds: "CATEGORY_UPDATES", ...(page ? { pageToken: page } : {}) })).catch(() => ({})); (j.messages || []).forEach(m => ids.push(m.id)); page = j.nextPageToken; if (!page) break; }
        for (let i = 0; i < ids.length; i += 40) {
          const got = await Promise.all(ids.slice(i, i + 40).map(id => g(t, `https://gmail.googleapis.com/gmail/v1/users/me/messages/${id}?format=metadata&metadataHeaders=From&metadataHeaders=Subject&metadataHeaders=Date`).catch(() => null)));
          got.forEach(m => { if (!m) return; const H = Object.fromEntries((m.payload.headers || []).map(h => [h.name, h.value]));
            const dom = Object.keys(TICKET_SENDERS).find(d => (H.From || "").toLowerCase().includes(d)); if (!dom) return;
            const title = subjectTitle(H.Subject); if (!title || /password|verify|newsletter|unsubscribe|welcome|sign in|security|payout|update your/i.test(H.Subject || "")) return;
            out.push({ account: a.email, platform: TICKET_SENDERS[dom], subject: H.Subject, title, date: new Date(Number(m.internalDate)).toISOString().slice(0, 10) }); });
          if (Date.now() - (req._t0 ||= Date.now()) > 45e3) break;
        }
      }
      return res.status(200).json({ accounts: accts.map(a => a.email), tickets: out.filter(x => !x.error), errors: out.filter(x => x.error) });
    }
    return res.status(400).json({ error: "bad_action" });
  } catch (e) { return res.status(200).json({ error: e.code || "error", detail: String(e.message || e).slice(0, 200) }); }
}
