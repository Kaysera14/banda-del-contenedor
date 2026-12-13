# La Banda del Contenedor — Game Design Document

English title: **The Dumpster Gang**. Version: MVP 1.0. Owner of all balance numbers: `data.js` → `CONFIG` and the tables (see ARCHITECTURE.md §3). Where this document and ARCHITECTURE.md show the same number, they must match; if they ever differ, **ARCHITECTURE.md wins** and this document is fixed.

Identifiers (`trash`, `raccoon`, `coat`…) are the code ids. Player-facing names are English (default) / Spanish and live in `i18n.js`.

---

## 1. Pitch

It is night in a city alley. You are one raccoon with one paw and a dumpster. Click to rummage and collect **trash**. Hire opossums who quietly hoard trash for you, recruit skunks to clear the street of recycling fanatics, and *spend* your own gang on silly contraptions like **three raccoons in a trench coat**. When the pile is big enough, throw a **Feast** and turn it into **tangerines**; when the tangerines pile up, hold a **Harvest** and turn them into **grapes**. Every layer makes the previous one faster. Random street events, good and bad, keep the night lively. There is no fixed ending, but there is a visible long-term goal: build **El Contenedor Dorado** (The Golden Dumpster), 10 stages.

Tone: warm, scrappy, funny. The gang are lovable thieves of what nobody wants.

## 2. Core loop

```
click dumpster ──► trash (+ old clothes per click)
     │
     ├─► hire creatures (CONSUMABLE): raccoons (click power), opossums (passive trash + dirty paper), skunks (timed buff → glass)
     ├─► buy research (PASSIVE, capped X/Y)
     └─► craft recipes = spend creatures + trash types ─► gangs that produce / multiply (CONSUMABLE)
                 │
                 ▼
     run trash total ≥ 1M ─► FEAST ─► tangerines (unspent tangerines boost trash; spend in Tangerine shop)
                 │
                 ▼
     tangerines earned this cycle ≥ 15 ─► HARVEST ─► grapes (unspent grapes boost trash and tangerine gain; Grape shop; Golden Dumpster)
```

Side systems: random events (§8), challenges (§9), achievements (§11), goal bar (§13).

## 3. Upgrade taxonomy (owner rule)

| Type | Examples | Survives Feast? | Survives Harvest? |
|---|---|---|---|
| **CONSUMABLE** (run resource, can be spent/lost) | creatures, crafted recipe items, trash types | No (Den keeps 10/20%) | No |
| **PASSIVE** (research, permanent for the run) | Rubber gloves, Flashlight… | No, **until** Tangerine item *Raccoon memory* | No, **until** Grape item *Roots* |
| **Tangerine shop** | Quick paws, automations | Yes | No; automation items kept with Grape item *Heritage* |
| **Grape shop / Monument / Challenges / Achievements** | — | Yes | Yes (never reset) |

Every capped item is shown as `(X/Y)`.

## 4. Resources

| id | ES | EN | Icon | How it is obtained | Spent on |
|---|---|---|---|---|---|
| `trash` | Basura | Trash | 🗑️ | Clicks (manual + auto), opossums, coats, gangs, events | Hiring, research |
| `clothes` | Ropa vieja | Old clothes | 👕 | **0.1 per click** (manual and auto), 0.1/s per Coat; ×2 while skunks are out | Recipes (coat, cart, gang, truck) |
| `paper` | Papel sucio | Dirty paper | 📰 | **0.02/s per opossum**; ×2 while skunks are out | Recipes (squad, cart, gang, truck) |
| `glass` | Cristal | Glass | 🍾 | **Only while skunks are out: 0.2/s per skunk out**; some events | Recipes (perfume, gang, truck) |
| `tangerine` | Mandarinas | Tangerines | 🍊 | Feast (layer 1 prestige) | Tangerine shop; unspent = trash boost |
| `grape` | Uvas | Grapes | 🍇 | Harvest (layer 2 prestige) | Grape shop, Golden Dumpster; unspent = trash + tangerine boost |

Secondary yields (clothes/paper/glass) share one multiplier `secondaryMult` = (1 + 0.5 × perfumes) × 2^(Raccoon eye level) × (2 if *Recycling* challenge done) × event effects. Each also has its own research (Tote bags, Filing cabinet, Magnifying glass: ×2 per level). Starting trash from *Pantry* does **not** count toward the run total.

## 5. Creatures (CONSUMABLE)

Hire cost of the next unit: `ceil(baseCost × growth^(owned − startCount) × 0.9^flyers)`. Spending creatures in recipes lowers `owned`, so re-hiring becomes cheaper again (intended: spending never feels like a trap). Bulk buy (×10 / Max, unlocked by achievement) is the geometric sum.

| id | ES / EN | Icon | baseCost | growth | start | Visible when | Effect |
|---|---|---|---|---|---|---|---|
| `raccoon` | Mapache / Raccoon | 🦝 | 25 | 1.22 | 1 | always | +1 base trash per click |
| `opossum` | Zarigüeya / Opossum | 🐀 | 60 | 1.17 | 0 | run total ≥ 20 or owned | 1 trash/s, 0.02 paper/s |
| `skunk` | Mofeta / Skunk | 🦨 | 750 | 1.22 | 0 | run total ≥ 2,000 or owned | Powers the skunk patrol buff |

Challenge *Inflation* adds +0.10 to every growth while active; its reward subtracts 0.02 forever.

### 5.1 Skunk patrol (timed buff)

Button **"¡Soltad las mofetas!" / "Release the skunks!"** (requires ≥1 skunk, not active, cooldown 0).

- **Duration** 30 s (+10 s per *Whistle* level). **Cooldown** 90 s starting when the patrol *ends* (−10 s per *Skunk nap* level; min 50 s).
- The number of skunks is **frozen at activation** (`count`). Spending skunks during the patrol does not shorten it.
- While active: all trash ×(1 + 0.10 × softcap(count, 10)) — +10% per skunk for the first 10, then diminishing (square root: 40 skunks ×3, 100 skunks ×4.2); clothes and paper yields ×2; glass at 0.2/s × count × glass multipliers (the scared recycling fanatics drop their bottles).
- Activating it removes the *Orange cat* debuff (skunks scare the cat).
- Automation: Tangerine item *Skunk alarm clock* re-activates it automatically (toggle).

## 6. Recipes (CONSUMABLE crafted items)

Cost of the next craft: creature part is **constant**; trash-type part = `ceil(base × growth^crafted × costMult)` where `costMult` = 0.75 if *Recycling* challenge done (× 0.5^level for clothes of `coat` with *Second-hand coats*). All capped (X/Y).

| id | ES / EN | Icon | Creatures | Trash types (base) | growth | cap | Visible when | Effect per item |
|---|---|---|---|---|---|---|---|---|
| `coat` | Tres mapaches en un abrigo / Three Raccoons in a Trench Coat | 🧥 | 3 🦝 (2 after *Raccoons only*) | 10 👕 | 1.5 | 20 | clothes ≥ 5 or ever crafted | +20 trash/s (×1.5^Fleece lining, ×2 after *Raccoons only*), +0.1 clothes/s |
| `squad` | Escuadrón de zarigüeyas / Opossum Squad | 🐀 | 10 🐀 | 100 📰 | 1.6 | 10 | opossums ≥ 5 or ever crafted | Opossum production ×(1 + squads) (additive: 1 squad ×2, 2 squads ×3…) |
| `perfume` | Perfumes / Perfumes | 🌸 | 5 🦨 | 50 🍾 | 1.6 | 10 | skunks ≥ 1 or ever crafted | Secondary yields ×(1 + 0.5 × perfumes); all trash ×(1 + 0.1 × perfumes) — people throw out clothes and still-usable stuff |
| `cart` | Carrito del súper / Shopping Cart | 🛒 | 2 🦝 | 30 👕 + 30 📰 | 1.5 | 15 | paper ≥ 10 or ever crafted | Click ×(1 + 0.5 × carts) |
| `gang` | Banda mixta / Mixed Gang | 🎒 | 3 🦝 + 3 🐀 + 1 🦨 | 150 👕 + 150 📰 + 30 🍾 | 1.5 | 10 | ≥ 1 Feast ever | +2,500 trash/s (×2^Megaphone) |
| `truck` | Camión robado / Stolen Garbage Truck | 🚛 | 5 🦝 + 5 🐀 + 2 🦨 | 500 👕 + 500 📰 + 100 🍾 | 2.5 | 5 | ≥ 3 Feasts ever | All trash ×2 (multiplicative per truck) |

"Ever crafted" = lifetime stat `stats.crafts[id] > 0`.

## 7. Research (PASSIVE)

Cost of next level: `ceil(baseCost × growth^level × researchCostMult)` (`researchCostMult` = 0.1 after *Amnesia*). Visible when run total ≥ 25% of the next level's cost **and** its prerequisite is met (or level > 0). Lost on Feast unless *Raccoon memory*; lost on Harvest unless *Roots*.

| id | ES / EN | Icon | baseCost | growth | cap | Prereq | Effect per level |
|---|---|---|---|---|---|---|---|
| `gloves` | Guantes de fregar / Rubber Gloves | 🧤 | 150 | 12 | 5 | — | Click ×1.5 |
| `flashlight` | Linterna / Flashlight | 🔦 | 450 | 12 | 5 | opossum ≥ 1 | Opossum production (trash and dirty paper) ×1.5 |
| `bags` | Bolsas de tela / Tote Bags | 👜 | 300 | 15 | 4 | — | Clothes ×2 |
| `filing` | Archivador / Filing Cabinet | 🗄️ | 750 | 15 | 4 | opossum ≥ 1 | Paper ×2 |
| `magnifier` | Lupa / Magnifying Glass | 🔍 | 3,000 | 15 | 4 | skunk ≥ 1 | Glass ×2 |
| `lining` | Forro polar / Fleece Lining | 🧶 | 3,000 | 12 | 5 | coat ≥ 1 | Coat production ×1.5 |
| `map` | Mapa del barrio / Neighbourhood Map | 🗺️ | 7,500 | 10 | 6 | — | All trash ×1.25 |
| `flyers` | Folletos de reclutamiento / Recruitment Flyers | 📄 | 1,500 | 10 | 5 | — | Hire costs ×0.9 |
| `whistle` | Silbato / Whistle | 📯 | 4,500 | 8 | 4 | skunk ≥ 1 | Skunk patrol +10 s |
| `nap` | Siesta de mofeta / Skunk Nap | 💤 | 4,500 | 8 | 4 | skunk ≥ 1 | Skunk cooldown −10 s |
| `sticky` | Patas pegajosas / Sticky Paws | 🍯 | 15,000 | 10 | 5 | — | Each click also gives 2% of passive trash/s |
| `megaphone` | Megáfono / Megaphone | 📣 | 1.5e6 | 20 | 4 | gang ≥ 1 | Mixed Gang production ×2 |

## 8. Random events

- **Timing:** the first event fires at **2:30** of total game time. Then every **uniform(240, 480) s** × 0.8^(*Keen nose* level) — about 9–10 events per hour (sim: 10 in the first hour). The countdown runs on total game time: Feasts, Harvests and starting/completing a challenge never reset or delay it (it only pauses while a good event card is waiting). Events never fire during offline catch-up.
- **The very first event is always good** (state starts with `lastKind = 'bad'`). **Never two bad events in a row:** after a bad event, only good events are eligible. Weights: good total 60, bad total 56 (14 each). Because a bad event is always followed by a good one, the observed ratio is ≈ **2.2:1** good:bad (sim: 753:358 = 2.1:1 over 10 seeds × 8 h).
- **Good events** appear as a clickable card ("¡Recoger!" / "Grab it!") that waits **60 s** (+30 s per *Keen nose* level). Unclaimed → lost. *Event catcher* (grape item) auto-claims. While a good event is waiting, no new event is rolled.
- **Bad events** apply immediately and show a card (click to dismiss) with what was lost / the debuff bar.
- **Protection rules:** losses are always a fraction of what you have, capped at **25%**; a creature type is never reduced to 0 and never touched below 4 units; fixed-loss events (`storm`, `animalControl`) require at least 1 Feast ever. Timed effects show a chip with a shrinking duration bar.
- `income` below = passive trash/s + click value × (auto-clicks/s + 1), at the moment the event fires.
- *Lucky streak* (grape item): good instant gains ×2 and good durations ×1.5.

| id | Kind | Weight | ES / EN | Effect | Duration | Guard |
|---|---|---|---|---|---|---|
| `abandonedHouse` | good | 10 | Casa abandonada / Abandoned House | +max(100, 180 × income) trash; +max(10, 120 s of each secondary rate) clothes, paper, glass ("took everything") | instant | — |
| `lessRecycling` | good | 10 | La gente recicla menos / People Recycle Less | Passive trash ×3 | 120 s | — |
| `brokenTruck` | good | 8 | Camión averiado / Garbage Truck Broke Down | Click ×7 and passive ×2 | 60 s | — |
| `newFriends` | good | 8 | Nuevos amigos / New Friends | Free creatures: +max(1, floor(10% owned)) raccoons; same for opossums if opossums visible; +1 skunk if you own ≥1 | instant | — |
| `fleaMarket` | good | 6 | Mercadillo / Flea Market | +max(25, 300 s of rate) clothes and paper | instant | — |
| `parkParty` | good | 6 | Botellón en el parque / Party in the Park | +max(20, 25% of current glass + 10 × skunks) glass | instant | — |
| `fullMoon` | good | 6 | Luna llena / Full Moon | All trash ×2 | 300 s | — |
| `neighbourMoving` | good | 6 | El vecino se muda / Neighbour Moving Out | +max(10, 50% of current) clothes, paper and glass | instant | — |
| `animalControl` | bad | 14 | Control de animales / Animal Control | Captures floor(15%) of your opossums (≥1, ≤25%, never the last) — "they took an opossum squad on patrol" | instant | opossum ≥ 4, Feasts ≥ 1 |
| `recyclingDay` | bad | 14 | Día Mundial del Reciclaje / World Recycling Day | Passive trash ×0.5, secondary yields ×0.5 | 180 s | — |
| `orangeCat` | bad | 14 | Gato naranja / Orange Cat | Click ×0.25 (cleared if you release the skunks) | 120 s | — |
| `storm` | bad | 14 | Tormenta / Storm | Lose min(60 × passive trash/s, 25% of current trash) | instant | Feasts ≥ 1 |

Effects with the same id refresh their duration (no stacking); different effects multiply.

## 9. Challenges

- Tab **Retos / Challenges** appears after the first Feast. One challenge at a time.
- **Start** = performs a Feast (awarding tangerines if gain ≥ 1) and then applies the restriction to the new run. The UI shows the pending tangerines in the confirm dialog.
- **Complete** = the run total reaches the goal → reward granted forever and the run **ends with an automatic Feast**: the normal Feast gain for that run is awarded (topped up to at least 3 🍊) and the run resets, so everything bought during the challenge is lost. Toast "challenge complete (+N 🍊)".
- **No unspent boosts:** while a challenge is active the unspent-tangerine and unspent-grape boosts (trash and tangerine gain) are ×1. Permanent upgrades (shops, monument, achievements, challenge rewards) still apply.
- **Abandon** = restriction lifted, no reset, no reward. Feast or Harvest during a challenge abandons it.
- Rewards are permanent (survive every reset).

| # | id | ES / EN | Unlock | Restriction | Goal (run total) | Reward |
|---|---|---|---|---|---|---|
| 1 | `strike` | Huelga de patas / Paw Strike | 1 Feast | Clicks (manual and auto) give **no trash** (they still give clothes). Start with 15 free opossums. Only passive income | 1.5e5 | **Base click ×2** ("+100% base click gain") |
| 2 | `diet` | Dieta estricta / Strict Diet | 3 Feasts | All trash gains ×0.1 (−90%) | 4e4 | All trash ×3 |
| 3 | `raccoonsOnly` | Solo mapaches / Raccoons Only | 5 Feasts | Cannot hire opossums or skunks | 1e8 | Coat needs 2 raccoons instead of 3 and produces ×2 |
| 4 | `recycling` | Semana del Reciclaje / Recycling Week | 8 Feasts | No clothes, paper or glass at all (no recipes); clicks ×0.5 | 5e8 | Recipe trash-type costs ×0.75 and secondary yields ×2 |
| 5 | `inflation` | Inflación vecinal / Neighbourhood Inflation | 1 Harvest | Creature cost growth +0.10 | 1e9 | Creature cost growth −0.02 |
| 6 | `amnesia` | Amnesia / Amnesia | 2 Harvests | No research (kept levels count as 0) | 3e9 | Research costs ×0.1 and tangerine gain ×2 |

Goals scale with the record run: goal = max(base goal, fraction × stats.bestRunTotal), fixed when the challenge starts (fractions: strike 0.5, diet 0.1, raccoonsOnly 1, recycling 0.4, inflation 1, amnesia 0.5). A challenge started late, after big grape upgrades, is no longer instant. Completion pays at least CONFIG.CHALLENGE.minTangerines (3) tangerines. Sim run lengths (min / median): cps 1 ≥ 1:43; cps 2.5 ≥ 4:45, medians 7–14 min; cps 5 medians ≥ 1:37 but single seeds of Recycling can still finish in ~25 s, and very fast clickers (8/s) can still blitz Raccoons Only and Inflation.

## 10. Prestige layers

Helpers: `softcap(x, c) = x ≤ c ? x : c × sqrt(x / c)` (skunks); `softcapLog(x, c) = x ≤ c ? x : c × (1 + ln(x / c))` (unspent tangerines and grapes — logarithmic so the two layers cannot feed each other into a runaway).

### 10.1 Layer 1 — Feast (Festín) → Tangerines 🍊

- **Gain:** `floor( softcap( sqrt(runTotal / 1e6) × tangerineMult, feastCap ) )`. With mult 1: 1M → 1, 4M → 2, 9M → 3, 25M → 5, 100M → 10, 1e9 → 31, 1e10 → 63 (softcapped from 100), 1e14 → 632 (instead of 10,000).
  `tangerineMult` = (1 + 0.1 × softcapLog(grapes, 20)) × 2^Bunch × 1.25^monumentStage × (2 if *Amnesia* done).
  **Feast softcap** `feastCap` = 40 × 4^Basket × 2^monumentStage: above it the gain only grows with the square root (≈ runTotal^¼), so a bigger run still pays but tangerines no longer scale almost without limit. The cap rises with the grape item *Basket* and with every Golden Dumpster stage.
- **Next tangerine at:** runTotal = 1e6 × (r / tangerineMult)^2 with y = gain + 1 and r = y if y ≤ cap, else y² / cap.
- A Feast that abandons a challenge (and the automatic Feast on completion) pays the normal gain, as if no challenge were active.
- **Available** when gain ≥ 1. Shows "+N 🍊 (next at X)".
- **Resets:** trash, clothes, paper, glass, run total, run time, creatures (to 1 raccoon + Big family bonus), crafted items, research (unless *Raccoon memory*), skunk patrol state, active challenge. Den keeps 10/20% of creatures and crafted items.
- **Keeps:** tangerines, tangerine shop, everything grape-layer, achievements, stats, events timer and active event effects, completed challenges.
- **Unspent boost:** all trash ×(1 + 0.05 × softcapLog(tangerines, 100)). 20 unspent = ×2, 100 = ×6, 1,000 = ×17.5, 1e6 = ×52.

### 10.2 Layer 2 — Harvest (Vendimia) → Grapes 🍇

- **Gain:** `floor( cbrt( (tangerinesCycle + pendingFeastGain) / 15 ) )`. `tangerinesCycle` = tangerines earned by Feasts and the Orchard since the last Harvest (spent ones included; Cellar starting tangerines excluded). The pending Feast gain is included so the player never needs to Feast first. 15 → 1, 120 → 2, 405 → 3, 15,000 → 10.
- **Next grape at:** cycle = 15 × (gain + 1)³.
- **Tab visible** when tangerinesCycle ≥ 10 or Harvests ≥ 1. Available when gain ≥ 1.
- **Resets:** everything a Feast resets + tangerines (to Cellar amount), tangerinesCycle (and the Orchard's fractional remainder), tangerine shop (automation items kept with *Heritage*), research (unless *Roots*).
- **Keeps:** grapes, grape shop, monument, achievements, stats, completed challenges.
- **Unspent boost:** all trash ×(1 + 0.25 × softcapLog(grapes, 20)) and tangerine gain ×(1 + 0.1 × softcapLog(grapes, 20)). 4 grapes = ×2 trash / ×1.4 tangerines; 20 = ×6 / ×3; 1,000 = ×25.6 / ×10.8.

### 10.3 Tangerine shop (cost list = one entry per level)

| id | ES / EN | Costs 🍊 | Effect per level | Category |
|---|---|---|---|---|
| `paws` | Patitas rápidas / Quick Paws | 1, 2, 4, 8, 16 | Click ×2 | boost |
| `secondhand` | Abrigos de segunda mano / Second-hand Coats | 1, 3 | Coat clothes cost ×0.5 ("cheaper raccoon-in-coat") | boost |
| `family` | Familia numerosa / Big Family | 2, 6, 18 | Each run starts with +2 raccoons and +2 opossums | boost |
| `pantry` | Despensa / Pantry | 2, 6, 20 | Each run starts with 500 / 20,000 / 500,000 trash (not counted in run total) | boost |
| `eye` | Ojo de mapache / Raccoon Eye | 3, 9, 27 | Secondary yields ×2 | boost |
| `ferment` | Fermentación / Fermentation | 3, 15, 75 | Passive trash ×3 | boost |
| `longNap` | Siesta larga / Long Nap | 5 | Offline efficiency +25 pp | automation |
| `nose` | Olfato fino / Keen Nose | 6, 30 | Event interval ×0.8, claim window +30 s | automation |
| `alarm` | Mofeta despertador / Skunk Alarm Clock | 8 | Auto-release skunks when ready (toggle) | automation |
| `autoOpossum` | Contratista de zarigüeyas / Opossum Contractor | 10 | Auto-hire opossums (toggle) | automation |
| `autoRaccoon` | Contratista de mapaches / Raccoon Contractor | 15 | Auto-hire raccoons (toggle) | automation |
| `autoSkunk` | Contratista de mofetas / Skunk Contractor | 25 | Auto-hire skunks (toggle) | automation |
| `autoResearch` | Becario investigador / Research Intern | 40 | Auto-buy research (toggle) | automation |
| `memory` | Memoria de mapache / Raccoon Memory | 60 | **Keep research on Feast** | automation |
| `workshop` | Taller automático / Auto Workshop | 100 | Auto-craft recipes (per-recipe toggle) | automation |

"automation" items are the ones *Heritage* keeps across Harvest. Auto-hire buys one unit at a time while its cost ≤ 50% of current trash (leaves room for manual choices); auto-research buys the cheapest visible research while affordable; auto-craft crafts at most one of each enabled recipe per tick.

### 10.4 Grape shop

| id | ES / EN | Costs 🍇 | Effect per level |
|---|---|---|---|
| `must` | Mosto / Grape Must | 1, 3, 9, 27, 81 | All trash ×2 |
| `bunch` | Racimo / Bunch | 1, 4, 16, 64 | Tangerine gain ×2 |
| `basket` | Cesta grande / Big Basket | 2, 6, 20, 60 | Feast softcap ×4 (tangerine gain keeps growing linearly for longer) |
| `heritage` | Herencia / Heritage | 2 | Keep tangerine *automation* items on Harvest |
| `cellar` | Bodega / Wine Cellar | 2, 8, 32 | Each Harvest cycle starts with 10 / 50 / 250 unspent tangerines |
| `catcher` | Atrapa-eventos / Event Catcher | 3 | Auto-claim good events (toggle) |
| `luckyStreak` | Buena racha / Lucky Streak | 4 | Good events: instant gains ×2, durations ×1.5 |
| `autoFeast` | Festín automático / Auto Feast | 5 | Auto-Feast when gain ≥ threshold × max(1, unspent tangerines), run ≥ 60 s, no challenge active. Threshold selectable 0.5 / 1 / 2 / 4 (default 1) |
| `den` | Guarida / Den | 6, 20 | Keep 10% / 20% of creatures and crafted items on Feast |
| `roots` | Raíces / Roots | 10 | Keep research on Harvest |
| `orchard` | Huerto / Orchard | 25, 80, 250 | Passively earn 1% / 2% / 4% of the current Feast gain as tangerines every second, without resetting (whole tangerines only; counts toward the Harvest cycle and stats; not during challenges, not offline) |

### 10.5 Long-term milestone — El Contenedor Dorado (The Golden Dumpster)

10 stages bought with grapes: **3, 10, 25, 50, 90, 150, 240, 360, 520, 750**. Each stage: all trash ×2, tangerine gain ×1.25 and Feast softcap ×2. The 10th stage crowns you **Rey/Reina del Callejón (Alley Monarch)**: a celebration screen and a permanent crown on the raccoon; the game continues. Shown in the Harvest tab from the first Harvest, and in the goal bar afterwards.

## 11. Achievements (33)

Each achievement: **+2% all trash** (additive: ×(1 + 0.02 × count)). Some unlock QoL/automation.

| id | Condition | Unlock |
|---|---|---|
| `firstRummage` | 1 click | — |
| `clicks100` | 100 clicks | — |
| `clicks2500` | 2,500 clicks | **Intern raccoon**: 1 auto-click/s |
| `clicks15000` | 15,000 clicks | **Night shift**: +2 auto-clicks/s (3 total) |
| `trash1k` | 1e3 lifetime trash | — |
| `trash100k` | 1e5 lifetime trash | — |
| `trash10m` | 1e7 lifetime trash | — |
| `trash1b` | 1e9 lifetime trash | — |
| `trash1t` | 1e12 lifetime trash | — |
| `trash1qa` | 1e15 lifetime trash | — |
| `raccoons10` | own 10 raccoons | — |
| `raccoons50` | own 50 raccoons | — |
| `opossums25` | own 25 opossums | **Bulk hire** (×10 / Max buttons) |
| `opossums100` | own 100 opossums | — |
| `skunks10` | own 10 skunks | — |
| `skunkUses10` | release skunks 10 times | — |
| `firstCoat` | craft 1 Coat | — |
| `crafts10` | 10 crafts (lifetime) | **Bulk craft** (×Max) |
| `crafts100` | 100 crafts | — |
| `firstSquad` | craft 1 Squad | — |
| `firstPerfume` | craft 1 Perfume | — |
| `firstTruck` | craft 1 Truck | — |
| `firstFeast` | 1 Feast | **Goal ETA** (goal bar shows time remaining) |
| `feasts10` | 10 Feasts | — |
| `tangerines100` | 100 tangerines earned (lifetime) | — |
| `firstHarvest` | 1 Harvest | — |
| `grapes10` | 10 grapes earned (lifetime) | — |
| `challenge1` | 1 challenge completed | — |
| `challenge4` | 4 challenges completed | — |
| `firstEvent` | see 1 event | **Event log** panel |
| `goodEvents10` | claim 10 good events | — |
| `survivor` | suffer 5 bad events | — |
| `hourPlayed` | 1 h total play time | **Offline +25 pp** |

## 12. Offline progress

On load, if ≥ 60 s passed (cap 8 h): grant passive trash/s × seconds × efficiency, plus auto-clicks × click value, plus paper (opossums) and clothes (coats) at the same efficiency; computed **without** temporary effects or skunk patrol. Efficiency = 50% (+25% *Long nap*, +25% *hourPlayed*). Timers (effects, skunk cooldown, event countdown) advance; event countdown never drops below 30 s; no automation runs offline. A "Welcome back" card shows the gains.

## 13. UI layout

Single page, three regions, responsive (stacks vertically < 900 px).

1. **Top bar** — title + raccoon logo; resource bar: 🗑️ trash (big) with "/s" and "/click"; 👕 📰 🍾 (each hidden until first obtained); 🦝 🐀 🦨 counts; 🍊 and 🍇 with the current boost tooltip (hidden until unlocked). Save indicator.
2. **Goal bar** (full width under the top bar) — label, progress bar, `cur / target`, ETA once `goalEta` unlocked. Goal order: active challenge goal → before first Feast: 1K, 10K, 100K, then "First tangerine (1M)" → before first Harvest: "First grape" (cycle + pending vs 15) → Golden Dumpster next stage → "Alley Monarch!" (complete).
3. **Left column — the alley**: big clickable dumpster with the raccoon (floating "+N" numbers, rare clothes 👕 pop), skunk button with duration/cooldown bar, active effect chips (icon + shrinking bar + seconds), event card stack (top-right of the page, max 3 visible).
4. **Right column — tabs** (a tab appears when unlocked; new tab gets a dot):
   - **Pandilla / Gang** — creatures: icon, name, owned, effect, hire ×1/×10/Max (bulk after achievement), cost in red when unaffordable.
   - **Taller / Workshop** — recipes with ingredient chips (have/need), `(X/Y)`, effect, Craft button; auto-craft toggles once *Auto workshop*.
   - **Investigación / Research** — research cards with `(X/Y)`, next cost, effect now → next.
   - **Festín / Feast** — big Feast button with "+N 🍊, next at X", unspent-boost line, tangerine shop grid, automation toggles.
   - **Vendimia / Harvest** — Harvest button, grape shop, Golden Dumpster progress (10 pips).
   - **Retos / Challenges** — 6 cards: locked (with unlock condition), available (Start), active (progress bar + Abandon), completed (✓ + reward).
   - **Logros / Achievements** — grid, locked show condition, total bonus.
   - **Estadísticas / Stats** — clicks, lifetime trash, play time, feasts, harvests, best run, event log (after `firstEvent`).
   - **Opciones / Options** — language, theme, music and SFX sliders, number notation, export/import save (base64), hard reset (double confirm).
5. **Toasts** bottom-centre: achievements, challenge complete, offline gains.

## 14. Art direction

Mood: a cozy, slightly grimy alley at 2 a.m. Sodium streetlight glow on wet bricks, steam from a grate, a moon peeking over fire escapes. Hand-made feel: cards look like cardboard or taped paper scraps, slightly rotated (±0.6°), dashed "tape" corners, soft paper shadows, chunky rounded buttons like bottle caps. Emoji icons for MVP.

Palette (default theme **noche**):

| Role | Hex |
|---|---|
| Background night | `#1b1f3b` |
| Panel (wet asphalt) | `#2a2f4f` |
| Card (cardboard) | `#3a3550` with border `#5a4f6e` |
| Brick accent | `#7a4a3a` |
| Streetlight amber (primary action) | `#f2a541` |
| Dumpster green (positive) | `#5fa35f` |
| Raccoon grey (text muted) | `#a7a9b4` |
| Text | `#f1ece2` |
| Tangerine | `#ff8c2a` |
| Grape | `#9b6bd1` |
| Glass teal | `#59c3c3` |
| Paper beige | `#d9cba3` |
| Clothes denim | `#6f8fc9` |
| Bad event red | `#e0605a` |

Themes: `noche` (default), `farola` (warm amber streetlight, sepia), `amanecer` (dawn: light lilac/peach background, dark text), `contraste` (high contrast black/yellow, no rotation, for accessibility). Fonts: headings `"Segoe Print", "Bradley Hand", "Comic Sans MS", cursive`; body `system-ui, sans-serif`. No external assets (works from `file://`).

Audio: procedural lo-fi "alley jazz" (soft minor-7th pads, plucked walking bass, brushed hi-hat, rare trash-lid clank); a layer of instruments is added after the first Feast and another after the first Harvest. Separate music/SFX volume; suspended when the tab is hidden.

## 15. Pacing plan (reference bot: 2.5 manual clicks/s, greedy; see ARCHITECTURE §9)

Calibrated with `tools/sim.js` (10 seeds × 8 h, medians; balance pass 2 after playtest): first Feast 9:00, first Harvest 51:46 (was 1:11:54), Paw Strike done 27:46, 7 Feasts before the first Harvest, 19 Feasts and 8 Harvests by 2 h, Golden Dumpster stage 1 at 2:05 and stage 10 at ≈ 6:10, 10 events in the first hour. No 3-minute window outside a prestige grows trash/s beyond its previous record by more than ×12. At 1 click/s: 13:25 / 1:22:28 (stage 10 ≈ 7:23); at 5 clicks/s: 7:19 / 35:37 (stage 10 ≈ 5:33).

| Minute | What the player does |
|---|---|
| 0 | One raccoon, 1 trash per click. Hires a 2nd raccoon at 25. Clothes trickle in (0.1/click). |
| 1–3 | First opossums (60) → passive trash and paper. Research tab at 100 lifetime trash; Rubber gloves. First **Coat** (3 raccoons + 10 clothes): "wait, I can spend my raccoons?" Skunks unlock at 2,000 run trash. |
| 3–6 | First patrol → first glass. First Cart, Squad and Perfume. |
| 2:30 | **First event (always good)**; then one every 4–8 min. Map, Flyers research. |
| 8–10 | Run total hits 1M → **first Feast**, 1 🍊. Challenges tab appears; Paw Strike available. |
| 18–28 | 2nd Feast starts Paw Strike (passive only, 15 free opossums, 150K): done ≈ 28 min (run ≈ 10 min) → base click ×2; the run ends with an automatic Feast. |
| 30–45 | 3rd Feast; Strict Diet (×0.1, 40K, ≈ 6 min) done ≈ 41 min → all trash ×3. Feasts give 2–6 🍊. |
| 45–55 | Runs of ~3 min, Feasts of 6–20 🍊; Raccoons Only (100M, ≈ 7 min). Harvest tab visible (cycle ≥ 10). **First Harvest** ≈ 52 min (cycle ≥ 15 → 1 🍇) → Grape Must. |
| 55–100 | Inflation, Recycling Week and Amnesia (each 4–10 min, each ending in a Feast); Harvests 2–5 (1–3 🍇), Bunch, Basket. |
| 100–125 | Harvests every ~5–10 min with 4, 6, 9, 14 🍇; **Golden Dumpster stage 1** (3 🍇) ≈ 2:05. |
| 125–370 | Harvests every ~10–20 min (20–50 🍇, then hundreds once the monument and Basket raise the Feast softcap); Orchard; stages 3–4 ≈ 3:00–3:30, stages 5–8 ≈ 4:30–5:30 → **Alley Monarch ≈ 6:10**. Afterwards the game continues (endless; the Feast softcap and logarithmic unspent boosts keep the numbers sane). |
