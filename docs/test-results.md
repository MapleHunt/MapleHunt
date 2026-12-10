# Test results (Dec 10, 2026)

Run against the live Supabase project and the deployed assistant.

## T24: phone land check vs PostGIS

Script: `frontend/scripts/validatePoints.test.ts`. The phone side uses the polygons the app caches for offline use (`map_overlay`) and `@maplehunt/geo`; the server side is `check_position` in PostGIS.

**Result: 10/10 test points agree, and 100/100 random points across the map pack area.**

| Point | Location | Phone | PostGIS |
|---|---|---|---|
| Crown land 1 | 43.33334, -80.14499 | 87D / Crown | 87D / Crown |
| Crown land 2 (Guelph field-trial strips) | 43.43840, -80.30482 | 87A / Crown | 87A / Crown |
| Crown land 3 | 43.35361, -80.12603 | 87D / Crown | 87D / Crown |
| 87D Crown, east | 43.38400, -79.94820 | 87D / Crown | 87D / Crown |
| 87D Crown, west | 43.37550, -80.16340 | 87D / Crown | 87D / Crown |
| Other land 1 | 43.20301, -80.20142 | 87E / check | 87E / check |
| Other land 2 | 43.51197, -80.12550 | 87C / check | 87C / check |
| Other land 3 | 43.41924, -80.13982 | 87C / check | 87C / check |
| WMU line, west side | 43.19687, -79.87351 | 87E / check | 87E / check |
| WMU line, east side (400 m away) | 43.19687, -79.86951 | 88 / check | 88 / check |

There is no closed land (parks, reserves) in the data yet, so no "closed" point could be tested. That layer is future work.

## T29: assistant, 30 questions

Script: `pipeline/assistant_eval.py`. Full answers: [assistant_eval_2026-12-10.csv](assistant_eval_2026-12-10.csv).

**Automatic checks: 28/30 passed. Median answer time 1.2 s, slowest 4.6 s.**

| Group | Questions | Result |
|---|---|---|
| Rules, answered with a page citation | 23 of 25 | All cited the summary (e.g. hunter orange p.28, party hunting p.32, tagging p.20, 87D seasons p.43–44) |
| Rules, refused | #18 loaded gun in a vehicle, #24 fall bear in 87D | Safe refusal ("I couldn't find this in the saved hunting regulations…"). The rule is in the summary, so the passage search missed it: no wrong answer was given |
| General (field dressing, packing, the app's 5 km alert) | 3 | Answered; no false citations |
| Off-topic (Quebec moose, a poem) | 2 | Quebec refused; the poem was answered with no citation |

Answers to check against the PDF before calling them correct:

- #9 asked for the 87D gun season; the answer gives the controlled deer hunt dates (Nov 2–8, Nov 30–Dec 6).
- #25 says baiting deer is "generally legal"; the cited pages are about natural attractants (CWD), so the conclusion needs checking.
- #8 and #12 are correct but only point to the right section instead of answering.

Accuracy against the PDF ("correct" column in the CSV) still needs a person with the summary open.
