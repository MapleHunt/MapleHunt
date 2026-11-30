# Field trial: checklist, test run and shot list

One outdoor day covers Field Day 1 (T27, range walk + 5 km alert) and Field Day 2
(T31, full offline demo run), and gives us the footage for the presentation.
Android + Chrome only for the radio. Print this or keep it open on a laptop.

## The night before (with Wi-Fi)

- [ ] Production build deployed with the latest `main` (Vercel) and the env keys set:
      `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_PROTOMAPS_KEY`, `VITE_MAP_PACK_URL` (the map pack's `manifest.json`).
- [ ] Supabase migrations applied, including `20261124190000_party_create_rls` and `20261130120000_harvest_photos_bucket`.
- [ ] All 4 radios charged, antennas on (never power a Heltec without its antenna), labelled with their node id. The spare is flashed.
- [ ] Power bank + USB-C cables for radios and phones.

## Each phone, at home with signal (do not skip: this needs internet once)

1. Open the app in Chrome → menu → **Install app**. Open it from the home screen from now on.
2. Sign in with email. Allow precise location.
3. **Map → layers → Download offline map.** Wait for "Offline map ready ✓".
4. Tag holder: **Party → create party** (species deer, WMU 87D). Everyone else: **Party → scan the tag holder's invite QR** in person.
5. **Party → Pair radio** → pick your own labelled radio. Wait for **"Private party channel (AES-256)"** in green.
   If it stays on "Default radio channel", disconnect and pair again. If one phone stays on default, its members still
   hear everyone else but the others won't hear it: fix this before leaving.
6. Leave the radio paired while still on signal for a minute: that registers your radio with the party so the others see your name instead of `Radio !xxxx`.
7. Check every member shows "Heard … s ago" on the other phones.
8. Turn on airplane mode, then Bluetooth and location back on. Reopen the app: map, party and radio must still work.

Settings for the trial: share interval **30 s** (Party screen). The 5 km alert should then arrive within about 45 s,
and lost contact shows after 90 s of silence (3 × the interval).

## On site: test run (record results below)

Keep each phone's screen on (the app holds a wake lock while the radio is connected) and the radio in an outer pocket.

| # | Test | Pass when | Result / time / notes |
|---|---|---|---|
| 1 | App opens in airplane mode | Map, labels and WMU lines show; "Offline" badge | |
| 2 | Land / WMU check | Status card shows WMU 87D and land status at the start point | |
| 3 | Boundary alert | Walk across a WMU or land-status line: alert after two fixes on the other side | |
| 4 | Positions over LoRa | Every phone sees every member, "Heard … s ago" keeps updating | |
| 5 | Range walk | One member walks away from the tag holder. Note the distance where packets stop arriving (forest vs open) and the SNR | |
| 6 | 5 km alert | Over 5.0 km from the tag holder: alert + vibration on every phone. Time from crossing to alert | |
| 7 | Hysteresis | Walk back: alert clears only under 4.8 km, no flicker at 5 km | |
| 8 | Lost contact | One member turns their radio off: "Lost contact" after ~90 s on the others; "back on the radio" when it's on again | |
| 9 | Bluetooth drop | Lock a phone screen for 2 min, unlock: radio reconnects by itself | |
| 10 | Harvest log offline | Log a harvest with a photo: GPS and WMU fill in, "saved offline" | |
| 11 | Sync later | Back in signal: "All synced ✓", harvest (and photo) visible on the desktop Harvest log | |

If radios can't reach 5 km in the terrain, the relay helps: leave the 4th radio powered at a high point between the groups.

## Shot list for the video (in order of the demo loop)

1. Airplane mode on (pull down the quick settings on camera), open the app: offline map of WMU 87D.
2. Status card: WMU + land status. Walk over a boundary line for the alert.
3. Tag holder shows the invite QR; a member scans it (can be filmed the morning before going offline).
4. Party screen: radios connected, private channel, members heard over LoRa.
5. The 5 km alert arriving on the phones (film the tag holder's phone + vibration), then clearing on the way back.
6. Lost contact when a radio is switched off.
7. Log a harvest offline with a photo.
8. Back in signal: sync, then the same harvest on the desktop Harvest log and the season CSV export.
9. Assistant (needs signal): one rules question with its page citation.

## Backup: simulated party

If a radio fails or the 5 km walk isn't possible: **More → Demo → Start simulated party.** Two pretend members appear
around you: one walks past 5 km about 2 minutes in and comes back, the other goes quiet long enough for lost contact. It
repeats so a take can be filmed again. It is labelled "Simulated" on the map and the Party screen. Say so in the video.
Stop it from the same place or the radio card.
