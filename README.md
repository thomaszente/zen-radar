# ZEN RADAR — Discover Your World

Personal cultural-discovery engine for ZENTE'S WORLD. Standalone app (own repo, own `zr_*` tables) that shares ZENTE'S WORLD's Supabase project and owner login, so it can later become an independent or public product.

## How it works
- **Front-end** (`index.html`, `app/`): vanilla JS, no build step. City switcher + dotted globe, For You / Upcoming / This Weekend / New / Trending / Month / Week / Map / Saved / Signals / Worth Traveling / Following / Sources / Settings. Filters by city, date, category, genre, artist/venue text, price, purpose.
- **Relevance** (`app/score.js`): transparent rules — interest weights, sound, follows, what you've saved or passed on, freshness. Every card says why.
- **Aggregation** (`api/_lib/`): adapters for Ticketmaster Discovery, Bandsintown (followed artists, worldwide), iCal feeds (venues, Luma, Meetup, Google), schema.org Event pages (official venue/promoter pages) and Eventbrite organizers. Normalize → dedupe across sources → flag newly announced, changed, cancelled, or no-longer-listed events.
- **No fabrication**: no events are seeded. Official sources mark events *verified*; pasted/hand-entered ones say *needs confirmation* until an official source lists them.

## MY WORLD / TASTE DNA (shared intelligence layer)
`sdk/myworld.js` + `td_*` tables (`supabase/migrations/002_taste_dna.sql`). One private model of Thomas's world — artists, genres, labels, venues, promoters, brands, festivals, communities, people & relationships, cities, interests, goals, past experiences, trips, feedback — that any ZENTE'S WORLD app can load with the same login:
```html
<script src="https://zenradar.vercel.app/sdk/myworld.js"></script>
const W = await MyWorld.load(supabase); const idx = MyWorld.index(W);
MyWorld.score(event, idx) // {score, contributions[], reasons, circle, industry, trip, gem}
```
Tenant-ready: every row is `owner_id = auth.uid()`; today RLS also requires `is_owner()` — drop that clause to open it to other users.

**Connections Center** (`app/world.js`, `app/importers.js`, `api/connect/*`): ZENTE'S WORLD (Rolodex, labels, ZENTI BOOKING gigs/targets, ZEN ATLAS venues, goals, email contacts) · ZEN SCOUT (sign-in, scene map) · Spotify OAuth (`SPOTIFY_CLIENT_ID/SECRET`, tokens AES-GCM encrypted with `TD_SECRET`/`CRON_SECRET`) · Spotify/Instagram/LinkedIn data-export files · Google Calendar trip detection & Gmail ticket history (headers only, via ZENTE'S WORLD's existing Google link) · WhatsApp chat exports · CSV / pasted lists (SoundCloud, RA, Bandsintown).

**Discovery modes:** For You, My Circle, Industry Radar, Hidden Gems, Find My Zen, Travel Mode, Explore Everything, Global Radar — each in Cards / Month / Week / Map. Every score is a sum of labelled contributions shown in the event drawer; feedback (`td_feedback`) and marks feed back into ranking.

**Concierge:** rule-based intent → mode + filters, always on. `POST /api/ask` adds an AI answer only when `ZR_AI=on` (Vercel AI Gateway, paid; it only sees real shortlisted events and must cite their ids).

## Endpoints (owner-only, Supabase bearer token; ownership = `public.is_owner()`)
| Path | Purpose |
|---|---|
| `POST /api/refresh` | run sources (`{cityId?, sourceId?}`) |
| `POST /api/extract` | read one event page (`{url}`) |
| `POST /api/ingest` | add pasted/manual events |
| `GET /api/config` | which integrations are configured |
| `GET /api/cron` | daily refresh (Vercel Cron) |
| `POST /api/connect/spotify` | `start` · `exchange` · `sync` · `disconnect` |
| `POST /api/connect/google` | `status` · `trips` · `tickets` |
| `POST /api/ask` | optional AI concierge |

## Configuration (Vercel → Environment Variables)
`TICKETMASTER_API_KEY`, `BANDSINTOWN_APP_ID`, `EVENTBRITE_TOKEN` (optional), `SUPABASE_SERVICE_ROLE_KEY` + `CRON_SECRET` (daily unattended refresh), `RADAR_CONTACT` (optional contact for the fetch user-agent).

## Database
`supabase/migrations/001_zen_radar.sql` — additive; creates `zr_cities, zr_sources, zr_events, zr_marks, zr_follows, zr_settings, zr_runs` with owner-only RLS and seeds Austin, Miami, NYC plus the source directory.

## Integration with ZENTE'S WORLD
Recommendations never become commitments. "Add to ZENTE'S WORLD" writes one item to the Command Center agenda (`docs` collection `events`, optional project link); Google Calendar and `.ics` export are separate, explicit actions.

## Tests
`npm test` — adapters, timezone handling, dedupe/merge, change & cancellation detection, end-to-end refresh with a fake DB.
