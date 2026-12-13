# Backlog

## Parked by the owner

- **More progression layers** beyond the tangerine → grape chain. The owner decided not to add more progression for now (2026-12-13).

## Open items

- Not checked in a live run: completing a challenge on screen (completed cards were checked with an injected save; the completion flow was seen once with an injected near-goal save).
- Reduced-motion click feedback was checked by applying the reduced-motion CSS rules by hand; real OS emulation was not available.
- The Feedback tab has not sent a real message to the author's form yet (flow tested against a dummy address). The owner should send one test from the live site.
- Even capped at 8 clicks/s, a heavy clicker can finish Recycling Week in under a minute in some runs (sim).
- Alley scene: only checked with the default "noche" theme; on tall desktop columns the side crop can clip the box, cart and coat a little.

## Done

- Owner idea 1: the alley scene shows what the player owns (raccoons, opossums, skunks on patrol, crafted recipes, research props, Golden Dumpster tint).
- Manual clicks hard-capped at 8 per second (extra clicks are ignored, no feedback).
- Music listened to by the owner: OK.
- Feedback tab (last tab, always visible): sends ideas, complaints and bugs to the author's Google Form; config in feedback-config.js.
- 900–1279 px: event cards sit in the alley column under the scene and toasts over the top of the scene, never over the tab panel; the right rail starts at 1280 px.
- Numbers in text drop trailing zeros (2K, 2.5K, 1.23M); live counters keep fixed precision.
- Completed challenge cards show only "Completed" and the reward (no scaled goal).
- Every tab checked in Spanish at 1440 px and 375 px; late Golden Dumpster stages (7 to 10) and the won state checked on screen.
- The resource bar no longer slides under the title late game (the subtitle truncates; below 1180 px the bar scrolls).
- Challenge goals scale with the best run (fixed at start), Recycling also halves clicks, every completion pays at least 3 tangerines.
- Goal bar "Ready" now says what to do next and links to the tab (playtest round 1, 097ef7a).
- First human playtest done by the owner; 21 points applied (097ef7a).
