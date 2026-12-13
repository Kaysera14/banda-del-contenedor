# Backlog

Ideas the owner wants to look at once the current work is finished. Not scheduled yet.

## Owner's ideas (2026-12-13)

1. **More visuals beyond the click area.** Show what the player owns, not only the dumpster: the raccoons in coats, the opossums, the skunks, the upgrades they have bought, and so on.
2. **More progression layers.** Add further levels of progression beyond the current tangerine → grape chain.

## Open items

- The music has only been tested against a mock AudioContext; nobody has listened to it yet.
- Very fast clickers (about 8 clicks/s, autoclicker territory) can still finish Raccoons Only and Inflation in under a minute; at 5/s a single seed of Recycling took 25 s.
- Not checked in a live run: completing a challenge on screen (completed cards were checked with an injected save).
- Reduced-motion click feedback was checked by applying the reduced-motion CSS rules by hand; real OS emulation was not available.
- The Feedback tab has not sent a real message to the author's form yet (flow tested against a dummy address).

## Done

- Feedback tab (last tab, always visible): sends ideas, complaints and bugs to the author's Google Form; config in feedback-config.js.
- 900–1279 px: event cards sit in the alley column under the scene and toasts over the top of the scene, never over the tab panel; the right rail starts at 1280 px.
- Numbers in text drop trailing zeros (2K, 2.5K, 1.23M); live counters keep fixed precision.
- Completed challenge cards show only "Completed" and the reward (no scaled goal).
- Every tab checked in Spanish at 1440 px and 375 px; late Golden Dumpster stages (7 to 10) and the won state checked on screen.
- The resource bar no longer slides under the title late game (the subtitle truncates; below 1180 px the bar scrolls).
- Challenge goals scale with the best run (fixed at start), Recycling also halves clicks, every completion pays at least 3 tangerines.
- Goal bar "Ready" now says what to do next and links to the tab (playtest round 1, 097ef7a).
- First human playtest done by the owner; 21 points applied (097ef7a).
