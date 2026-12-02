// POST /api/extract {url} — owner-only. Reads one public event page and returns what it states.
// schema.org Event data → verified draft; otherwise an Open Graph draft marked "needs confirmation".
import { ownerClient, body } from "./_lib/db.js";
import { get, extractJsonLd, extractOpenGraph } from "./_lib/adapters.js";
export const config = { maxDuration: 20 };
export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") return res.status(405).json({ error: "method_not_allowed" });
  if (!(await ownerClient(req))) return res.status(401).json({ error: "not_signed_in" });
  let url = String(body(req).url || "").trim();
  if (!/^https?:\/\//i.test(url)) return res.status(400).json({ error: "bad_url" });
  const host = new URL(url).hostname;
  if (/^(localhost|127\.|10\.|192\.168\.|169\.254\.|0\.)/.test(host) || host.endsWith(".internal")) return res.status(400).json({ error: "bad_url" });
  try {
    const html = await get(url, { timeout: 12000 });
    const events = extractJsonLd(html, url, String(body(req).tz || "UTC"));
    if (events.length) return res.status(200).json({ kind: "structured", events: events.slice(0, 25) });
    const og = extractOpenGraph(html, url);
    return res.status(200).json({ kind: og ? "partial" : "none", draft: og });
  } catch (e) { return res.status(200).json({ kind: "unreachable", detail: String(e.message || e).slice(0, 200) }); }
}
