// La Banda del Contenedor — data tables and balance numbers.
// Contract: docs/ARCHITECTURE.md §3. All balance numbers live here.
(function (root) {
  'use strict';

  // ===================== CONFIG: global balance =====================
  const CONFIG = {
    SAVE_VERSION: 1,
    SAVE_KEY: 'bandaContenedor.save',
    SETTINGS_KEY: 'bandaContenedor.settings',
    TICK_HZ: 10,                 // game.js calls Engine.tick 10×/s with dt = 0.1 (dt capped at 1)
    AUTOSAVE_SECONDS: 60,

    OFFLINE: { minSeconds: 60, maxSeconds: 8 * 3600, baseEfficiency: 0.5, longNapBonus: 0.25, achBonus: 0.25, minEventCountdown: 30 },

    CLICK: { maxPerSecond: 8, trashPerRaccoon: 1, clothesPerClick: 0.1, stickyPassiveFraction: 0.02 },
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

    CHALLENGE: { minTangerines: 3 },   // every completion pays at least this many tangerines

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

  // ===================== CONFIG: resources =====================
  const RESOURCES = [
    { id: 'trash',     icon: '🗑️', kind: 'main' },
    { id: 'clothes',   icon: '👕', kind: 'secondary' },
    { id: 'paper',     icon: '📰', kind: 'secondary' },
    { id: 'glass',     icon: '🍾', kind: 'secondary' },
    { id: 'tangerine', icon: '🍊', kind: 'prestige' },
    { id: 'grape',     icon: '🍇', kind: 'prestige' },
  ];

  // ===================== CONFIG: creatures =====================
  const CREATURES = [
    { id: 'raccoon', icon: '🦝', baseCost: 25,  growth: 1.22, start: 1, visibleAt: 0,    trashPerSec: 0, paperPerSec: 0,    clickPower: 1 },
    { id: 'opossum', icon: '🐀', baseCost: 60,  growth: 1.17, start: 0, visibleAt: 20,   trashPerSec: 1, paperPerSec: 0.02, clickPower: 0 },
    { id: 'skunk',   icon: '🦨', baseCost: 750, growth: 1.22, start: 0, visibleAt: 2000, trashPerSec: 0, paperPerSec: 0,    clickPower: 0 },
  ];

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

  // ===================== CONFIG: challenges =====================
  const CHALLENGES = [
    { id: 'strike',       icon: '✋', unlock: { stat: 'feasts', n: 1 },   goal: 1.5e5, goalBestFraction: 0.5, restrict: { noClickTrash: true },             startBonus: { opossum: 15 }, reward: { clickBaseMult: 2 } },
    { id: 'diet',         icon: '🥗', unlock: { stat: 'feasts', n: 3 },   goal: 4e4, goalBestFraction: 0.1,   restrict: { trashMult: 0.1 },                 startBonus: null,           reward: { allMult: 3 } },
    { id: 'raccoonsOnly', icon: '🦝', unlock: { stat: 'feasts', n: 5 },   goal: 1e8, goalBestFraction: 1,   restrict: { noHire: ['opossum', 'skunk'] },   startBonus: null,           reward: { coatRaccoons: 2, coatMult: 2 } },
    { id: 'recycling',    icon: '♻️', unlock: { stat: 'feasts', n: 8 },   goal: 5e8, goalBestFraction: 0.4,   restrict: { noSecondary: true, clickMult: 0.5 },              startBonus: null,           reward: { recipeCostMult: 0.75, secondaryMult: 2 } },
    { id: 'inflation',    icon: '📈', unlock: { stat: 'harvests', n: 1 }, goal: 1e9, goalBestFraction: 1,   restrict: { growthAdd: 0.1 },                 startBonus: null,           reward: { growthAdd: -0.02 } },
    { id: 'amnesia',      icon: '❓', unlock: { stat: 'harvests', n: 2 }, goal: 3e9, goalBestFraction: 0.5,   restrict: { noResearch: true },               startBonus: null,           reward: { researchCostMult: 0.1, tangerineMult: 2 } },
  ];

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
    { id: 'animalControl',   icon: '🚐', kind: 'bad',  weight: 14,  guard: [{ stat: 'own.opossum', n: 4 }, { stat: 'feasts', n: 1 }], effect: { type: 'loseCreature', creature: 'opossum', fraction: 0.15 } },
    { id: 'recyclingDay',    icon: '♻️', kind: 'bad',  weight: 14,  guard: [], effect: { type: 'timed', duration: 180, mods: { passive: 0.5, secondary: 0.5 } } },
    { id: 'orangeCat',       icon: '🐈', kind: 'bad',  weight: 14,  guard: [], effect: { type: 'timed', duration: 120, mods: { click: 0.25 } } },
    { id: 'storm',           icon: '⛈️', kind: 'bad',  weight: 14,  guard: [{ stat: 'feasts', n: 1 }], effect: { type: 'loseTrash', seconds: 60 } },
  ];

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

  const DATA = { CONFIG, RESOURCES, CREATURES, RECIPES, RESEARCH, TSHOP, GSHOP, MONUMENT,
                 CHALLENGES, EVENTS, ACHIEVEMENTS, QOL, softcap, softcapLog };
  if (typeof module !== 'undefined' && module.exports) module.exports = DATA;
  else root.DATA = DATA;
})(this);
