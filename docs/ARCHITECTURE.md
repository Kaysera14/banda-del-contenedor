# La Banda del Contenedor — Technical Contract

This document is the single source of truth for the parallel build. Every agent builds **only** from GDD.md + this file. If they disagree, **this file wins**. Code, ids and comments in English; player-facing text only through `i18n.js`.

---

## 1. Files, load order, ownership

```
banda-del-contenedor/
  index.html      static markup skeleton, loads CSS + scripts in order below      (UI agent)
  style.css       layout, themes via [data-theme], hand-made look                 (UI agent)
  data.js         CONFIG + all content tables. No logic except tiny helpers.      (engine agent)
  engine.js       pure game logic: state, formulas, tick. No DOM, no Date.now()   (engine agent)
                  except inside serialize() — see §4.14. Runs in browser and Node.
  i18n.js         I18N dictionaries {es, en}, t(), LANGS                         (i18n agent)
  music.js        procedural Web Audio music + SFX, Music global                 (audio agent)
  feedback-config.js  FEEDBACK global: the Google Form the Feedback tab posts to (UI agent)
  game.js         DOM, rendering, input, loop, save/load, settings, notifications (UI agent)
  tools/sim.js    Node balance simulator with a greedy bot                       (sim agent)
  docs/GDD.md, docs/ARCHITECTURE.md
```

`index.html` script order (classic scripts, no modules, no build step, works from `file://`):

```html
<link rel="stylesheet" href="style.css">
<script src="data.js"></script>
<script src="engine.js"></script>
<script src="i18n.js"></script>
<script src="music.js"></script>
<script src="feedback-config.js"></script>
<script src="game.js"></script>
```

### 1.1 Dual browser/Node pattern (mandatory for data.js and engine.js)

```js
// data.js
(function (root) {
  'use strict';
  const CONFIG = { /* §3.1 */ };
  // ... tables ...
  const DATA = { CONFIG, RESOURCES, CREATURES, RECIPES, RESEARCH, TSHOP, GSHOP, MONUMENT,
                 CHALLENGES, EVENTS, ACHIEVEMENTS, QOL, softcap, softcapLog };
  if (typeof module !== 'undefined' && module.exports) module.exports = DATA;
  else root.DATA = DATA;
})(this);

// engine.js
(function (root) {
  'use strict';
  const DATA = (typeof module !== 'undefined' && module.exports) ? require('./data.js') : root.DATA;
  const { CONFIG, CREATURES /* ... */ } = DATA;
  // ... functions ...
  const Engine = { /* every public function of §4 */ };
  if (typeof module !== 'undefined' && module.exports) module.exports = Engine;
  else root.Engine = Engine;
})(this);
```

Browser globals: `DATA`, `Engine`, `I18N`, `t`, `LANGS`, `Music`. Node: `const DATA = require('../data.js'); const Engine = require('../engine.js');`.

Rules for engine.js: no DOM, no `Math.random` (randomness only through the injected `rng`), no `Date.now()` except `serialize` stamping `lastSave` (§4.14). All functions mutate the passed `state` in place and return the documented value. Lookup by id uses maps built once (`const CRE = Object.fromEntries(CREATURES.map(c => [c.id, c]))`, etc.).

---

## 2. Glossary of ids

- Resources: `trash`, `clothes`, `paper`, `glass`, `tangerine`, `grape`
- Creatures: `raccoon`, `opossum`, `skunk`
- Recipes: `coat`, `squad`, `perfume`, `cart`, `gang`, `truck`
- Research: `gloves`, `flashlight`, `bags`, `filing`, `magnifier`, `lining`, `map`, `flyers`, `whistle`, `nap`, `sticky`, `megaphone`
- Tangerine shop (`TSHOP`): `paws`, `secondhand`, `family`, `pantry`, `eye`, `ferment`, `longNap`, `nose`, `alarm`, `autoOpossum`, `autoRaccoon`, `autoSkunk`, `autoResearch`, `memory`, `workshop`
- Grape shop (`GSHOP`): `must`, `bunch`, `basket`, `heritage`, `cellar`, `catcher`, `luckyStreak`, `autoFeast`, `den`, `roots`, `orchard`
- Challenges: `strike`, `diet`, `raccoonsOnly`, `recycling`, `inflation`, `amnesia`
- Events: `abandonedHouse`, `lessRecycling`, `brokenTruck`, `newFriends`, `fleaMarket`, `parkParty`, `fullMoon`, `neighbourMoving`, `animalControl`, `recyclingDay`, `orangeCat`, `storm`
- QoL unlock keys: `autoClick1`, `autoClick2`, `bulkHire`, `bulkCraft`, `goalEta`, `eventLog`, `offline25`
- Effect modifier keys: `click`, `passive`, `secondary`, `all`
- Prestige actions: `feast` (Festín, layer 1), `harvest` (Vendimia, layer 2)

---

## 3. data.js — full contents

Type this in verbatim (formatting free). All balance numbers live here.

### 3.1 CONFIG

```js
// ===================== CONFIG: global balance =====================
const CONFIG = {
  SAVE_VERSION: 1,
  SAVE_KEY: 'bandaContenedor.save',
  SETTINGS_KEY: 'bandaContenedor.settings',
  TICK_HZ: 10,                 // game.js calls Engine.tick 10×/s with dt = 0.1 (dt capped at 1)
  AUTOSAVE_SECONDS: 60,

  OFFLINE: { minSeconds: 60, maxSeconds: 8 * 3600, baseEfficiency: 0.5, longNapBonus: 0.25, achBonus: 0.25, minEventCountdown: 30 },

  CLICK: { trashPerRaccoon: 1, clothesPerClick: 0.1, stickyPassiveFraction: 0.02 },
  AUTO_CLICKS: { autoClick1: 1, autoClick2: 2 },   // clicks/s granted by QoL unlocks (additive)

  SKUNK: {
    duration: 30, cooldown: 90,          // cooldown starts when the patrol ends
    whistleSeconds: 10, napSeconds: 10,  // per research level (+duration / −cooldown)
    trashPerSkunk: 0.1, countSoftcap: 10,   // +10% per skunk up to 10, then square-root (diminishing)
    glassPerSkunk: 0.2, clothesPaperMult: 2,
  },

  ACH_BONUS: 0.02,             // +2% all trash per achievement (additive)

  // gain = softcap((runTotal/base)^(1/exponent) × tangerineMult, feastSoftcap): above the cap the gain grows with the
  // square root (so ∝ runTotal^(1/4)). Cap = softcap × basketMult^G(basket) × MONUMENT.feastCapMult^stage.
  TANGERINE: { base: 1e6, exponent: 2, boostPer: 0.05, boostSoftcap: 100, softcap: 40 },
  GRAPE:     { base: 15, exponent: 3, trashBoostPer: 0.25, tangerineBoostPer: 0.1, boostSoftcap: 20 },

  EVENTS: {
    firstAt: 150,              // seconds of state.time for the first event
    minInterval: 240, maxInterval: 480,   // ≈ 9–10 events per hour (countdown pauses while a good event waits)
    claimWindow: 60,
    noseIntervalMult: 0.8, noseClaimBonus: 30,
    lossCapFraction: 0.25,     // never lose more than 25% of anything
    minCreaturesForLoss: 4,
    luckyInstantMult: 2, luckyDurationMult: 1.5,
    logSize: 20,
  },

  AUTO: { hireBudgetFraction: 0.5, feastMinRunTime: 60, feastThresholds: [0.5, 1, 2, 4], feastDefaultThreshold: 1 },

  VISIBILITY: {                // UI unlock thresholds (engine exposes them via isUnlocked)
    researchTabLifetime: 100,  // lifetime trash
    feastTabRunTotal: 1e5,     // or feasts ≥ 1
    harvestTabCycle: 10,       // tangerinesCycle, or harvests ≥ 1
    researchVisibleFraction: 0.25,
  },

  GOALS_EARLY: [1e3, 1e4, 1e5, 1e6],   // goal bar before first Feast (1e6 = first tangerine)
};

// Softcap: linear up to c, then square-root growth.
function softcap(x, c) { return x <= c ? x : c * Math.sqrt(x / c); }
// Log softcap: linear up to c, then logarithmic growth (unspent-currency boosts: keeps the
// tangerine ⇄ grape layers from feeding each other into a runaway).
function softcapLog(x, c) { return x <= c ? x : c * (1 + Math.log(x / c)); }
```

### 3.2 RESOURCES

`{ id: string, icon: string, kind: 'main'|'secondary'|'prestige' }`

```js
const RESOURCES = [
  { id: 'trash',     icon: '🗑️', kind: 'main' },
  { id: 'clothes',   icon: '👕', kind: 'secondary' },
  { id: 'paper',     icon: '📰', kind: 'secondary' },
  { id: 'glass',     icon: '🍾', kind: 'secondary' },
  { id: 'tangerine', icon: '🍊', kind: 'prestige' },
  { id: 'grape',     icon: '🍇', kind: 'prestige' },
];
```

### 3.3 CREATURES

`{ id, icon, baseCost: number, growth: number, start: number, visibleAt: number /* runTotal */, trashPerSec: number, paperPerSec: number, clickPower: number }`

```js
// ===================== CONFIG: creatures =====================
const CREATURES = [
  { id: 'raccoon', icon: '🦝', baseCost: 25,  growth: 1.22, start: 1, visibleAt: 0,    trashPerSec: 0, paperPerSec: 0,    clickPower: 1 },
  { id: 'opossum', icon: '🐀', baseCost: 60,  growth: 1.17, start: 0, visibleAt: 20,   trashPerSec: 1, paperPerSec: 0.02, clickPower: 0 },
  { id: 'skunk',   icon: '🦨', baseCost: 750, growth: 1.22, start: 0, visibleAt: 2000, trashPerSec: 0, paperPerSec: 0,    clickPower: 0 },
];
```

A creature is visible when `runTotal ≥ visibleAt` or `owned > 0` (and not blocked by the active challenge; blocked creatures are shown disabled with a lock).

### 3.4 RECIPES

`{ id, icon, creatures: {[creatureId]: n}, cost: {[resId]: n}, growth, cap, visible: {stat, n} | {any: [{stat,n},...]}, effect: {...} }`

Effect fields (engine interprets exactly these):
- `trashPerSec` — passive trash per item (before multipliers)
- `clothesPerSec` — clothes per item per second
- `opossumMultAdd` — opossum production ×(1 + value × count)
- `secondaryMultAdd` — secondaryMult ×(1 + value × count)
- `allMultAdd` — allMult ×(1 + value × count)
- `clickMultAdd` — click ×(1 + value × count)
- `allMultPow` — allMult × value^count

```js
// ===================== CONFIG: recipes =====================
const RECIPES = [
  { id: 'coat',    icon: '🧥', creatures: { raccoon: 3 }, cost: { clothes: 10 }, growth: 1.5, cap: 20,
    visible: { any: [{ stat: 'res.clothes', n: 5 }, { stat: 'crafts.coat', n: 1 }] },
    effect: { trashPerSec: 20, clothesPerSec: 0.1 } },
  { id: 'squad',   icon: '🐀', creatures: { opossum: 10 }, cost: { paper: 100 }, growth: 1.6, cap: 10,
    visible: { any: [{ stat: 'own.opossum', n: 5 }, { stat: 'crafts.squad', n: 1 }] },
    effect: { opossumMultAdd: 1 } },
  { id: 'perfume', icon: '🌸', creatures: { skunk: 5 }, cost: { glass: 50 }, growth: 1.6, cap: 10,
    visible: { any: [{ stat: 'own.skunk', n: 1 }, { stat: 'crafts.perfume', n: 1 }] },
    effect: { secondaryMultAdd: 0.5, allMultAdd: 0.1 } },
  { id: 'cart',    icon: '🛒', creatures: { raccoon: 2 }, cost: { clothes: 30, paper: 30 }, growth: 1.5, cap: 15,
    visible: { any: [{ stat: 'res.paper', n: 10 }, { stat: 'crafts.cart', n: 1 }] },
    effect: { clickMultAdd: 0.5 } },
  { id: 'gang',    icon: '🎒', creatures: { raccoon: 3, opossum: 3, skunk: 1 }, cost: { clothes: 150, paper: 150, glass: 30 }, growth: 1.5, cap: 10,
    visible: { any: [{ stat: 'feasts', n: 1 }] },
    effect: { trashPerSec: 2500 } },
  { id: 'truck',   icon: '🚛', creatures: { raccoon: 5, opossum: 5, skunk: 2 }, cost: { clothes: 500, paper: 500, glass: 100 }, growth: 2.5, cap: 5,
    visible: { any: [{ stat: 'feasts', n: 3 }] },
    effect: { allMultPow: 2 } },
];
```

### 3.5 RESEARCH

`{ id, icon, baseCost, growth, cap, prereq: {stat, n} | null, effect: {key: string, value: number} }`

Effect keys: `clickMult` (×value per level), `opossumMult`, `clothesMult`, `paperMult`, `glassMult`, `coatMult`, `allMult`, `hireCostMult`, `skunkDuration` (+value s/level), `skunkCooldown` (−value s/level), `stickyClick` (+value × level of passive/s per click), `gangMult`.

```js
// ===================== CONFIG: research (PASSIVE) =====================
const RESEARCH = [
  { id: 'gloves',     icon: '🧤', baseCost: 150,   growth: 12, cap: 5, prereq: null,                              effect: { key: 'clickMult',     value: 1.5 } },
  { id: 'flashlight', icon: '🔦', baseCost: 450,   growth: 12, cap: 5, prereq: { stat: 'own.opossum', n: 1 },   effect: { key: 'opossumMult',   value: 1.5 } },
  { id: 'bags',       icon: '👜', baseCost: 300,   growth: 15, cap: 4, prereq: null,                              effect: { key: 'clothesMult',   value: 2 } },
  { id: 'filing',     icon: '🗄️', baseCost: 750,   growth: 15, cap: 4, prereq: { stat: 'own.opossum', n: 1 },   effect: { key: 'paperMult',     value: 2 } },
  { id: 'magnifier',  icon: '🔍', baseCost: 3000,  growth: 15, cap: 4, prereq: { stat: 'own.skunk', n: 1 },     effect: { key: 'glassMult',     value: 2 } },
  { id: 'lining',     icon: '🧶', baseCost: 3000,  growth: 12, cap: 5, prereq: { stat: 'crafted.coat', n: 1 },  effect: { key: 'coatMult',      value: 1.5 } },
  { id: 'map',        icon: '🗺️', baseCost: 7500,  growth: 10, cap: 6, prereq: null,                              effect: { key: 'allMult',       value: 1.25 } },
  { id: 'flyers',     icon: '📄', baseCost: 1500,  growth: 10, cap: 5, prereq: null,                              effect: { key: 'hireCostMult',  value: 0.9 } },
  { id: 'whistle',    icon: '📯', baseCost: 4500,  growth: 8,  cap: 4, prereq: { stat: 'own.skunk', n: 1 },     effect: { key: 'skunkDuration', value: 10 } },
  { id: 'nap',        icon: '💤', baseCost: 4500,  growth: 8,  cap: 4, prereq: { stat: 'own.skunk', n: 1 },     effect: { key: 'skunkCooldown', value: 10 } },
  { id: 'sticky',     icon: '🍯', baseCost: 15000, growth: 10, cap: 5, prereq: null,                              effect: { key: 'stickyClick',   value: 0.02 } },
  { id: 'megaphone',  icon: '📣', baseCost: 1.5e6, growth: 20, cap: 4, prereq: { stat: 'crafted.gang', n: 1 },  effect: { key: 'gangMult',      value: 2 } },
];
```

(`whistle`/`nap` values duplicate CONFIG.SKUNK.whistleSeconds/napSeconds; the table value is authoritative.)

### 3.6 TSHOP (tangerine shop) and GSHOP (grape shop)

`{ id, icon, costs: number[] /* one per level; cap = costs.length */, category: 'boost'|'automation', effect: {key, value | values} }`

```js
// ===================== CONFIG: tangerine shop =====================
const TSHOP = [
  { id: 'paws',         icon: '🐾', costs: [1, 2, 4, 8, 16], category: 'boost',      effect: { key: 'clickMult',        value: 2 } },
  { id: 'secondhand',   icon: '🧥', costs: [1, 3],           category: 'boost',      effect: { key: 'coatClothesMult',  value: 0.5 } },
  { id: 'family',       icon: '👪', costs: [2, 6, 18],       category: 'boost',      effect: { key: 'startCreatures',   value: { raccoon: 2, opossum: 2 } } },
  { id: 'pantry',       icon: '🥫', costs: [2, 6, 20],       category: 'boost',      effect: { key: 'startTrash',       values: [500, 2e4, 5e5] } },
  { id: 'eye',          icon: '👁️', costs: [3, 9, 27],       category: 'boost',      effect: { key: 'secondaryMult',    value: 2 } },
  { id: 'ferment',      icon: '🫙', costs: [3, 15, 75],      category: 'boost',      effect: { key: 'passiveMult',      value: 3 } },
  { id: 'longNap',      icon: '😴', costs: [5],              category: 'automation', effect: { key: 'offlineBonus',     value: 0.25 } },
  { id: 'nose',         icon: '👃', costs: [6, 30],          category: 'automation', effect: { key: 'eventNose',        value: 1 } },
  { id: 'alarm',        icon: '⏰', costs: [8],              category: 'automation', effect: { key: 'autoSkunkPatrol',  value: 1 } },
  { id: 'autoOpossum',  icon: '📋', costs: [10],             category: 'automation', effect: { key: 'autoHire',         value: 'opossum' } },
  { id: 'autoRaccoon',  icon: '📋', costs: [15],             category: 'automation', effect: { key: 'autoHire',         value: 'raccoon' } },
  { id: 'autoSkunk',    icon: '📋', costs: [25],             category: 'automation', effect: { key: 'autoHire',         value: 'skunk' } },
  { id: 'autoResearch', icon: '🧑‍🔬', costs: [40],           category: 'automation', effect: { key: 'autoResearch',     value: 1 } },
  { id: 'memory',       icon: '🧠', costs: [60],             category: 'automation', effect: { key: 'keepResearchFeast', value: 1 } },
  { id: 'workshop',     icon: '🛠️', costs: [100],            category: 'automation', effect: { key: 'autoCraft',        value: 1 } },
];

// ===================== CONFIG: grape shop =====================
const GSHOP = [
  { id: 'must',        icon: '🍷', costs: [1, 3, 9, 27, 81], effect: { key: 'allMult',             value: 2 } },
  { id: 'bunch',       icon: '🍇', costs: [1, 4, 16, 64],    effect: { key: 'tangerineMult',       value: 2 } },
  { id: 'basket',      icon: '🧺', costs: [2, 6, 20, 60],    effect: { key: 'feastCapMult',        value: 4 } },
  { id: 'heritage',    icon: '📜', costs: [2],               effect: { key: 'keepTshopAutomation', value: 1 } },
  { id: 'cellar',      icon: '🛢️', costs: [2, 8, 32],        effect: { key: 'startTangerines',     values: [10, 50, 250] } },
  { id: 'catcher',     icon: '🥅', costs: [3],               effect: { key: 'autoClaimEvents',     value: 1 } },
  { id: 'luckyStreak', icon: '🍀', costs: [4],               effect: { key: 'luckyStreak',         value: 1 } },
  { id: 'autoFeast',   icon: '🍽️', costs: [5],               effect: { key: 'autoFeast',           value: 1 } },
  { id: 'den',         icon: '🏚️', costs: [6, 20],           effect: { key: 'keepFraction',        values: [0.1, 0.2] } },
  { id: 'roots',       icon: '🌱', costs: [10],              effect: { key: 'keepResearchHarvest', value: 1 } },
  { id: 'orchard',     icon: '🌳', costs: [25, 80, 250],     effect: { key: 'passiveTangerines',   values: [0.01, 0.02, 0.04] } },
];

// ===================== CONFIG: long-term milestone =====================
const MONUMENT = {
  id: 'goldenDumpster', icon: '🏆',
  costs: [3, 10, 25, 50, 90, 150, 240, 360, 520, 750],   // grapes per stage
  allMult: 2,            // per stage
  tangerineMult: 1.25,   // per stage
  feastCapMult: 2,       // per stage: Feast softcap (CONFIG.TANGERINE.softcap) ×2
};
```

### 3.7 CHALLENGES

`{ id, icon, unlock: {stat, n}, goal: number /* runTotal */, restrict: {...}, startBonus: {[creatureId]: n} | null, reward: {...} }`

Restriction fields: `noClickTrash` (bool), `trashMult` (number, applies to every trash gain incl. events), `noHire` (creatureId[]), `noSecondary` (bool), `growthAdd` (number), `noResearch` (bool).
Reward fields: `clickBaseMult`, `allMult`, `coatRaccoons` (replaces 3), `coatMult`, `recipeCostMult`, `secondaryMult`, `growthAdd`, `researchCostMult`, `tangerineMult`.

```js
// ===================== CONFIG: challenges =====================
const CHALLENGES = [
  { id: 'strike',       icon: '✋', unlock: { stat: 'feasts', n: 1 },   goal: 1.5e5, restrict: { noClickTrash: true },             startBonus: { opossum: 15 }, reward: { clickBaseMult: 2 } },
  { id: 'diet',         icon: '🥗', unlock: { stat: 'feasts', n: 3 },   goal: 4e4,   restrict: { trashMult: 0.1 },                 startBonus: null,           reward: { allMult: 3 } },
  { id: 'raccoonsOnly', icon: '🦝', unlock: { stat: 'feasts', n: 5 },   goal: 1e8,   restrict: { noHire: ['opossum', 'skunk'] },   startBonus: null,           reward: { coatRaccoons: 2, coatMult: 2 } },
  { id: 'recycling',    icon: '♻️', unlock: { stat: 'feasts', n: 8 },   goal: 5e8,   goalBestFraction: 0.4, restrict: { noSecondary: true, clickMult: 0.5 },              startBonus: null,           reward: { recipeCostMult: 0.75, secondaryMult: 2 } },
  { id: 'inflation',    icon: '📈', unlock: { stat: 'harvests', n: 1 }, goal: 1e9,   restrict: { growthAdd: 0.1 },                 startBonus: null,           reward: { growthAdd: -0.02 } },
  { id: 'amnesia',      icon: '❓', unlock: { stat: 'harvests', n: 2 }, goal: 3e9,   restrict: { noResearch: true },               startBonus: null,           reward: { researchCostMult: 0.1, tangerineMult: 2 } },
];
```

### 3.8 EVENTS

`{ id, icon, kind: 'good'|'bad', weight, guard: {stat, n}[] (all must hold), effect }`

Effect shapes:
- `{ type: 'instantIncome', seconds, min, secondarySeconds, secondaryMin }` — trash += max(min, seconds × income); each of clothes/paper/glass += max(secondaryMin, secondarySeconds × its current rate/s).
- `{ type: 'timed', duration, mods: {click?, passive?, secondary?, all?} }`
- `{ type: 'gift', fraction, min, skunk }` — raccoons += max(min, floor(fraction × owned)); opossums likewise if opossum visible; skunks += `skunk` if skunks owned ≥ 1.
- `{ type: 'secondaryIncome', resources, seconds, min }` — for each listed res: += max(min, seconds × rate).
- `{ type: 'glassGift', fractionOfCurrent, perSkunk, min }` — glass += max(min, fraction × glass + perSkunk × skunks).
- `{ type: 'secondaryFraction', fraction, min }` — each of clothes/paper/glass += max(min, fraction × current).
- `{ type: 'loseCreature', creature, fraction }` — see §4.9 caps.
- `{ type: 'loseTrash', seconds }` — trash −= min(seconds × passiveRate, lossCapFraction × trash).

```js
// ===================== CONFIG: events =====================
const EVENTS = [
  { id: 'abandonedHouse',  icon: '🏚️', kind: 'good', weight: 10, guard: [], effect: { type: 'instantIncome', seconds: 180, min: 100, secondarySeconds: 120, secondaryMin: 10 } },
  { id: 'lessRecycling',   icon: '🙈', kind: 'good', weight: 10, guard: [], effect: { type: 'timed', duration: 120, mods: { passive: 3 } } },
  { id: 'brokenTruck',     icon: '🚚', kind: 'good', weight: 8,  guard: [], effect: { type: 'timed', duration: 60, mods: { click: 7, passive: 2 } } },
  { id: 'newFriends',      icon: '🤝', kind: 'good', weight: 8,  guard: [], effect: { type: 'gift', fraction: 0.1, min: 1, skunk: 1 } },
  { id: 'fleaMarket',      icon: '🧺', kind: 'good', weight: 6,  guard: [], effect: { type: 'secondaryIncome', resources: ['clothes', 'paper'], seconds: 300, min: 25 } },
  { id: 'parkParty',       icon: '🎉', kind: 'good', weight: 6,  guard: [], effect: { type: 'glassGift', fractionOfCurrent: 0.25, perSkunk: 10, min: 20 } },
  { id: 'fullMoon',        icon: '🌕', kind: 'good', weight: 6,  guard: [], effect: { type: 'timed', duration: 300, mods: { all: 2 } } },
  { id: 'neighbourMoving', icon: '📦', kind: 'good', weight: 6,  guard: [], effect: { type: 'secondaryFraction', fraction: 0.5, min: 10 } },
  { id: 'animalControl',   icon: '🚐', kind: 'bad',  weight: 14, guard: [{ stat: 'own.opossum', n: 4 }, { stat: 'feasts', n: 1 }], effect: { type: 'loseCreature', creature: 'opossum', fraction: 0.15 } },
  { id: 'recyclingDay',    icon: '♻️', kind: 'bad',  weight: 14, guard: [], effect: { type: 'timed', duration: 180, mods: { passive: 0.5, secondary: 0.5 } } },
  { id: 'orangeCat',       icon: '🐈', kind: 'bad',  weight: 14, guard: [], effect: { type: 'timed', duration: 120, mods: { click: 0.25 } } },
  { id: 'storm',           icon: '⛈️', kind: 'bad',  weight: 14, guard: [{ stat: 'feasts', n: 1 }], effect: { type: 'loseTrash', seconds: 60 } },
];
```

### 3.9 ACHIEVEMENTS and QOL

`{ id, icon, stat, n, unlock: qolKey | null }`

```js
// ===================== CONFIG: achievements =====================
const ACHIEVEMENTS = [
  { id: 'firstRummage',  icon: '👆', stat: 'clicks',           n: 1,     unlock: null },
  { id: 'clicks100',     icon: '👆', stat: 'clicks',           n: 100,   unlock: null },
  { id: 'clicks2500',    icon: '🤖', stat: 'clicks',           n: 2500,  unlock: 'autoClick1' },
  { id: 'clicks15000',   icon: '🌙', stat: 'clicks',           n: 15000, unlock: 'autoClick2' },
  { id: 'trash1k',       icon: '🗑️', stat: 'lifetimeTrash',    n: 1e3,   unlock: null },
  { id: 'trash100k',     icon: '🗑️', stat: 'lifetimeTrash',    n: 1e5,   unlock: null },
  { id: 'trash10m',      icon: '🗑️', stat: 'lifetimeTrash',    n: 1e7,   unlock: null },
  { id: 'trash1b',       icon: '🗑️', stat: 'lifetimeTrash',    n: 1e9,   unlock: null },
  { id: 'trash1t',       icon: '🗑️', stat: 'lifetimeTrash',    n: 1e12,  unlock: null },
  { id: 'trash1qa',      icon: '🗑️', stat: 'lifetimeTrash',    n: 1e15,  unlock: null },
  { id: 'raccoons10',    icon: '🦝', stat: 'own.raccoon',      n: 10,    unlock: null },
  { id: 'raccoons50',    icon: '🦝', stat: 'own.raccoon',      n: 50,    unlock: null },
  { id: 'opossums25',    icon: '🐀', stat: 'own.opossum',      n: 25,    unlock: 'bulkHire' },
  { id: 'opossums100',   icon: '🐀', stat: 'own.opossum',      n: 100,   unlock: null },
  { id: 'skunks10',      icon: '🦨', stat: 'own.skunk',        n: 10,    unlock: null },
  { id: 'skunkUses10',   icon: '💨', stat: 'skunkUses',        n: 10,    unlock: null },
  { id: 'firstCoat',     icon: '🧥', stat: 'crafts.coat',      n: 1,     unlock: null },
  { id: 'crafts10',      icon: '🛠️', stat: 'craftsTotal',      n: 10,    unlock: 'bulkCraft' },
  { id: 'crafts100',     icon: '🛠️', stat: 'craftsTotal',      n: 100,   unlock: null },
  { id: 'firstSquad',    icon: '🐀', stat: 'crafts.squad',     n: 1,     unlock: null },
  { id: 'firstPerfume',  icon: '🌸', stat: 'crafts.perfume',   n: 1,     unlock: null },
  { id: 'firstTruck',    icon: '🚛', stat: 'crafts.truck',     n: 1,     unlock: null },
  { id: 'firstFeast',    icon: '🍊', stat: 'feasts',           n: 1,     unlock: 'goalEta' },
  { id: 'feasts10',      icon: '🍊', stat: 'feasts',           n: 10,    unlock: null },
  { id: 'tangerines100', icon: '🍊', stat: 'tangerinesEarned', n: 100,   unlock: null },
  { id: 'firstHarvest',  icon: '🍇', stat: 'harvests',         n: 1,     unlock: null },
  { id: 'grapes10',      icon: '🍇', stat: 'grapesEarned',     n: 10,    unlock: null },
  { id: 'challenge1',    icon: '🏅', stat: 'challengesDone',   n: 1,     unlock: null },
  { id: 'challenge4',    icon: '🏆', stat: 'challengesDone',   n: 4,     unlock: null },
  { id: 'firstEvent',    icon: '📰', stat: 'eventsSeen',       n: 1,     unlock: 'eventLog' },
  { id: 'goodEvents10',  icon: '🍀', stat: 'goodEvents',       n: 10,    unlock: null },
  { id: 'survivor',      icon: '🩹', stat: 'badEvents',        n: 5,     unlock: null },
  { id: 'hourPlayed',    icon: '⏳', stat: 'playTime',         n: 3600,  unlock: 'offline25' },
];

const QOL = ['autoClick1', 'autoClick2', 'bulkHire', 'bulkCraft', 'goalEta', 'eventLog', 'offline25'];
```

### 3.10 Stat path strings (used by `visible`, `prereq`, `guard`, `unlock`, `ACHIEVEMENTS.stat`)

Resolved by `Engine.statValue(state, path)`:

| Path | Value |
|---|---|
| `own.<creatureId>` | `state.creatures[id]` |
| `res.<resId>` | `state[resId]` (trash/clothes/paper/glass) |
| `crafted.<recipeId>` | `state.crafted[id]` (this run) |
| `crafts.<recipeId>` | `state.stats.crafts[id]` (lifetime) |
| `runTotal` | `state.runTotal` |
| `challengesDone` | number of `true` in `state.challenge.done` |
| any other | `state.stats[path]` (clicks, lifetimeTrash, playTime, skunkUses, craftsTotal, feasts, harvests, tangerinesEarned, grapesEarned, goodEvents, badEvents, eventsSeen) |

---

## 4. engine.js

### 4.1 State shape (`newState()`), SAVE_VERSION = 1

```js
{
  v: 1,
  // ---------- run (reset by Feast) ----------
  trash: 0, clothes: 0, paper: 0, glass: 0,
  runTotal: 0,            // trash EARNED this run (pantry start trash excluded)
  runTime: 0,             // seconds in this run
  creatures: { raccoon: 1, opossum: 0, skunk: 0 },
  crafted:   { coat: 0, squad: 0, perfume: 0, cart: 0, gang: 0, truck: 0 },
  research:  { gloves: 0, flashlight: 0, bags: 0, filing: 0, magnifier: 0, lining: 0, map: 0, flyers: 0, whistle: 0, nap: 0, sticky: 0, megaphone: 0 },
  skunk: { active: false, remaining: 0, cooldown: 0, count: 0 },
  // ---------- tangerine layer (reset by Harvest) ----------
  tangerines: 0,          // unspent
  tangerinesCycle: 0,     // earned by Feasts (and the Orchard) since last Harvest (spent included, cellar excluded)
  orchardAcc: 0,          // fractional Orchard tangerines not yet added (reset by Harvest)
  tshop: { paws: 0, secondhand: 0, family: 0, pantry: 0, eye: 0, ferment: 0, longNap: 0, nose: 0, alarm: 0,
           autoOpossum: 0, autoRaccoon: 0, autoSkunk: 0, autoResearch: 0, memory: 0, workshop: 0 },
  // ---------- grape layer (never reset) ----------
  grapes: 0,
  gshop: { must: 0, bunch: 0, basket: 0, heritage: 0, cellar: 0, catcher: 0, luckyStreak: 0, autoFeast: 0, den: 0, roots: 0, orchard: 0 },
  monument: 0,            // stages bought, 0..10
  won: false,
  // ---------- challenges ----------
  challenge: { active: null, goal: 0, done: { strike: false, diet: false, raccoonsOnly: false, recycling: false, inflation: false, amnesia: false } },
  // ---------- events & timed effects ----------
  events: { nextIn: 150 /* CONFIG.EVENTS.firstAt */, pending: null /* {id, remaining} */, lastKind: 'bad' /* forces first event good */, log: [] /* {t, id, kind, claimed:bool|null} newest first, max 20 */ },
  effects: [],            // [{ id, mods: {click?,passive?,secondary?,all?}, remaining, duration }]
  // ---------- automation toggles (only matter when owned) ----------
  auto: { skunk: true, hire: { raccoon: true, opossum: true, skunk: true }, research: true,
          craft: { coat: true, squad: true, perfume: true, cart: true, gang: true, truck: true },
          feast: true, feastThreshold: 1, claim: true },
  // ---------- permanent ----------
  ach: {},                // { [achId]: true }
  stats: { clicks: 0, lifetimeTrash: 0, playTime: 0, skunkUses: 0, craftsTotal: 0,
           crafts: { coat: 0, squad: 0, perfume: 0, cart: 0, gang: 0, truck: 0 },
           feasts: 0, harvests: 0, tangerinesEarned: 0, grapesEarned: 0,
           goodEvents: 0, badEvents: 0, eventsSeen: 0, bestRunTotal: 0 },
  time: 0,                // total game seconds (ticks + offline)
  lastSave: 0,            // ms epoch, set by serialize()
}
```

### 4.2 Derived values (pure, no mutation)

Let `L(id)` = research level, **treated as 0 when the active challenge has `noResearch`**. `T(id)`, `G(id)` = tshop/gshop levels. `R` = active challenge restrict (`{}` if none). `done(id)` = challenge completed. `eff(key)` = product of `mods[key]` over `state.effects` (1 if none). `rc(field)` = product (or sum for `growthAdd`) of reward fields over completed challenges.

```
softcap(x,c)                       from DATA

softcapLog(x,c)                    from DATA (linear up to c, then c × (1 + ln(x/c)))

tangerineBoost(s) = 1 + 0.05 × softcapLog(s.tangerines, 100)     // log softcap: the unspent boosts cannot
grapeTrashBoost(s) = 1 + 0.25 × softcapLog(s.grapes, 20)          // compound each other across the two layers
grapeTangerineBoost(s) = 1 + 0.1 × softcapLog(s.grapes, 20)
                   // all three are exactly 1 while s.challenge.active is set (no unspent boosts in challenges)
achMult(s) = 1 + 0.02 × achCount(s)
skunkMult(s) = s.skunk.active ? 1 + 0.1 × softcap(s.skunk.count, 10) : 1   // diminishing beyond 10 skunks

allMult(s) = 1.25^L(map)
           × (1 + 0.1 × crafted.perfume)
           × 2^crafted.truck
           × tangerineBoost × grapeTrashBoost × achMult
           × rc(allMult)            // diet reward ×3
           × 2^G(must) × 2^monument
           × (R.trashMult ?? 1)     // diet restriction ×0.1
           × eff('all') × skunkMult

opossumUnit(s) = 1 × 1.5^L(flashlight) × (1 + 1 × crafted.squad)
coatUnit(s)    = 20 × 1.5^L(lining) × rc(coatMult)
gangUnit(s)    = 2500 × 2^L(megaphone)
passiveRate(s) = (creatures.opossum × opossumUnit + crafted.coat × coatUnit + crafted.gang × gangUnit)
               × allMult × 3^T(ferment) × eff('passive')                         // trash/s

clickValue(s)  = R.noClickTrash ? 0 :
                 ( 1 × creatures.raccoon × rc(clickBaseMult) × 1.5^L(gloves) × (1 + 0.5 × crafted.cart) × 2^T(paws) × allMult
                   + 0.02 × L(sticky) × passiveRate(s) ) × eff('click')

autoClicksPerSec(s) = (qol(autoClick1) ? 1 : 0) + (qol(autoClick2) ? 2 : 0)

secondaryMult(s) = R.noSecondary ? 0 :
                   (1 + 0.5 × crafted.perfume) × 2^T(eye) × rc(secondaryMult) × eff('secondary')
skunkSec(s) = s.skunk.active ? 2 : 1
rates(s) = {
  clothesPerClick: 0.1 × 2^L(bags) × secondaryMult × skunkSec,
  clothes: crafted.coat × 0.1 × 2^L(bags) × secondaryMult × skunkSec
           + autoClicksPerSec × clothesPerClick,                                   // per second
  paper:   creatures.opossum × 0.02 × 2^L(filing) × 1.5^L(flashlight) × secondaryMult × skunkSec,
  glass:   s.skunk.active ? 0.2 × s.skunk.count × 2^L(magnifier) × secondaryMult : 0,
}

incomeEstimate(s, cps = 0)   // average trash/s used by goal ETA, events and the sim bot
  = passive + click × (cps + autoClicksPerSec), where if creatures.skunk ≥ 1 the value is averaged
    over one patrol cycle: up = dur / (dur + cd); value = up × V(active with count = creatures.skunk) + (1−up) × V(inactive)
    dur = 30 + 10 × L(whistle); cd = 90 − 10 × L(nap). Evaluate V on a shallow copy of state with s.skunk overridden.
eventIncome(s) = passiveRate(s) + clickValue(s) × (autoClicksPerSec(s) + 1)
offlineEfficiency(s) = 0.5 + 0.25 × T(longNap) + (qol(offline25) ? 0.25 : 0)
qol(s, key) = some achievement with unlock === key is in s.ach
```

### 4.3 Public API (all on `Engine`)

| Function | Returns | Behaviour |
|---|---|---|
| `newState()` | state | §4.1 |
| `statValue(s, path)` | number | §3.10 |
| `checkCond(s, cond)` | bool | `cond` = `{stat,n}` → statValue ≥ n; `{any:[…]}` → some; `null` → true |
| `allMult, passiveRate, clickValue, autoClicksPerSec, secondaryMult, rates, incomeEstimate, eventIncome, tangerineBoost, grapeTrashBoost, grapeTangerineBoost, achMult, offlineEfficiency, qol, effectMult(s,key), restrict(s)` | — | §4.2 |
| `isUnlocked(s, what)` | bool | `what` ∈ `'tab.workshop'` (any recipe visible), `'tab.research'` (lifetimeTrash ≥ 100), `'tab.feast'` (runTotal ≥ 1e5 or feasts ≥ 1), `'tab.harvest'` (tangerinesCycle ≥ 50 or harvests ≥ 1), `'tab.challenges'` (feasts ≥ 1), `'tab.stats'` (always), `'res.<id>'` (value > 0 or ever earned that layer) |
| `click(s)` | `{trash, clothes}` | Manual click: `stats.clicks++`; `gainTrash(s, clickValue)`; `clothes += rates.clothesPerClick`. |
| `gainTrash(s, n)` | void | `trash += n; runTotal += n; stats.lifetimeTrash += n; bestRunTotal = max(...)`. Negative `n` not allowed (losses subtract `trash` only). **Every** trash gain goes through here (clicks, passive, events). |
| `creatureVisible(s, id)` / `creatureBlocked(s, id)` | bool | §3.3; blocked = in `R.noHire` |
| `hireCost(s, id, n = 1)` | number | Geometric sum: `first = baseCost × g^(owned − start) × 0.9^L(flyers)`, `g = growth + R.growthAdd + rc(growthAdd)`; total = `ceil(first × (g^n − 1)/(g − 1))`. If `owned < start` treat exponent as 0. |
| `maxHire(s, id)` | int | Largest n with hireCost ≤ trash (closed form via log, then verify) |
| `hire(s, id, n = 1)` | int hired | Fails (0) if blocked, not visible, or unaffordable. Subtracts cost, adds creatures. |
| `recipeVisible(s, id)` | bool | `checkCond(recipe.visible)` |
| `recipeCost(s, id)` | `{creatures:{}, res:{}}` | creatures: as table, except `coat.raccoon = rc(coatRaccoons) ?? 3`; res: `ceil(base × growth^crafted × rc(recipeCostMult) × (id==='coat' && res==='clothes' ? 0.5^T(secondhand) : 1))` |
| `canCraft(s, id)` | bool | visible, crafted < cap, has all creatures and resources of `recipeCost` |
| `craft(s, id, n = 1)` | int crafted | Repeats single craft up to n while `canCraft`. Each: subtract, `crafted[id]++`, `stats.crafts[id]++`, `stats.craftsTotal++`. |
| `researchCost(s, id)` | number | `ceil(baseCost × growth^level × rc(researchCostMult))` |
| `researchVisible(s, id)` | bool | `!R.noResearch && level < cap && (level > 0 || checkCond(prereq)) && runTotal ≥ 0.25 × researchCost` (once visible in a run it stays visible: store nothing; the UI may keep a session set) |
| `buyResearch(s, id)` | bool | visible-or-level>0, not capped, not `noResearch`, affordable → level++ |
| `skunkDuration(s)`, `skunkCooldown(s)` | number | `30 + 10×L(whistle)`, `90 − 10×L(nap)` |
| `canActivateSkunks(s)` | bool | `creatures.skunk ≥ 1 && !skunk.active && skunk.cooldown ≤ 0` |
| `activateSkunks(s)` | bool | Sets `active=true, remaining=skunkDuration, count=creatures.skunk`, `stats.skunkUses++`, removes effect `orangeCat` |
| `tick(s, dt, rng)` | `Notice[]` | §4.4 |
| `rollEvent(s, rng)` | eventId \| null | §4.9 |
| `applyEvent(s, id)` | `{id, kind, gains?:{}, losses?:{}}` | §4.9 (good instant/gift effects are applied on claim) |
| `claimEvent(s)` | result \| null | Applies pending good event, `stats.goodEvents++`, log `claimed:true`, clears pending |
| `dismissEvent(s)` | void | UI-only for bad cards; engine no-op (bad already applied). Kept for symmetry. |
| `challengeUnlocked(s, id)` | bool | `checkCond(unlock)` |
| `startChallenge(s, id)` | bool | Unlocked, not done, none active. Calls `doFeast(s, {force:true})` (awards tangerines if gain ≥ 1, resets run even if gain = 0), then `challenge.active = id`, applies `startBonus` (adds creatures). Completion (tick step 6) also ends the run with a forced Feast. |
| `abandonChallenge(s)` | void | `challenge.active = null` (no reset) |
| `challengeProgress(s)` | `{id, cur, goal}` \| null | |
| `challengeGoal(s, id)` | number | max(base goal, goalBestFraction × stats.bestRunTotal); the frozen `s.challenge.goal` while that challenge is active |
| `feastGain(s)` | int | §4.5 (softcapped) |
| `feastSoftcap(s)` | number | §4.5: gain above which tangerines grow with the square root |
| `orchardRate(s)` | number | Orchard tangerines/s = `[0, 0.01, 0.02, 0.04][G(orchard)] × feastGain`; 0 while a challenge is active |
| `nextTangerineAt(s)` | number | runTotal needed for `feastGain + 1` (inverts the softcap) |
| `canFeast(s)` | bool | `feastGain ≥ 1` |
| `doFeast(s, opts = {})` | int gained | §4.6 (`opts.force` allows gain 0, used by startChallenge) |
| `harvestGain(s)` | int | §4.7 |
| `nextGrapeAt(s)` | number | `15 × (gain + 1)^3` (cycle units) |
| `canHarvest(s)` | bool | `harvestGain ≥ 1` |
| `doHarvest(s)` | int gained | §4.8 |
| `tshopCost(s, id)` / `gshopCost(s, id)` | number \| null | next level cost, null when maxed |
| `buyTshop(s, id)` / `buyGshop(s, id)` | bool | pay with tangerines / grapes, level++ |
| `monumentCost(s)` / `buyMonument(s)` | number\|null / bool | stage++; at stage 10 set `won = true` |
| `checkAchievements(s)` | achId[] | newly earned; sets `s.ach[id] = true` |
| `runAutomation(s)` | `Notice[]` | §4.10 |
| `offlineProgress(s, seconds)` | `{seconds, trash, clothes, paper, efficiency}` \| null | §4.12 |
| `serialize(s)` / `deserialize(str)` | string / state | §4.14 |
| `nextGoal(s, cps = 0)` | Goal | §4.13 |
| `fmt(n, notation = 'suffix')` / `fmtTime(sec)` | string | §4.15 (pure, used by game.js and sim) |

`Notice = { type, id?, data? }`, types: `'event'` (new event: `{id, kind}`), `'eventMissed'`, `'eventClaimed'` (auto-claim), `'effectEnd'` (`id`), `'skunkEnd'`, `'challengeDone'` (`id`, `data.gain` = tangerines of the automatic completion Feast, may be 0), `'achievement'` (`id`), `'autoFeast'` (`data.gain`), `'won'`.

### 4.4 `tick(s, dt, rng)` order

`dt` in seconds (0 < dt ≤ 1). Order is part of the contract (the sim depends on it):

1. `s.time += dt; s.runTime += dt; s.stats.playTime += dt`.
2. **Skunk:** if active: `remaining -= dt`; if ≤ 0 → `active=false, remaining=0, cooldown=skunkCooldown(s)`, notice `skunkEnd`. Else if not active: `cooldown = max(0, cooldown − dt)`.
3. **Effects:** `remaining -= dt` for each; remove those ≤ 0 (notice `effectEnd`).
4. **Production** (rates evaluated once, at the start of this step): `gainTrash(passiveRate × dt + clickValue × autoClicksPerSec × dt)`; `clothes += rates.clothes × dt; paper += rates.paper × dt; glass += rates.glass × dt`; `stats.clicks` is **not** incremented by auto-clicks.
4b. **Orchard:** `orchardAcc += orchardRate × dt`; whole = `floor(orchardAcc)`; if ≥ 1: `orchardAcc −= whole`, `tangerines += whole; tangerinesCycle += whole; stats.tangerinesEarned += whole` (not a Feast: `stats.feasts` unchanged, no reset). `state.tangerines` stays an integer.
5. **Events:** if `pending`: `pending.remaining -= dt`; if ≤ 0 → log `claimed:false`, clear, notice `eventMissed`. Else: `nextIn -= dt`; if `nextIn ≤ 0` → `id = rollEvent(s, rng)`; `nextIn = (240 + rng() × 240) × 0.8^T(nose)`; (Feast, Harvest, challenge start/completion never touch `nextIn`) if id: `stats.eventsSeen++`, `lastKind = kind`, push log, notice `event`; if good → `pending = {id, remaining: 60 + 30 × T(nose)}`, and if `G(catcher) && auto.claim` claim immediately (notice `eventClaimed`); if bad → `applyEvent` now, `stats.badEvents++`.
6. **Challenge:** if active and `runTotal ≥ challengeGoal(s, id)` (completion tops the Feast gain up to `CONFIG.CHALLENGE.minTangerines`) → `done[id] = true`, `active = null`, then `gain = doFeast(s, {force:true})` (normal Feast: tangerines if gain ≥ 1, run reset even if 0 — everything bought during the challenge is lost), notice `challengeDone` with `data: {gain}`.
7. **Automation:** `runAutomation(s)` (§4.10).
8. **Achievements:** `checkAchievements(s)` → notices `achievement`.

### 4.5 Tangerine gain

```
tangerineMult(s) = grapeTangerineBoost × 2^G(bunch) × 1.25^monument × rc(tangerineMult)
feastSoftcap(s)  = 40 × 4^G(basket) × 2^monument                                 // CONFIG.TANGERINE.softcap, basket value, MONUMENT.feastCapMult
raw              = (runTotal / 1e6)^(1/2) × tangerineMult                         // exponent = CONFIG.TANGERINE.exponent
feastGain(s)     = floor( softcap(raw, feastSoftcap) + 1e-9 )                     // above the cap: cap × sqrt(raw / cap)
nextTangerineAt  = 1e6 × (r / tangerineMult)^2,  y = feastGain + 1,  r = y ≤ cap ? y : y² / cap
```
Examples (no multipliers, cap 40): 1e9 → 31; 1e10 → 63 (instead of 100); 1e14 → 632 (instead of 10,000).

### 4.6 `doFeast(s, {force})`

The gain is the **normal** one: computed as if no challenge were active (unspent boosts on), also when a Feast abandons a challenge. If `!force && gain < 1` → return 0. Abandon active challenge. If gain ≥ 1: `tangerines += gain; tangerinesCycle += gain; stats.tangerinesEarned += gain; stats.feasts++` (a forced Feast with gain 0 only resets the run and does not count as a Feast). Then `resetRun(s, 'feast')`:

- `keep = [0, 0.1, 0.2][G(den)]` (Feast only).
- creatures: for each `id`: `start + 2 × T(family) (raccoon, opossum only) + floor(old × keep)`.
- crafted: `floor(old × keep)` each.
- research: kept if `T(memory) ≥ 1`, else all 0.
- trash = `pantry` start value (`[0, 500, 2e4, 5e5][T(pantry)]`), clothes = paper = glass = 0, runTotal = 0, runTime = 0.
- skunk = `{active:false, remaining:0, cooldown:0, count:0}`.
- effects, events, stats, shops, achievements untouched.

Return gain.

### 4.7 Grape gain

```
harvestGain(s) = floor( ((tangerinesCycle + feastGain(s)) / 15)^(1/3) + 1e-9 )   // base/exponent = CONFIG.GRAPE; 15 → 1, 120 → 2, 405 → 3, 15,000 → 10
```

### 4.8 `doHarvest(s)`

If gain < 1 → 0. Abandon challenge. (The pending Feast gain is only used to compute grapes; those tangerines are not awarded, since the layer resets anyway.) `grapes += gain; stats.grapesEarned += gain; stats.harvests++`. Then:
- tshop: every level → 0, except items with `category === 'automation'` if `G(heritage) ≥ 1`.
- tangerines = `[0, 10, 50, 250][G(cellar)]`; tangerinesCycle = 0; orchardAcc = 0. (Gain computed as if no challenge were active, like §4.6.)
- `resetRun(s, 'harvest')`: same as feast reset but `keep = 0` (Den does not apply) and research kept only if `G(roots) ≥ 1` (memory does **not** protect across Harvest).
Note: tshop is reset **before** resetRun so family/pantry use post-reset levels.

### 4.9 Events

`rollEvent(s, rng)`:
1. If `s.time < 150` (CONFIG.EVENTS.firstAt) → null (the countdown already guarantees this; double guard).
2. Eligible = EVENTS where every guard holds; if `lastKind === 'bad'` keep only `kind === 'good'`.
3. Weighted pick with one `rng()` call: `r = rng() × totalWeight`, iterate in table order.

`applyEvent(s, id)` (`lucky = G(luckyStreak) ≥ 1`; `im = lucky ? 2 : 1` for good instant gains; `dm = lucky ? 1.5 : 1` for good durations). Every trash gain uses `gainTrash` (so diet's `trashMult` applies to events because it is already inside allMult → `eventIncome`; no extra factor). Secondary gains are multiplied by 0 if `R.noSecondary`.
- `instantIncome`: `gainTrash(max(min, seconds × eventIncome) × im)`; secondary rates per second: clothes = `rates.clothes + rates.clothesPerClick` (assume 1 manual click/s), paper = `rates.paper`, glass = average glass rate = `0.2 × creatures.skunk × 2^L(magnifier) × secondaryMult × skunkDuration/(skunkDuration+skunkCooldown)`; each `+= max(secondaryMin, secondarySeconds × rate) × im`.
- `timed`: if an effect with same id exists → reset its `remaining`; else push `{id, mods, remaining: duration × (good ? dm : 1), duration: same}`.
- `gift`: raccoon `+= max(min, floor(fraction × owned)) × im`; opossum same if `creatureVisible(opossum)` and not blocked; skunk `+= skunk × im` if owned ≥ 1 and not blocked.
- `secondaryIncome`, `glassGift`, `secondaryFraction`: as §3.8, × im.
- `loseCreature`: `owned = creatures[c]`; if `owned < 4` → no-op; `lost = floor(owned × fraction)`; `lost = clamp(lost, 1, floor(owned × 0.25))`; `lost = min(lost, owned − 1)`; subtract.
- `loseTrash`: `lost = min(seconds × passiveRate, 0.25 × trash)`; `trash −= lost` (runTotal/lifetime untouched).
Returns `{id, kind, gains, losses}` for the UI card.

### 4.10 `runAutomation(s)` (called every tick, cheap)

In this order, each only if the item is owned **and** its toggle is on:
1. `alarm` & `auto.skunk`: `if (canActivateSkunks) activateSkunks`.
2. `autoResearch` & `auto.research`: repeat (max 5 per tick): buy the cheapest visible affordable research.
3. `autoRaccoon`/`autoOpossum`/`autoSkunk` & `auto.hire[id]`: repeat (max 10 per creature per tick): hire 1 while `hireCost(s,id) ≤ 0.5 × trash` and not blocked.
4. `workshop` & `auto.craft[id]`: for each recipe in table order, craft 1 if `canCraft`.
5. `G(autoFeast)` & `auto.feast`: if no active challenge, `runTime ≥ 60`, and `feastGain ≥ max(1, auto.feastThreshold × max(1, tangerines))` → `doFeast`, notice `autoFeast`.

### 4.11 Achievements

`checkAchievements(s)`: for each not-yet-earned achievement, `statValue(s, stat) ≥ n` → earn. Return new ids. Achievements are permanent.

### 4.12 `offlineProgress(s, seconds)`

If `seconds < 60` → null. `secs = min(seconds, 28800)`. Compute on a copy with `effects = []` and `skunk.active = false`: `p = passiveRate`, `c = clickValue × autoClicksPerSec`, `r = rates`. `e = offlineEfficiency`. Gains: `gainTrash((p + c) × secs × e)`, `clothes += r.clothes × secs × e`, `paper += r.paper × secs × e`. Advance timers: effects `remaining -= secs` (drop expired), skunk (if active: ends; cooldown reduced by the leftover), pending event expires if its remaining < secs, `events.nextIn = max(30, nextIn − secs)`, `time += secs`, `runTime += secs` (playTime **not** increased). No automation, no events, no Orchard tangerines, no achievements inside (game.js calls `checkAchievements` after). Returns summary.

### 4.13 `nextGoal(s, cps = 0)`

```
Goal = { key: string /* i18n key */, params: {}, cur: number, target: number, pct: 0..1, eta: seconds|null }
```
1. Active challenge → `{key:'goal.challenge', params:{name: challengeId}, cur: runTotal, target: goal}`.
2. `stats.feasts === 0` → first of `GOALS_EARLY` > runTotal: `key = target === 1e6 ? 'goal.firstTangerine' : 'goal.reach'`, `cur = runTotal`.
3. `stats.harvests === 0` → `{key:'goal.firstGrape', cur: tangerinesCycle + feastGain, target: CONFIG.GRAPE.base}` (15).
4. `monument < 10` → `{key:'goal.monument', params:{stage: monument + 1}, cur: grapes, target: monumentCost}`.
5. Else `{key:'goal.done', cur:1, target:1}`.
`eta`: only for cases 1–2 (trash based): `(target − cur) / incomeEstimate(s, cps)`, null if income 0. game.js shows it only when `qol(goalEta)`.

### 4.14 Save

- `serialize(s)`: `s.lastSave = Date.now(); return JSON.stringify(s)`.
- `deserialize(str)`: parse (try/catch → `newState()`); if not object or `v !== 1` → `newState()` (future versions add migrations here). Deep-merge onto `newState()` so missing fields get defaults (this is how saves from before `orchardAcc`, `gshop.basket` and `gshop.orchard` load: they get 0) (merge nested objects: creatures, crafted, research, skunk, tshop, gshop, challenge.done, events, auto (incl. hire/craft), stats (incl. crafts)); unknown keys dropped. Numbers that are not finite → default.
- game.js owns localStorage: key `CONFIG.SAVE_KEY`; settings in `CONFIG.SETTINGS_KEY` (separate).

### 4.15 Number formatting

```
fmt(n, notation='suffix'):
  !isFinite → '∞'; n < 0 → '-' + fmt(-n)
  n < 1000 → n < 10 && n % 1 ? n.toFixed(1) : floor(n)
  'sci' or n ≥ 1e33 → mantissa.toFixed(2) + 'e' + exponent   (e.g. 1.23e45)
  else suffixes ['K','M','B','T','Qa','Qi','Sx','Sp','Oc','No'], 2 decimals if < 100 else 1 (1.50K, 250.3M)
fmtTime(sec): h:mm:ss or m:ss (as the reference project)
```

---

## 5. game.js responsibilities

- **Boot:** load settings (`CONFIG.SETTINGS_KEY`: `{lang, theme, musicVolume:0..100, sfxVolume:0..100, notation:'suffix'|'sci', buyAmount: 1|10|'max'}`; defaults `{lang: 'en' (always; the player can switch to es in Options), theme:'noche', musicVolume:30, sfxVolume:50, notation:'suffix', buyAmount:1}`); load save via `Engine.deserialize`; `Engine.offlineProgress(s, (Date.now() − s.lastSave)/1000)` → "welcome back" card; apply theme (`document.documentElement.dataset.theme`), language, volumes.
- **Loop:** `setInterval` at `CONFIG.TICK_HZ`; `dt = min(1, realElapsed)`; `Engine.tick(state, dt, Math.random)`; handle notices (cards, toasts, sfx); render at most every 100 ms; heavy panels (lists) re-render only when their tab is visible or a dirty flag is set.
- **Input:** dumpster click (`pointerdown`, also Space/Enter when focused) → `Engine.click` + floating number + `Music.sfx('click')`; hire/craft/research/shop buttons; skunk button; event card claim (`Engine.claimEvent`); challenge start (confirm dialog showing pending tangerines) / abandon; Feast/Harvest (confirm dialog listing what resets); automation toggles write `state.auto.*`; keyboard: `1–9` switch tabs.
- **Save:** autosave every `CONFIG.AUTOSAVE_SECONDS`, on `visibilitychange` hidden, on `beforeunload`, after prestige. Export = base64 of serialize; import validates via deserialize. Hard reset = double confirm, `localStorage.removeItem`, reload.
- **Rendering rules:** costs red when unaffordable; capped items `(X/Y)` and "MAX"; hide locked tabs (`Engine.isUnlocked`); goal bar from `Engine.nextGoal(state, 0)` (eta only if `Engine.qol(state,'goalEta')`); effect chips with duration bars `remaining/duration`; skunk button shows active bar (`remaining/skunkDuration`) or cooldown bar.
- **Music hooks:** see §7. `Music.setLayer(0|1|2)` on load and after first Feast/Harvest (`stats.harvests ≥ 1` → 2, else `stats.feasts ≥ 1` → 1, else 0).
- **Text:** every string via `t(key, params)`; numbers via `Engine.fmt(n, settings.notation)`. No hard-coded user text in HTML except `data-i18n` attributes that game.js fills.

---

## 6. i18n.js

```js
const LANGS = { en: 'English', es: 'Español' };
const I18N = { es: { 'ui.title': 'La Banda del Contenedor', ... }, en: { ... } };
let currentLang = 'en';
function setLang(l) { currentLang = I18N[l] ? l : 'en'; }
function t(key, params) // lookup currentLang → en → key itself; replace {name} placeholders with params[name]
```
Globals in browser; also `if (typeof module !== 'undefined') module.exports = { I18N, LANGS, t, setLang }`.

**Key scheme:** flat strings, dot-namespaced `<area>.<id>.<field>`. Fields: `name`, `desc` (effect text with placeholders), `flavor` (optional one-line joke). Placeholders use `{n}`, `{x}`, `{s}` (seconds), `{name}`, `{cost}`, `{gain}`, `{next}`, `{stage}`, `{time}`. en is the default language; es and en are both complete; missing keys fall back to en.

### 6.1 Entity keys (generate for every id listed)

| Pattern | Ids | Placeholders in `desc` |
|---|---|---|
| `res.<id>.name` | trash, clothes, paper, glass, tangerine, grape | — |
| `res.<id>.desc` | same | — (how it is obtained) |
| `creature.<id>.name`, `.desc`, `.flavor` | raccoon, opossum, skunk | `{n}` per-unit value |
| `recipe.<id>.name`, `.desc`, `.flavor` | coat, squad, perfume, cart, gang, truck | `{n}` effect value |
| `research.<id>.name`, `.desc` | gloves, flashlight, bags, filing, magnifier, lining, map, flyers, whistle, nap, sticky, megaphone | `{x}` multiplier or `{s}` seconds or `{n}` percent |
| `tshop.<id>.name`, `.desc` | paws, secondhand, family, pantry, eye, ferment, longNap, nose, alarm, autoOpossum, autoRaccoon, autoSkunk, autoResearch, memory, workshop | `{x}`, `{n}` |
| `gshop.<id>.name`, `.desc` | must, bunch, basket, heritage, cellar, catcher, luckyStreak, autoFeast, den, roots, orchard | `{x}`, `{n}` |
| `monument.name`, `monument.desc`, `monument.stage`, `monument.won.title`, `monument.won.desc` | — | `{stage}`, `{x}` |
| `event.<id>.title`, `.desc` | abandonedHouse, lessRecycling, brokenTruck, newFriends, fleaMarket, parkParty, fullMoon, neighbourMoving, animalControl, recyclingDay, orangeCat, storm | `{gain}`, `{s}`, `{n}` |
| `challenge.<id>.name`, `.desc`, `.restrict`, `.reward` | strike, diet, raccoonsOnly, recycling, inflation, amnesia | `{goal}` |
| `ach.<id>.name`, `.desc` | all 33 ids of §3.9 | `{n}` |
| `qol.<key>` | autoClick1, autoClick2, bulkHire, bulkCraft, goalEta, eventLog, offline25 | — (shown as "Unlocks: …") |
| `effect.<key>` | click, passive, secondary, all | `{x}` (chip tooltip "Clicks ×{x}") |
| `theme.<id>` | noche, farola, amanecer, contraste | — |

### 6.2 UI keys (complete list)

- **General:** `ui.title`, `ui.subtitle`, `ui.perSecond`, `ui.perClick`, `ui.owned`, `ui.cost`, `ui.max`, `ui.locked`, `ui.capped` (`({n}/{x})`), `ui.buy`, `ui.buyN` (`×{n}`), `ui.buyMax`, `ui.hire`, `ui.craft`, `ui.craftMax`, `ui.research`, `ui.needs`, `ui.have`, `ui.unlocksAt`, `ui.on`, `ui.off`, `ui.confirm`, `ui.cancel`, `ui.close`, `ui.saved`, `ui.blockedByChallenge`
- **Tabs:** `tab.gang`, `tab.workshop`, `tab.research`, `tab.feast`, `tab.harvest`, `tab.challenges`, `tab.achievements`, `tab.stats`, `tab.options`
- **Alley/click area:** `alley.clickHint`, `alley.skunkButton`, `alley.skunkActive` (`{s}`), `alley.skunkCooldown` (`{s}`), `alley.skunkNone`, `alley.effects`
- **Goal bar:** `goal.reach` (`{x}`), `goal.firstTangerine`, `goal.firstGrape`, `goal.challenge` (`{name}`), `goal.monument` (`{stage}`), `goal.done`, `goal.eta` (`{time}`)
- **Feast tab:** `feast.title`, `feast.button`, `feast.gain` (`{gain}`), `feast.next` (`{next}`), `feast.notReady` (`{next}`), `feast.boost` (`{x}`), `feast.confirmTitle`, `feast.confirmBody`, `feast.shopTitle`, `feast.automationTitle`, `feast.keepsTitle`
- **Harvest tab:** `harvest.title`, `harvest.button`, `harvest.gain` (`{gain}`), `harvest.next` (`{next}`), `harvest.cycle` (`{n}`), `harvest.boost` (`{x}`, `{n}`), `harvest.confirmTitle`, `harvest.confirmBody`, `harvest.shopTitle`, `harvest.monumentTitle`
- **Challenges tab:** `challenges.title`, `challenges.intro`, `challenges.start`, `challenges.abandon`, `challenges.active`, `challenges.completed`, `challenges.locked` (`{n}`), `challenges.goal` (`{goal}`), `challenges.reward`, `challenges.confirmTitle`, `challenges.confirmBody` (`{gain}`), `challenges.unlockFeasts` (`{n}`), `challenges.unlockHarvests` (`{n}`)
- **Achievements tab:** `ach.title`, `ach.count` (`{n}`, `{x}`), `ach.bonus` (`{n}`), `ach.unlocks` (`{name}`), `ach.hidden`
- **Stats tab:** `stats.title`, `stats.clicks`, `stats.lifetimeTrash`, `stats.playTime`, `stats.runTime`, `stats.bestRun`, `stats.feasts`, `stats.harvests`, `stats.tangerinesEarned`, `stats.grapesEarned`, `stats.skunkUses`, `stats.crafts`, `stats.goodEvents`, `stats.badEvents`, `stats.eventLog`, `stats.eventClaimed`, `stats.eventMissed`, `stats.eventBad`
- **Events UI:** `events.claim`, `events.dismiss`, `events.expiresIn` (`{s}`), `events.lost` (`{n}`), `events.gained` (`{n}`), `events.missed`, `events.autoClaimed`
- **Automation toggles:** `auto.skunk`, `auto.hire` (`{name}`), `auto.research`, `auto.craft` (`{name}`), `auto.feast`, `auto.feastThreshold` (`{x}`), `auto.claim`
- **Options tab:** `options.title`, `options.language`, `options.theme`, `options.music`, `options.sfx`, `options.notation`, `options.notationSuffix`, `options.notationSci`, `options.save`, `options.export`, `options.import`, `options.importPrompt`, `options.importError`, `options.importOk`, `options.reset`, `options.resetConfirm1`, `options.resetConfirm2`
- **Toasts/notices:** `notice.achievement` (`{name}`), `notice.challengeDone` (`{name}`, `{gain}` = tangerines of the automatic completion Feast), `notice.autoFeast` (`{gain}`), `notice.offlineTitle`, `notice.offlineBody` (`{time}`, `{gain}`, `{n}`), `notice.won`, `notice.newTab` (`{name}`), `notice.cantAfford`

---

## 7. music.js API and SFX names

IIFE exposing global `Music` (pattern of the reference project: lazily creates `AudioContext` on first `pointerdown`/`keydown`; separate `musicGain`/`sfxGain` through a compressor; `ctx.suspend()` when `document.hidden`, `resume()` when visible; slider curve `v^1.5`).

```js
Music.setVolume(v)      // music 0..1
Music.setSfxVolume(v)   // sfx 0..1
Music.sfx(name)         // play one SFX; silently ignored if locked, suspended or volume 0
Music.setLayer(n)       // 0: pads + bass pluck; 1: + brushed hi-hat; 2: + bells/vibes. Smooth fade.
Music.state             // 'locked' | 'running' | 'suspended'
```

Music: procedural lo-fi alley jazz, ~70 BPM, chord loop Am7 – Dm7 – G7 – Cmaj7 (8 s per chord), soft low-passed pads, walking-bass pluck on beats, brushed noise hat on off-beats (layer ≥ 1), random vibraphone notes from A minor pentatonic (layer 2), rare "trash-lid clank" (filtered noise + metallic ring, ~every 40–80 s). All synthesized, no files.

SFX names (exact strings game.js uses):

| name | when |
|---|---|
| `click` | manual dumpster click (rustle: short noise + low thump, pitch-varied) |
| `hire` | creature hired |
| `craft` | recipe crafted |
| `research` | research bought |
| `shop` | tangerine/grape shop or monument stage bought |
| `skunkOn` | skunks released |
| `skunkOff` | patrol ended |
| `eventGood` | good event card appears |
| `eventBad` | bad event applied |
| `claim` | good event claimed |
| `achievement` | achievement earned |
| `feast` | Feast done |
| `harvest` | Harvest done |
| `challengeStart` | challenge started |
| `challengeDone` | challenge completed |
| `won` | 10th monument stage |
| `error` | cannot afford / blocked |
| `toggle` | automation toggle / tab switch |

---

## 8. style.css / index.html notes (UI agent)

Themes via `:root[data-theme="noche|farola|amanecer|contraste"]` CSS variables: `--bg, --panel, --card, --card-border, --text, --muted, --accent, --good, --bad, --tangerine, --grape, --glass, --paper, --clothes, --brick`. Values for `noche` in GDD §14; others derived (farola: warm sepia `#2b2118` bg / `#ffb347` accent; amanecer: `#f4e9f0` bg, `#3a2e3f` text, `#e07a3f` accent; contraste: `#000` bg, `#fff` text, `#ffd400` accent, no rotations/shadows). Layout per GDD §13. Respect `prefers-reduced-motion` (no floating numbers / rotations).

---

## 9. tools/sim.js — balance simulator

```
node tools/sim.js [--seed 1] [--seeds 1] [--cps 2.5] [--minutes 150] [--claim 0.9] [--quiet] [--csv] [--strict] [--trace <minute>]
```

- Loads `data.js` and `engine.js` with `require`. Deterministic RNG **mulberry32(seed)** for both events (`Engine.tick(s, 1, rng)`) and bot decisions. Same seed ⇒ identical output.
- Step = 1 s: bot does `cps` manual clicks (fractional cps accumulates: `acc += cps; while (acc ≥ 1) { Engine.click(s); acc--; }`), then `Engine.tick(s, 1, rng)`, then decisions.

**Bot policy (greedy, in this order every step):**
1. **Skunks:** `if canActivateSkunks → activateSkunks`.
2. **Events:** on a new good event, claim at once if `rng() < claim` (default 0.9), else let it expire.
3. **Buy loop** (max 20 purchases/step): candidates = every visible, not-blocked creature (×1) and every visible research. For each, value `Δ = incomeEstimate(after, cps) − incomeEstimate(now, cps)` evaluated on a `JSON` clone with the purchase applied. Score = `cost/Δ + cost/income`. Skip Δ ≤ 0. Pick lowest score; if affordable buy and repeat, else stop (save up).
4. **Craft:** in order perfume, squad, truck, gang, cart, coat: if `canCraft` and (recipe is `perfume`/`squad`, or `Δincome × 120 > Σ hireCost to rebuy the consumed creatures`) → craft 1 (repeat while true, max 5).
5. **Challenges:** when a Feast would be taken (step 6) and some challenge is unlocked & not done, call `startChallenge` (lowest table index) instead. Abandon if the challenge run exceeds 30 min.
6. **Feast:** first Feast when `feastGain ≥ 1`; afterwards when `runTime ≥ 180 && feastGain ≥ max(1, 0.5 × tangerinesCycle)`. Not during a challenge (unless step 5 says start).
7. **Tangerine shop:** after each Feast, buy in this priority while `cost ≤ 0.5 × tangerines` (keeps half as boost): paws, secondhand, family, pantry, eye, ferment, alarm, autoOpossum, longNap, autoRaccoon, nose, autoSkunk, autoResearch, memory, workshop. All automation toggles left on.
8. **Harvest** (checked right after step 6, never during a challenge): when `harvestGain ≥ max(1, 0.5 × stats.grapesEarned)`, or when the current Harvest cycle has lasted ≥ 20 min and `harvestGain ≥ max(1, 0.1 × stats.grapesEarned)` (late game, when the first bar is out of reach).
9. **Grape shop:** after each Harvest buy, repeatedly, the first affordable entry of: must, bunch, basket, **monument stage**, orchard, heritage, cellar, catcher, autoFeast, luckyStreak, den, roots (the Golden Dumpster is the visible goal, so the bot buys a stage as soon as it can after Must, Bunch and Basket).
10. **Challenge completion** (`challengeDone` notice): the engine already did the Feast; the bot records it (with `data.gain`) and runs step 7 if gain > 0.

**Report** (per seed; `--seeds N` prints min/median/max per milestone):
- Milestone times (mm:ss): first hire of each creature, first craft of each recipe, run total 1e3/1e4/1e5/1e6 (first run), each Feast (#, time, gain, run length, runTotal), each Harvest (#, time, gain), each challenge start/complete/abandon, each monument stage, each achievement.
- **Event log:** time, id, kind, claimed/missed/applied, and gains/losses.
- Snapshot every 5 min: income/s, run total, creatures, crafted, research levels, tangerines, grapes, grape shop levels, monument, feastGain and feastSoftcap.
- Summary: challenge run lengths (min / median per challenge) and events seen in the first hour (median).
- **Growth:** every 10 s the bot records its structural trash/s (`incomeEstimate` with timed event effects removed). Printed per seed: peak trash/s per 5-minute block; the **largest 3-minute jump beyond the record** = max over windows of 180 s that contain no Feast, Harvest, challenge start or challenge completion and start ≥ 60 s into a run (and after minute 5) of `income(end) / max(income(start), best income ever reached before start)` — rebuilding a run back to the old record after a prestige is not counted; and the record trash/s growth over any 3 minutes (prestige included, informational). Also: Feasts before the first Harvest, Feasts and Harvests by 2 h.
- `--trace <minute>` prints 4 minutes of per-10-s detail (income, multipliers, creatures, resources, crafted, research, effects).
- **Pacing checks** (print PASS/FAIL; exit code 1 on any FAIL with `--strict`):
  - timing targets (only at cps 2.5, medians over the seeds): first Feast median in [8:30, 12:00] and every seed in [7:30, 14:00]; first Harvest median in [45, 55] min and every seed in [40, 62]; Feasts before the first Harvest in [6, 12]; Harvests by 2 h ≤ 10; Golden Dumpster stage 1 in [1:40, 2:30]; stage 10 not before 4 h; Paw Strike completed in [25, 40] min;
  - (cps ≤ 2.5) no challenge completed in under 90 s of run time (at cps 5 the shortest run is printed as info);
  - (any cps) largest 3-minute jump beyond the record ≤ ×50; first event in [2:00, 3:00]; events seen in the first hour median in [8, 12]; no two consecutive bad events; good:bad ratio over all seeds in [1.9, 2.6];
  - no event loss > 25% of the affected amount; no creature type reduced to 0 by an event; all 6 challenges completed within the sim.
- Calibration (balance pass 2 — playtest feedback: more events, Feast softcap, Orchard, earlier grapes; 10 seeds × 8 h, medians): cps 2.5 → first Feast 9:00, first Harvest 51:46 (was 1:11:54), Paw Strike 27:46, 7 Feasts before the first Harvest, 19 Feasts / 8 Harvests by 2 h, Golden Dumpster stage 1 at 2:05 and stage 10 at 6:10, challenge runs 1:43–10:23 (shortest / median strike 8:33/10:23, diet 3:59/6:24, raccoonsOnly 4:30/7:05, recycling 1:43/6:25, inflation 3:58/8:16, amnesia 2:40/10:15), 10 events in the first hour (first at 2:30), largest 3-min jump beyond the record ×12, good:bad 753:358; cps 1 → 13:25 / 1:22:28, stage 10 at 7:23; cps 5 → 7:19 / 35:37, stage 10 at 5:33 (heavy clickers can finish raccoonsOnly/recycling in < 30 s). Any change to CONFIG/table numbers must be recorded in both docs.
