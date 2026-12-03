# Get Running League running on your phone

This takes about 30 minutes the first time. Everything here is free.

You need:
- A computer (Windows, Mac or Linux) with **Node.js 20 or newer** ([nodejs.org](https://nodejs.org), pick "LTS").
- Your phone with the **Expo Go** app (App Store or Google Play).
- Your phone and computer on the **same Wi-Fi**.

---

## 1. Get the code

Unzip `running-league.zip` (or use the `running-league` folder on your Desktop), open a terminal in that folder
(on Windows: open the folder in File Explorer, click the address bar, type `cmd`, press Enter), then run:

```bash
npm install
```

## 2. Create the database (Supabase, free)

1. Go to [supabase.com](https://supabase.com) and sign up.
2. Press **New project**. Give it a name, set a database password (save it somewhere), pick the region closest to you, and keep the **Free** plan.
3. When the project is ready, open **SQL Editor** in the left menu, press **New query**.
4. Open the file `supabase/setup_all.sql` from this repo, copy **all** of it, paste it into the editor, and press **Run**. You should see "Success. No rows returned".
5. For easy testing, turn off email confirmation: **Authentication → Sign In / Providers → Email** → switch off **Confirm email** → Save.
   (Leave it on later when real people sign up.)
6. Get your keys: **Project Settings → API Keys** (or **Data API**). Copy:
   - the **Project URL** (looks like `https://abcdxyz.supabase.co`)
   - the **anon / publishable** key (a long string). Never use the `service_role` / secret key in the app.

> Free Supabase projects pause after about a week with no activity. If the app suddenly can't connect, open the Supabase dashboard and press **Restore project**.

## 3. Get a map key (Mapbox, free)

1. Sign up at [mapbox.com](https://account.mapbox.com/auth/signup/).
2. On your account page, under **Access tokens**, copy the **Default public token** (starts with `pk.`).

The map is optional: without a key the app falls back to the phone's built-in Apple/Google map tiles.

## 4. Put your keys in the app

In the project folder, copy `.env.example` to a new file called `.env` (Windows: `copy .env.example .env`, Mac/Linux: `cp .env.example .env`), open it in Notepad or any editor, and fill it in:

```
EXPO_PUBLIC_SUPABASE_URL=https://abcdxyz.supabase.co
EXPO_PUBLIC_SUPABASE_ANON_KEY=eyJhbGciOi...
EXPO_PUBLIC_MAPBOX_TOKEN=pk.eyJ1Ijoi...
```

`.env` is ignored by git, so your keys don't end up on GitHub.

## 5. Run it on your phone

```bash
npx expo start
```

A QR code appears in the terminal.
- **iPhone:** open the Camera app and point it at the QR code, then tap the banner.
- **Android:** open Expo Go and tap **Scan QR code**.

If it can't connect (office or school Wi-Fi often blocks it), run `npx expo start --tunnel` instead.
After changing `.env`, restart with `npx expo start -c`.

## 6. Make yourself the admin

Sign up in the app and finish the setup screens. Then in Supabase **SQL Editor** run (with your handle):

```sql
update public.profiles set is_admin = true where handle = 'your_handle';
```

Restart the app. The **You** tab now has an Admin box with **Start seasons now** and **Lock finished weeks**.

## 7. Try the whole game by yourself

Seasons need at least 2 squads with 5 runners each. To test alone:

```sql
update public.league_settings set min_squad_size = 1;
```

Then create a second account (sign out, sign up with another email; a `+test` address like `you+2@gmail.com` works),
make a second squad, and press **Start seasons now** as admin. You'll see this week's match on Home.
Set `min_squad_size` back to 5 before real launch.

---

## What works in Expo Go, and what needs a full build

| Feature | Expo Go | Full build (EAS, free tier) |
|---|---|---|
| Sign-up, character, squads, badges, logos, leaderboards, matches | ✅ | ✅ |
| Recording a run with the screen on | ✅ | ✅ |
| Recording with the screen locked | iPhone: usually ✅ if you allow location "Always". Android: ❌ (Expo Go limit) | ✅ |
| Mapbox map tiles | ✅ | ✅ |

When you're ready for screen-locked recording on Android, or to put the app on the stores, make a development build:

```bash
npx eas-cli@latest login
npx eas-cli@latest build --profile development --platform android
```

(Apple builds need an Apple Developer account, $99/year. That's the one cost you can't avoid for the App Store.)

## Running the checks

```bash
npm run typecheck   # TypeScript
npm test            # GPS engine unit tests
```

## Looking after the league (admin jobs)

All in Supabase **SQL Editor**:

```sql
-- runs waiting for review, with the reasons
select r.id, p.handle, r.verified_m, r.started_at, string_agg(f.rule, ', ') as reasons
from runs r join profiles p on p.id = r.user_id join run_flags f on f.run_id = r.id
where r.status = 'flagged' group by r.id, p.handle order by r.started_at desc;

-- clear a run (true) or reject it (false)
select public.review_run('RUN-ID-HERE', true);

-- uploaded squad logos waiting for approval (see them under Storage → squad-logos)
select id, name, logo_path from squads where logo_status = 'pending';
select public.moderate_logo('SQUAD-ID-HERE', true);

-- reports from users
select * from reports where status = 'open';
```

Weekly results lock automatically every day at 00:10 UTC for weeks that ended more than 24 hours ago,
and new seasons start automatically on Mondays (both via `pg_cron`, set up by the SQL file).
