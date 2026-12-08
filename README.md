# maplehunt

Offline-first field companion for Ontario hunters (INFO34049 capstone, Group 1). Live at https://maplehunt.ca (Android + Chrome for the radio).

## What it does

Everything marked *offline* works with no cell signal.

| Feature | |
|---|---|
| Installable app that opens with no signal | offline |
| Map of WMU 87D + 10 km with WMU lines and Crown land (downloaded map pack, checksum checked) | offline |
| WMU and land status on every GPS fix, alert when crossing a boundary | offline |
| Join a party by scanning the tag holder's QR (carries the AES-256 radio key and the tag holder's radio id) | offline |
| Party positions over LoRa radios (Heltec V3, Meshtastic) on a private channel | offline |
| 5 km party-limit alert (clears under 4.8 km) and lost-contact alert, with vibration | offline |
| Quick party messages: Deer down, Need help, Heading back, At truck | offline |
| Harvest log matching the mandatory report, with GPS, WMU and photo | offline |
| Sign-in (email, Google or guest) and sync to Supabase, newest edit wins | online |
| Desktop planner: party, harvest log, season CSV export | online |
| Regulations assistant: answers from the official summary with page citations, refuses rules questions it can't cite | online |
| Simulated party for rehearsals when the radios can't be used (More → Demo) | offline |

## Repo layout

```
frontend/    the MapleHunt app: phone app + desktop planner (React + Vite PWA)
packages/
  geo/       on-device map checks: 5 km party alert, lost contact, WMU + land lookup
  radio/     RadioService, mock LoRa mesh, position format, 60 s broadcaster
  shared/    database types generated from Supabase
supabase/    database migrations, tests and Edge Functions
pipeline/    GeoHub and regulations import scripts
docs/        sync API notes, field-trial checklist and shot list
```

`frontend/` is the only app. The earlier `apps/web` prototype was folded into it and removed; its history is still in git (last version at commit `35ecb80`).

## Getting started

```sh
pnpm install
pnpm test                                  # every package's tests, including the app
pnpm typecheck
pnpm --filter @maplehunt/frontend dev      # run the app, see frontend/README.md
pnpm test:functions                        # assistant Edge Function logic
```

Checks that need the live project (read `frontend/.env`):

```sh
# T24: phone land check vs PostGIS at 10 test points (needs EVAL_EMAIL / EVAL_PASSWORD in frontend/.env)
VALIDATE_POINTS=1 pnpm --filter @maplehunt/frontend exec vitest run scripts/validatePoints
# T29: assistant 30-question test, writes a sheet to grade against the PDF
python pipeline/assistant_eval.py pipeline/assistant_questions.json > assistant_eval.csv
```
