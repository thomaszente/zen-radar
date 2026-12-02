// POST /api/ask — AI concierge (optional). The browser always answers with the rule-based concierge first;
// this endpoint only adds a natural-language answer when ZR_AI=on (Vercel AI Gateway; costs money — Thomas's call, D-009).
// It only sees the shortlist the browser sends (real events from the radar) and must cite event ids — no invented events.
import { ownerClient, body } from "./_lib/db.js";
export const config = { maxDuration: 30 };
export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (!(await ownerClient(req))) return res.status(401).json({ error: "not_signed_in" });
  if (process.env.ZR_AI !== "on") return res.status(200).json({ configured: false });
  const key = process.env.AI_GATEWAY_API_KEY || req.headers["x-vercel-oidc-token"] || process.env.VERCEL_OIDC_TOKEN;
  if (!key) return res.status(200).json({ configured: false });
  const b = body(req), q = String(b.question || "").slice(0, 500), events = (Array.isArray(b.events) ? b.events : []).slice(0, 80), world = String(b.world || "").slice(0, 4000);
  const system = "You are ZEN RADAR's concierge for Thomas Zente (Austin DJ/producer ZENTI, founder of COSMOTION). Answer ONLY from the events provided — never invent events, dates, prices or people. Cite events by their id in square brackets like [e_abc]. Be brief, specific and warm; explain why each pick fits his world (sound, people, travel, opportunities). If nothing fits, say so and suggest what to follow or connect.";
  const prompt = `His world:\n${world}\n\nCandidate events (JSON):\n${JSON.stringify(events)}\n\nQuestion: ${q}`;
  const r = await fetch("https://ai-gateway.vercel.sh/v1/chat/completions", { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + key }, body: JSON.stringify({ model: process.env.ZR_AI_MODEL || "anthropic/claude-sonnet-5.5", max_tokens: 900, messages: [{ role: "system", content: system }, { role: "user", content: prompt }] }) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) return res.status(200).json({ configured: true, error: (j.error && j.error.message) || "ai_error" });
  const text = (j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content) || "";
  const valid = new Set(events.map(e => e.id)), ids = [...new Set([...text.matchAll(/\[(e_[a-z0-9]+)\]/g)].map(m => m[1]))].filter(id => valid.has(id));
  return res.status(200).json({ configured: true, text, ids });
}
