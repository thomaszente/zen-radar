# ZEN RADAR — Discover Your World

Personal cultural-discovery engine for ZENTE'S WORLD. Standalone app (own repo, own `zr_*` tables) that shares ZENTE'S WORLD's Supabase project and owner login, so it can later become an independent or public product.

## How it works
- **Front-end** (`index.html`, `app/`): vanilla JS, no build step. City switcher + dotted globe, For You / Upcoming / This Weekend / New / Trending / Month / Week / Map / Saved / Signals / Worth Traveling / Following / Sources / Settings. Filters by city, date, category, genre, artist/venue text, price, purpose.
- **Relevance** (`app/score.js`): transparent rules — interest weights, sound, follows, what you've saved or passed on, freshness. Every card says why.
- **Aggregation** (`api/_lib/`): adapters for Ticketmaster Discovery, Bandsintown (followed artists, worldwide), iCal feeds (venues, Luma, Meetup, Google), schema.org Event pages (official venue/promoter pages) and Eventbrite organizers. Normalize → dedupe across sources → flag newly announced, changed, cancelled, or no-longer-listed events.
- **No fabrication**: no events are seeded. Official sources mark events *verified*; pasted/hand-entered ones say *needs confirmation* until an official source lists them.

## Endpoints (owner-only, Supabase bearer token; ownership = `public.is_owner()`)
| Path | Purpose |
|---|---|
| `POST /api/refresh` | run sources (`{cityId?, sourceId?}`) |
| `POST /api/extract` | read one event page (`{url}`) |
| `POST /api/ingest` | add pasted/manual events |
| `GET /api/config` | which integrations are configured |
| `GET /api/cron` | daily refresh (Vercel Cron) |

## Configuration (Vercel → Environment Variables)
`TICKETMASTER_API_KEY`, `BANDSINTOWN_APP_ID`, `EVENTBRITE_TOKEN` (optional), `SUPABASE_SERVICE_ROLE_KEY` + `CRON_SECRET` (daily unattended refresh), `RADAR_CONTACT` (optional contact for the fetch user-agent).

## Database
`supabase/migrations/001_zen_radar.sql` — additive; creates `zr_cities, zr_sources, zr_events, zr_marks, zr_follows, zr_settings, zr_runs` with owner-only RLS and seeds Austin, Miami, NYC plus the source directory.

## Integration with ZENTE'S WORLD
Recommendations never become commitments. "Add to ZENTE'S WORLD" writes one item to the Command Center agenda (`docs` collection `events`, optional project link); Google Calendar and `.ics` export are separate, explicit actions.

## Tests
`npm test` — adapters, timezone handling, dedupe/merge, change & cancellation detection, end-to-end refresh with a fake DB.
