# Running League

Runners form squads, design a badge, build a character, and play weekly matches against other squads in their city.
Every verified kilometre scores for the squad. Phase 1 (this repo) is free for users and runs on free tiers.

**To run it on your phone, follow [SETUP.md](SETUP.md).**

## What's in phase 1

- **Accounts and profile:** email sign-up, handle, home city from your location, 16+ age gate.
- **2D character builder:** layered SVG runner with ~45 cosmetic items; more unlock as you level up (100 XP per km). Your runner wears your squad's colours and its face shows this week's form.
- **GPS run tracking, phone only:** no Strava, Garmin, Apple Health or Health Connect.
  - 1 Hz high-accuracy GPS, fixes worse than 25 m dropped
  - constant-velocity Kalman filter, jitter guard, glitch filter
  - auto-pause when you stop, manual pause, gaps never counted
  - step counter during the run for the cadence check
  - runs saved on the phone first, uploaded when online; a run cut off by a crash can be recovered
- **Anti-cheat on the server** (`submit_run`), so the app can't set its own points:
  vehicle speed (>6.5 m/s for 30 s+) removed, impossible jumps, perfectly straight synthetic tracks,
  steps that don't fit the distance, implausible pace, Android mock-location (rejected), overlapping runs,
  and a per-runner trust score. Flagged runs earn XP but no league points until an admin clears them.
- **Run history** with route maps (Mapbox tiles). Squadmates only see your routes if you allow it, with the first and last 200 m cut and your privacy zones removed.
- **Squads:** 5–10 runners, invite codes, "find me a squad" in your city, captain tools, an original badge builder (6 shapes, 7 patterns, 20 icons, initials, 12 colours) or an uploaded logo that's moderated before the public sees it. No real club badges.
- **Leaderboards** for your city, province and country: runners (by distance) and squads (by points), this week / 8 weeks / all time. Regions come from reverse geocoding of the run start, rounded to ~1 km before it leaves the phone.
- **Weekly matches and seasons:** 10 points per km (max 15 km/day), +20 for 3 run days in a week, squad score = top 5 runners. 8-squad divisions, 7 round-robin weeks, cup final in week 8, promotion and relegation into the next season. Results lock 24 h after the week ends.

## Not in phase 1 (yet)

Push notifications, Sign in with Apple/Google, a web admin panel (use the SQL in SETUP.md for now), automatic image moderation,
Play Integrity / App Attest checks, share cards, audio pace cues, watch apps, boundary polygons for regions
(supported by the schema: load city/province/country polygons into `regions.geom` and matching switches to PostGIS automatically).

## How it's built

| Part | Choice |
|---|---|
| App | Expo SDK 58 (React Native, TypeScript), Expo Router, TanStack Query, Zustand |
| Maps | react-native-maps with Mapbox raster tiles (works in Expo Go) |
| Backend | Supabase: Postgres + PostGIS, Auth, Storage, row-level security, pg_cron |
| Scoring | Postgres functions (`supabase/migrations`), so there's no server code to deploy |

```
src/app/            screens (Expo Router)
src/tracking/       GPS engine, Kalman filter, background task, offline queue
src/components/     Avatar, Badge, RouteMap, editors, UI kit
supabase/           database schema, scoring, anti-cheat, league logic
tests/              GPS engine unit tests (node --test)
```

The database logic was tested end to end on a local Postgres 16 + PostGIS: onboarding, scoring, the daily cap, every anti-cheat rule,
squads, route privacy, column-level protections, a full 8-week season with cup final, and season rollover.
