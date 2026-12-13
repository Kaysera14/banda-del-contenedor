// La Banda del Contenedor — pure game engine.
// Contract: docs/ARCHITECTURE.md §4. No DOM, no Math.random, no Date.now() (except serialize).
(function (root) {
  'use strict';
  const DATA = (typeof module !== 'undefined' && module.exports) ? require('./data.js') : root.DATA;
  const { CONFIG, CREATURES, RECIPES, RESEARCH, TSHOP, GSHOP, MONUMENT, CHALLENGES, EVENTS, ACHIEVEMENTS, softcap, softcapLog } = DATA;

  const byId = (arr) => Object.fromEntries(arr.map((x) => [x.id, x]));
  const CRE = byId(CREATURES), REC = byId(RECIPES), RES = byId(RESEARCH), TS = byId(TSHOP), GS = byId(GSHOP);
  const CH = byId(CHALLENGES), EV = byId(EVENTS), ACH = byId(ACHIEVEMENTS);
  const RESOURCE_FIELD = { trash: 'trash', clothes: 'clothes', paper: 'paper', glass: 'glass', tangerine: 'tangerines', grape: 'grapes' };
  const SECONDARY = ['clothes', 'paper', 'glass'];
  const zeroMap = (arr) => Object.fromEntries(arr.map((x) => [x.id, 0]));

  // ===================== state =====================
  function newState() {
    return {
      v: CONFIG.SAVE_VERSION,
      trash: 0, clothes: 0, paper: 0, glass: 0,
      runTotal: 0, runTime: 0,
      creatures: Object.fromEntries(CREATURES.map((c) => [c.id, c.start])),
      crafted: zeroMap(RECIPES),
      research: zeroMap(RESEARCH),
      skunk: { active: false, remaining: 0, cooldown: 0, count: 0 },
      tangerines: 0, tangerinesCycle: 0,
      orchardAcc: 0,          // fractional tangerines from the Orchard (only whole ones are added to tangerines)
      tshop: zeroMap(TSHOP),
      grapes: 0,
      gshop: zeroMap(GSHOP),
      monument: 0,
      won: false,
      challenge: { active: null, goal: 0, done: Object.fromEntries(CHALLENGES.map((c) => [c.id, false])) },
      events: { nextIn: CONFIG.EVENTS.firstAt, pending: null, lastKind: 'bad', log: [] },
      effects: [],
      auto: { skunk: true, hire: { raccoon: true, opossum: true, skunk: true }, research: true,
              craft: Object.fromEntries(RECIPES.map((r) => [r.id, true])),
              feast: true, feastThreshold: CONFIG.AUTO.feastDefaultThreshold, claim: true },
      ach: {},
      stats: { clicks: 0, lifetimeTrash: 0, playTime: 0, skunkUses: 0, craftsTotal: 0,
               crafts: zeroMap(RECIPES),
               feasts: 0, harvests: 0, tangerinesEarned: 0, grapesEarned: 0,
               goodEvents: 0, badEvents: 0, eventsSeen: 0, bestRunTotal: 0 },
      time: 0,
      lastSave: 0,
    };
  }

  // ===================== helpers =====================
  function restrict(s) { const a = s.challenge && s.challenge.active; return a && CH[a] ? CH[a].restrict : {}; }
  function L(s, id) { return restrict(s).noResearch ? 0 : (s.research[id] || 0); }
  function T(s, id) { return s.tshop[id] || 0; }
  function G(s, id) { return s.gshop[id] || 0; }
  function rv(id) { return RES[id].effect.value; }
  function tv(id) { return TS[id].effect.value; }
  function gv(id) { return GS[id].effect.value; }
  // Reward combinator over completed challenges: product, or sum for growthAdd.
  function rc(s, field) {
    let v = field === 'growthAdd' ? 0 : 1;
    for (const c of CHALLENGES) {
      if (!s.challenge.done[c.id] || c.reward[field] === undefined) continue;
      if (field === 'growthAdd') v += c.reward[field]; else v *= c.reward[field];
    }
    return v;
  }
  function rcCoatRaccoons(s) {
    for (const c of CHALLENGES) if (s.challenge.done[c.id] && c.reward.coatRaccoons !== undefined) return c.reward.coatRaccoons;
    return REC.coat.creatures.raccoon;
  }
  function effectMult(s, key) {
    let m = 1;
    for (const e of s.effects) if (e.mods && e.mods[key] !== undefined) m *= e.mods[key];
    return m;
  }
  function achCount(s) { let n = 0; for (const k in s.ach) if (s.ach[k] && ACH[k]) n++; return n; }
  function qol(s, key) {
    for (const a of ACHIEVEMENTS) if (a.unlock === key && s.ach[a.id]) return true;
    return false;
  }

  // ===================== stats & conditions =====================
  function statValue(s, path) {
    const dot = path.indexOf('.');
    if (dot > 0) {
      const head = path.slice(0, dot), tail = path.slice(dot + 1);
      if (head === 'own') return s.creatures[tail] || 0;
      if (head === 'res') return s[RESOURCE_FIELD[tail] || tail] || 0;
      if (head === 'crafted') return s.crafted[tail] || 0;
      if (head === 'crafts') return s.stats.crafts[tail] || 0;
    }
    if (path === 'runTotal') return s.runTotal;
    if (path === 'challengesDone') return Object.values(s.challenge.done).filter(Boolean).length;
    const v = s.stats[path];
    return typeof v === 'number' ? v : 0;
  }
  function checkCond(s, cond) {
    if (!cond) return true;
    if (Array.isArray(cond)) return cond.every((c) => checkCond(s, c));
    if (cond.any) return cond.any.some((c) => checkCond(s, c));
    return statValue(s, cond.stat) >= cond.n;
  }

  // ===================== derived values (§4.2) =====================
  // Unspent-currency boosts use a logarithmic softcap so the two layers cannot compound each other.
  // They do not apply while a challenge is active (a challenge is a clean test of the run).
  const inChallenge = (s) => !!(s.challenge && s.challenge.active);
  function tangerineBoost(s) { return inChallenge(s) ? 1 : 1 + CONFIG.TANGERINE.boostPer * softcapLog(s.tangerines, CONFIG.TANGERINE.boostSoftcap); }
  function grapeTrashBoost(s) { return inChallenge(s) ? 1 : 1 + CONFIG.GRAPE.trashBoostPer * softcapLog(s.grapes, CONFIG.GRAPE.boostSoftcap); }
  function grapeTangerineBoost(s) { return inChallenge(s) ? 1 : 1 + CONFIG.GRAPE.tangerineBoostPer * softcapLog(s.grapes, CONFIG.GRAPE.boostSoftcap); }
  function achMult(s) { return 1 + CONFIG.ACH_BONUS * achCount(s); }
  function skunkMult(s) {
    return s.skunk.active ? 1 + CONFIG.SKUNK.trashPerSkunk * softcap(s.skunk.count, CONFIG.SKUNK.countSoftcap) : 1;
  }

  function allMult(s) {
    const R = restrict(s);
    return Math.pow(rv('map'), L(s, 'map'))
      * (1 + REC.perfume.effect.allMultAdd * s.crafted.perfume)
      * Math.pow(REC.truck.effect.allMultPow, s.crafted.truck)
      * tangerineBoost(s) * grapeTrashBoost(s) * achMult(s)
      * rc(s, 'allMult')
      * Math.pow(gv('must'), G(s, 'must')) * Math.pow(MONUMENT.allMult, s.monument)
      * (R.trashMult !== undefined ? R.trashMult : 1)
      * effectMult(s, 'all') * skunkMult(s);
  }
  function opossumUnit(s) {
    return CRE.opossum.trashPerSec * Math.pow(rv('flashlight'), L(s, 'flashlight')) * (1 + REC.squad.effect.opossumMultAdd * s.crafted.squad);
  }
  function coatUnit(s) { return REC.coat.effect.trashPerSec * Math.pow(rv('lining'), L(s, 'lining')) * rc(s, 'coatMult'); }
  function gangUnit(s) { return REC.gang.effect.trashPerSec * Math.pow(rv('megaphone'), L(s, 'megaphone')); }
  function passiveRate(s) {
    return (s.creatures.opossum * opossumUnit(s) + s.crafted.coat * coatUnit(s) + s.crafted.gang * gangUnit(s))
      * allMult(s) * Math.pow(tv('ferment'), T(s, 'ferment')) * effectMult(s, 'passive');
  }
  function clickValue(s) {
    if (restrict(s).noClickTrash) return 0;
    const base = CONFIG.CLICK.trashPerRaccoon * s.creatures.raccoon * rc(s, 'clickBaseMult')
      * Math.pow(rv('gloves'), L(s, 'gloves'))
      * (1 + REC.cart.effect.clickMultAdd * s.crafted.cart)
      * Math.pow(tv('paws'), T(s, 'paws')) * allMult(s);
    const rcm = restrict(s).clickMult !== undefined ? restrict(s).clickMult : 1;
    return (base + rv('sticky') * L(s, 'sticky') * passiveRate(s)) * effectMult(s, 'click') * rcm;
  }
  function autoClicksPerSec(s) {
    let n = 0;
    for (const k in CONFIG.AUTO_CLICKS) if (qol(s, k)) n += CONFIG.AUTO_CLICKS[k];
    return n;
  }
  function secondaryMult(s) {
    if (restrict(s).noSecondary) return 0;
    return (1 + REC.perfume.effect.secondaryMultAdd * s.crafted.perfume)
      * Math.pow(tv('eye'), T(s, 'eye')) * rc(s, 'secondaryMult') * effectMult(s, 'secondary');
  }
  function rates(s) {
    const sm = secondaryMult(s);
    const skSec = s.skunk.active ? CONFIG.SKUNK.clothesPaperMult : 1;
    const bags = Math.pow(rv('bags'), L(s, 'bags'));
    const clothesPerClick = CONFIG.CLICK.clothesPerClick * bags * sm * skSec;
    return {
      clothesPerClick,
      clothes: s.crafted.coat * REC.coat.effect.clothesPerSec * bags * sm * skSec + autoClicksPerSec(s) * clothesPerClick,
      paper: s.creatures.opossum * CRE.opossum.paperPerSec * Math.pow(rv('filing'), L(s, 'filing'))
        * Math.pow(rv('flashlight'), L(s, 'flashlight')) * sm * skSec,   // the flashlight finds paper too
      glass: s.skunk.active ? CONFIG.SKUNK.glassPerSkunk * s.skunk.count * Math.pow(rv('magnifier'), L(s, 'magnifier')) * sm : 0,
    };
  }
  function skunkDuration(s) { return CONFIG.SKUNK.duration + rv('whistle') * L(s, 'whistle'); }
  function skunkCooldown(s) { return Math.max(0, CONFIG.SKUNK.cooldown - rv('nap') * L(s, 'nap')); }

  function incomeEstimate(s, cps = 0) {
    const V = (st) => passiveRate(st) + clickValue(st) * (cps + autoClicksPerSec(st));
    if (s.creatures.skunk >= 1) {
      const dur = skunkDuration(s), cd = skunkCooldown(s);
      const up = dur / (dur + cd);
      const on = Object.assign({}, s, { skunk: { active: true, remaining: dur, cooldown: 0, count: s.creatures.skunk } });
      const off = Object.assign({}, s, { skunk: { active: false, remaining: 0, cooldown: 0, count: 0 } });
      return up * V(on) + (1 - up) * V(off);
    }
    return V(s);
  }
  function eventIncome(s) { return passiveRate(s) + clickValue(s) * (autoClicksPerSec(s) + 1); }
  function offlineEfficiency(s) {
    const O = CONFIG.OFFLINE;
    return O.baseEfficiency + tv('longNap') * T(s, 'longNap') + (qol(s, 'offline25') ? O.achBonus : 0);
  }

  // ===================== unlocks =====================
  function isUnlocked(s, what) {
    const V = CONFIG.VISIBILITY;
    switch (what) {
      case 'tab.workshop': return RECIPES.some((r) => recipeVisible(s, r.id));
      case 'tab.research': return s.stats.lifetimeTrash >= V.researchTabLifetime;
      case 'tab.feast': return s.runTotal >= V.feastTabRunTotal || s.stats.feasts >= 1;
      case 'tab.harvest': return s.tangerinesCycle >= V.harvestTabCycle || s.stats.harvests >= 1;
      case 'tab.challenges': return s.stats.feasts >= 1;
      case 'tab.stats': return true;
    }
    if (what.startsWith('res.')) {
      const id = what.slice(4);
      const field = RESOURCE_FIELD[id];
      if (!field) return false;
      if ((s[field] || 0) > 0) return true;
      if (id === 'trash') return s.stats.lifetimeTrash > 0;
      if (id === 'tangerine') return s.stats.feasts >= 1;
      if (id === 'grape') return s.stats.harvests >= 1;
      return s.stats.feasts >= 1;   // secondary: "ever earned" approximated by "past the first Feast"
    }
    return false;
  }

  // ===================== trash & clicking =====================
  function gainTrash(s, n) {
    if (!(n > 0)) return;
    s.trash += n; s.runTotal += n; s.stats.lifetimeTrash += n;
    if (s.runTotal > s.stats.bestRunTotal) s.stats.bestRunTotal = s.runTotal;
  }
  // Hard cap on manual clicks per second of game time (blocks external autoclickers).
  // Returns null when the click is ignored.
  function click(s) {
    const sec = Math.floor(s.time);
    if (!s.clickWin || s.clickWin.sec !== sec) s.clickWin = { sec, n: 0 };
    if (s.clickWin.n >= CONFIG.CLICK.maxPerSecond) return null;
    s.clickWin.n++;
    s.stats.clicks++;
    const trash = clickValue(s);
    const clothes = rates(s).clothesPerClick;
    gainTrash(s, trash);
    s.clothes += clothes;
    return { trash, clothes };
  }

  // ===================== creatures =====================
  function creatureVisible(s, id) { const c = CRE[id]; return !!c && (s.runTotal >= c.visibleAt || s.creatures[id] > 0); }
  function creatureBlocked(s, id) { const nh = restrict(s).noHire; return !!(nh && nh.indexOf(id) >= 0); }
  function hireGrowth(s, id) { return CRE[id].growth + (restrict(s).growthAdd || 0) + rc(s, 'growthAdd'); }
  function hireFirst(s, id) {
    const c = CRE[id];
    const exp = Math.max(0, s.creatures[id] - c.start);
    return c.baseCost * Math.pow(hireGrowth(s, id), exp) * Math.pow(rv('flyers'), L(s, 'flyers'));
  }
  function hireCost(s, id, n = 1) {
    if (!CRE[id] || n < 1) return 0;
    const g = hireGrowth(s, id), first = hireFirst(s, id);
    return Math.ceil(first * (Math.pow(g, n) - 1) / (g - 1) - 1e-9);
  }
  function maxHire(s, id) {
    if (!CRE[id]) return 0;
    const g = hireGrowth(s, id), first = hireFirst(s, id);
    let n = Math.floor(Math.log(s.trash * (g - 1) / first + 1) / Math.log(g));
    if (!isFinite(n) || n < 0) n = 0;
    while (n > 0 && hireCost(s, id, n) > s.trash) n--;
    while (hireCost(s, id, n + 1) <= s.trash) n++;
    return n;
  }
  function hire(s, id, n = 1) {
    n = Math.floor(n);
    if (!CRE[id] || n < 1 || creatureBlocked(s, id) || !creatureVisible(s, id)) return 0;
    const cost = hireCost(s, id, n);
    if (cost > s.trash) return 0;
    s.trash -= cost;
    s.creatures[id] += n;
    return n;
  }

  // ===================== recipes =====================
  function recipeVisible(s, id) { return !!REC[id] && checkCond(s, REC[id].visible); }
  function recipeCost(s, id) {
    const r = REC[id];
    const creatures = Object.assign({}, r.creatures);
    if (id === 'coat') creatures.raccoon = rcCoatRaccoons(s);
    const res = {};
    const k = Math.pow(r.growth, s.crafted[id]) * rc(s, 'recipeCostMult');
    for (const rid in r.cost) {
      const sh = (id === 'coat' && rid === 'clothes') ? Math.pow(tv('secondhand'), T(s, 'secondhand')) : 1;
      res[rid] = Math.ceil(r.cost[rid] * k * sh - 1e-9);
    }
    return { creatures, res };
  }
  function canCraft(s, id) {
    const r = REC[id];
    if (!r || !recipeVisible(s, id) || s.crafted[id] >= r.cap) return false;
    const c = recipeCost(s, id);
    for (const k in c.creatures) if (s.creatures[k] < c.creatures[k]) return false;
    for (const k in c.res) if (s[k] < c.res[k]) return false;
    return true;
  }
  function craft(s, id, n = 1) {
    let done = 0;
    while (done < n && canCraft(s, id)) {
      const c = recipeCost(s, id);
      for (const k in c.creatures) s.creatures[k] -= c.creatures[k];
      for (const k in c.res) s[k] -= c.res[k];
      s.crafted[id]++; s.stats.crafts[id]++; s.stats.craftsTotal++;
      done++;
    }
    return done;
  }

  // ===================== research =====================
  function researchCost(s, id) {
    const r = RES[id];
    return Math.ceil(r.baseCost * Math.pow(r.growth, s.research[id]) * rc(s, 'researchCostMult') - 1e-9);
  }
  function researchVisible(s, id) {
    const r = RES[id], lvl = s.research[id];
    if (!r || restrict(s).noResearch || lvl >= r.cap) return false;
    if (!(lvl > 0 || checkCond(s, r.prereq))) return false;
    return s.runTotal >= CONFIG.VISIBILITY.researchVisibleFraction * researchCost(s, id);
  }
  function buyResearch(s, id) {
    const r = RES[id];
    if (!r || restrict(s).noResearch) return false;
    const lvl = s.research[id];
    if (lvl >= r.cap) return false;
    if (!(lvl > 0 || researchVisible(s, id))) return false;
    const cost = researchCost(s, id);
    if (cost > s.trash) return false;
    s.trash -= cost;
    s.research[id]++;
    return true;
  }

  // ===================== skunks =====================
  function canActivateSkunks(s) { return s.creatures.skunk >= 1 && !s.skunk.active && s.skunk.cooldown <= 0; }
  function activateSkunks(s) {
    if (!canActivateSkunks(s)) return false;
    s.skunk.active = true;
    s.skunk.remaining = skunkDuration(s);
    s.skunk.count = s.creatures.skunk;
    s.skunk.cooldown = 0;
    s.stats.skunkUses++;
    s.effects = s.effects.filter((e) => e.id !== 'orangeCat');
    return true;
  }

  // ===================== events (§4.9) =====================
  function rollEvent(s, rng) {
    if (s.time + 1e-6 < CONFIG.EVENTS.firstAt) return null;
    let pool = EVENTS.filter((e) => checkCond(s, e.guard));
    if (s.events.lastKind === 'bad') pool = pool.filter((e) => e.kind === 'good');
    if (!pool.length) return null;
    const total = pool.reduce((a, e) => a + e.weight, 0);
    let r = rng() * total;
    for (const e of pool) { r -= e.weight; if (r < 0) return e.id; }
    return pool[pool.length - 1].id;
  }
  function avgGlassRate(s) {
    const dur = skunkDuration(s), cd = skunkCooldown(s);
    return CONFIG.SKUNK.glassPerSkunk * s.creatures.skunk * Math.pow(rv('magnifier'), L(s, 'magnifier')) * secondaryMult(s) * dur / (dur + cd);
  }
  function secondaryRatesPerSec(s) {
    const r = rates(s);
    return { clothes: r.clothes + r.clothesPerClick, paper: r.paper, glass: avgGlassRate(s) };
  }
  function applyEvent(s, id) {
    const ev = EV[id];
    if (!ev) return null;
    const E = CONFIG.EVENTS, f = ev.effect, good = ev.kind === 'good';
    const lucky = G(s, 'luckyStreak') >= 1;
    const im = good && lucky ? E.luckyInstantMult : 1;
    const dm = good && lucky ? E.luckyDurationMult : 1;
    const secOn = restrict(s).noSecondary ? 0 : 1;
    const gains = {}, losses = {}, before = {};
    const addSec = (rid, amt) => { amt *= secOn; s[rid] += amt; gains[rid] = (gains[rid] || 0) + amt; };
    switch (f.type) {
      case 'instantIncome': {
        const t = Math.max(f.min, f.seconds * eventIncome(s)) * im;
        const before = s.trash; gainTrash(s, t); gains.trash = s.trash - before;
        const sr = secondaryRatesPerSec(s);
        for (const rid of SECONDARY) addSec(rid, Math.max(f.secondaryMin, f.secondarySeconds * sr[rid]) * im);
        break;
      }
      case 'timed': {
        const dur = f.duration * dm;
        const ex = s.effects.find((e) => e.id === id);
        if (ex) { ex.remaining = dur; ex.duration = dur; }
        else s.effects.push({ id, mods: Object.assign({}, f.mods), remaining: dur, duration: dur });
        break;
      }
      case 'gift': {
        const add = (cid, n) => { s.creatures[cid] += n; gains[cid] = n; };
        add('raccoon', Math.max(f.min, Math.floor(f.fraction * s.creatures.raccoon)) * im);
        if (creatureVisible(s, 'opossum') && !creatureBlocked(s, 'opossum'))
          add('opossum', Math.max(f.min, Math.floor(f.fraction * s.creatures.opossum)) * im);
        if (s.creatures.skunk >= 1 && !creatureBlocked(s, 'skunk')) add('skunk', f.skunk * im);
        break;
      }
      case 'secondaryIncome': {
        const sr = secondaryRatesPerSec(s);
        for (const rid of f.resources) addSec(rid, Math.max(f.min, f.seconds * sr[rid]) * im);
        break;
      }
      case 'glassGift':
        addSec('glass', Math.max(f.min, f.fractionOfCurrent * s.glass + f.perSkunk * s.creatures.skunk) * im);
        break;
      case 'secondaryFraction':
        for (const rid of SECONDARY) addSec(rid, Math.max(f.min, f.fraction * s[rid]) * im);
        break;
      case 'loseCreature': {
        const owned = s.creatures[f.creature];
        before[f.creature] = owned;
        if (owned < E.minCreaturesForLoss) break;
        let lost = Math.floor(owned * f.fraction);
        lost = Math.min(Math.max(lost, 1), Math.floor(owned * E.lossCapFraction));
        lost = Math.max(0, Math.min(lost, owned - 1));
        s.creatures[f.creature] -= lost;
        losses[f.creature] = lost;
        break;
      }
      case 'loseTrash': {
        const lost = Math.max(0, Math.min(f.seconds * passiveRate(s), E.lossCapFraction * s.trash));
        before.trash = s.trash;
        s.trash -= lost;
        losses.trash = lost;
        break;
      }
    }
    return { id, kind: ev.kind, gains, losses, before };
  }
  function logEvent(s, id, kind, claimed) {
    s.events.log.unshift({ t: s.time, id, kind, claimed });
    if (s.events.log.length > CONFIG.EVENTS.logSize) s.events.log.length = CONFIG.EVENTS.logSize;
  }
  function markPendingLog(s, id, claimed) {
    const e = s.events.log.find((x) => x.id === id && x.claimed === null);
    if (e) e.claimed = claimed;
  }
  function claimEvent(s) {
    const p = s.events.pending;
    if (!p) return null;
    s.events.pending = null;
    const res = applyEvent(s, p.id);
    s.stats.goodEvents++;
    markPendingLog(s, p.id, true);
    return res;
  }
  function dismissEvent(/* s */) { /* bad events are applied when they fire; UI-only */ }

  // ===================== challenges =====================
  function challengeUnlocked(s, id) { return !!CH[id] && checkCond(s, CH[id].unlock); }
  // Goal scales with the player's record run so a challenge started late is not instant.
  // Frozen in s.challenge.goal when the challenge starts.
  function challengeGoal(s, id) {
    if (!CH[id]) return null;
    if (s.challenge.active === id && s.challenge.goal > 0) return s.challenge.goal;
    return Math.max(CH[id].goal, (CH[id].goalBestFraction || 0) * s.stats.bestRunTotal);
  }
  function startChallenge(s, id) {
    if (!CH[id] || !challengeUnlocked(s, id) || s.challenge.done[id] || s.challenge.active) return false;
    const goal = challengeGoal(s, id);
    doFeast(s, { force: true });
    s.challenge.active = id;
    s.challenge.goal = goal;
    const b = CH[id].startBonus;
    if (b) for (const k in b) s.creatures[k] += b[k];
    return true;
  }
  function abandonChallenge(s) { s.challenge.active = null; s.challenge.goal = 0; }
  function challengeProgress(s) {
    const a = s.challenge.active;
    if (!a || !CH[a]) return null;
    return { id: a, cur: s.runTotal, goal: challengeGoal(s, a) };
  }

  // ===================== prestige (§4.5–4.8) =====================
  function tangerineMult(s) {
    return grapeTangerineBoost(s) * Math.pow(gv('bunch'), G(s, 'bunch')) * Math.pow(MONUMENT.tangerineMult, s.monument) * rc(s, 'tangerineMult');
  }
  // Feast softcap: above it the gain grows with the square root. Raised by Basket levels and Golden Dumpster stages.
  function feastSoftcap(s) {
    return CONFIG.TANGERINE.softcap * Math.pow(gv('basket'), G(s, 'basket')) * Math.pow(MONUMENT.feastCapMult, s.monument);
  }
  function feastGainRaw(s) {
    const C = CONFIG.TANGERINE;
    return Math.pow(s.runTotal / C.base, 1 / C.exponent) * tangerineMult(s);
  }
  function feastGain(s) { return Math.floor(softcap(feastGainRaw(s), feastSoftcap(s)) + 1e-9); }
  function nextTangerineAt(s) {
    const C = CONFIG.TANGERINE, cap = feastSoftcap(s), y = feastGain(s) + 1;
    const raw = y <= cap ? y : y * y / cap;   // inverse of softcap(x, cap)
    return C.base * Math.pow(raw / tangerineMult(s), C.exponent);
  }
  // Orchard: passive tangerines per second = fraction × current feastGain (not during challenges).
  function orchardRate(s) {
    const l = G(s, 'orchard');
    if (l < 1 || inChallenge(s)) return 0;
    return GS.orchard.effect.values[l - 1] * feastGain(s);
  }
  function addTangerines(s, n) { s.tangerines += n; s.tangerinesCycle += n; s.stats.tangerinesEarned += n; }
  // Prestige gains are computed as if no challenge were active ("normal" gain: boosts on).
  const noChallenge = (s) => Object.assign({}, s, { challenge: { active: null, goal: 0, done: s.challenge.done } });
  function canFeast(s) { return feastGain(s) >= 1; }
  function resetRun(s, kind) {
    const keepIdx = kind === 'feast' ? G(s, 'den') : 0;
    const keep = keepIdx > 0 ? GS.den.effect.values[keepIdx - 1] : 0;
    const fam = T(s, 'family');
    for (const c of CREATURES) {
      const bonus = fam > 0 && tv('family')[c.id] ? tv('family')[c.id] * fam : 0;
      s.creatures[c.id] = c.start + bonus + Math.floor(s.creatures[c.id] * keep);
    }
    for (const r of RECIPES) s.crafted[r.id] = Math.floor(s.crafted[r.id] * keep);
    const keepResearch = kind === 'feast' ? T(s, 'memory') >= 1 : G(s, 'roots') >= 1;
    if (!keepResearch) for (const r of RESEARCH) s.research[r.id] = 0;
    const pl = T(s, 'pantry');
    s.trash = pl > 0 ? TS.pantry.effect.values[pl - 1] : 0;
    s.clothes = 0; s.paper = 0; s.glass = 0;
    s.runTotal = 0; s.runTime = 0;
    s.skunk = { active: false, remaining: 0, cooldown: 0, count: 0 };
  }
  function doFeast(s, opts = {}) {
    const gain = feastGain(noChallenge(s));
    if (!opts.force && gain < 1) return 0;
    s.challenge.active = null; s.challenge.goal = 0;
    if (gain >= 1) { addTangerines(s, gain); s.stats.feasts++; }
    resetRun(s, 'feast');
    return gain;
  }
  function harvestGain(s) {
    const GR = CONFIG.GRAPE;   // cube root by default: grapes grow slower than the tangerines behind them
    return Math.floor(Math.pow((s.tangerinesCycle + feastGain(s)) / GR.base, 1 / GR.exponent) + 1e-9);
  }
  function nextGrapeAt(s) { return CONFIG.GRAPE.base * Math.pow(harvestGain(s) + 1, CONFIG.GRAPE.exponent); }
  function canHarvest(s) { return harvestGain(s) >= 1; }
  function doHarvest(s) {
    const gain = harvestGain(noChallenge(s));
    if (gain < 1) return 0;
    s.challenge.active = null; s.challenge.goal = 0;
    s.grapes += gain; s.stats.grapesEarned += gain; s.stats.harvests++;
    const keepAuto = G(s, 'heritage') >= 1;
    for (const it of TSHOP) if (!(keepAuto && it.category === 'automation')) s.tshop[it.id] = 0;
    const cl = G(s, 'cellar');
    s.tangerines = cl > 0 ? GS.cellar.effect.values[cl - 1] : 0;
    s.tangerinesCycle = 0; s.orchardAcc = 0;
    resetRun(s, 'harvest');
    return gain;
  }

  // ===================== shops & monument =====================
  function tshopCost(s, id) { const it = TS[id]; if (!it) return null; const l = s.tshop[id]; return l < it.costs.length ? it.costs[l] : null; }
  function gshopCost(s, id) { const it = GS[id]; if (!it) return null; const l = s.gshop[id]; return l < it.costs.length ? it.costs[l] : null; }
  function buyTshop(s, id) {
    const c = tshopCost(s, id);
    if (c === null || c > s.tangerines) return false;
    s.tangerines -= c; s.tshop[id]++;
    return true;
  }
  function buyGshop(s, id) {
    const c = gshopCost(s, id);
    if (c === null || c > s.grapes) return false;
    s.grapes -= c; s.gshop[id]++;
    return true;
  }
  function monumentCost(s) { return s.monument < MONUMENT.costs.length ? MONUMENT.costs[s.monument] : null; }
  function buyMonument(s) {
    const c = monumentCost(s);
    if (c === null || c > s.grapes) return false;
    s.grapes -= c; s.monument++;
    if (s.monument >= MONUMENT.costs.length) s.won = true;
    return true;
  }

  // ===================== achievements =====================
  function checkAchievements(s) {
    const out = [];
    for (const a of ACHIEVEMENTS) {
      if (s.ach[a.id]) continue;
      if (statValue(s, a.stat) >= a.n) { s.ach[a.id] = true; out.push(a.id); }
    }
    return out;
  }

  // ===================== automation (§4.10) =====================
  function runAutomation(s) {
    const notices = [];
    if (T(s, 'alarm') >= 1 && s.auto.skunk && canActivateSkunks(s)) activateSkunks(s);
    if (T(s, 'autoResearch') >= 1 && s.auto.research) {
      for (let i = 0; i < 5; i++) {
        let best = null, bestCost = Infinity;
        for (const r of RESEARCH) {
          if (!researchVisible(s, r.id)) continue;
          const c = researchCost(s, r.id);
          if (c <= s.trash && c < bestCost) { best = r.id; bestCost = c; }
        }
        if (!best || !buyResearch(s, best)) break;
      }
    }
    for (const [item, cid] of [['autoRaccoon', 'raccoon'], ['autoOpossum', 'opossum'], ['autoSkunk', 'skunk']]) {
      if (T(s, item) < 1 || !s.auto.hire[cid] || creatureBlocked(s, cid)) continue;
      for (let i = 0; i < 10; i++) {
        if (hireCost(s, cid) > CONFIG.AUTO.hireBudgetFraction * s.trash) break;
        if (!hire(s, cid, 1)) break;
      }
    }
    if (T(s, 'workshop') >= 1) {
      for (const r of RECIPES) if (s.auto.craft[r.id] && canCraft(s, r.id)) craft(s, r.id, 1);
    }
    if (G(s, 'autoFeast') >= 1 && s.auto.feast && !s.challenge.active && s.runTime >= CONFIG.AUTO.feastMinRunTime) {
      const gain = feastGain(s);
      if (gain >= Math.max(1, s.auto.feastThreshold * Math.max(1, s.tangerines))) {
        const g = doFeast(s);
        if (g > 0) notices.push({ type: 'autoFeast', data: { gain: g } });
      }
    }
    return notices;
  }

  // ===================== tick (§4.4) =====================
  function tick(s, dt, rng) {
    const notices = [];
    const E = CONFIG.EVENTS;
    // 1. time
    s.time += dt; s.runTime += dt; s.stats.playTime += dt;
    // 2. skunk
    if (s.skunk.active) {
      s.skunk.remaining -= dt;
      if (s.skunk.remaining <= 0) {
        s.skunk.active = false; s.skunk.remaining = 0; s.skunk.cooldown = skunkCooldown(s);
        notices.push({ type: 'skunkEnd' });
      }
    } else {
      s.skunk.cooldown = Math.max(0, s.skunk.cooldown - dt);
    }
    // 3. effects
    if (s.effects.length) {
      const keep = [];
      for (const e of s.effects) {
        e.remaining -= dt;
        if (e.remaining <= 0) notices.push({ type: 'effectEnd', id: e.id }); else keep.push(e);
      }
      s.effects = keep;
    }
    // 4. production
    const pr = passiveRate(s), cv = clickValue(s), ac = autoClicksPerSec(s), r = rates(s);
    gainTrash(s, pr * dt + cv * ac * dt);
    s.clothes += r.clothes * dt; s.paper += r.paper * dt; s.glass += r.glass * dt;
    // 4b. orchard: passive tangerines, whole ones only
    const orc = orchardRate(s);
    if (orc > 0) {
      s.orchardAcc += orc * dt;
      const whole = Math.floor(s.orchardAcc + 1e-9);
      if (whole >= 1) { s.orchardAcc = Math.max(0, s.orchardAcc - whole); addTangerines(s, whole); }
    }
    // 5. events
    const ev = s.events;
    if (ev.pending) {
      ev.pending.remaining -= dt;
      if (ev.pending.remaining <= 0) {
        const id = ev.pending.id;
        ev.pending = null;
        markPendingLog(s, id, false);
        notices.push({ type: 'eventMissed', id });
      }
    } else {
      ev.nextIn -= dt;
      if (ev.nextIn <= 0) {
        const id = rollEvent(s, rng);
        ev.nextIn = (E.minInterval + rng() * (E.maxInterval - E.minInterval)) * Math.pow(E.noseIntervalMult, T(s, 'nose'));
        if (id) {
          const kind = EV[id].kind;
          s.stats.eventsSeen++;
          ev.lastKind = kind;
          logEvent(s, id, kind, null);
          if (kind === 'good') {
            ev.pending = { id, remaining: E.claimWindow + E.noseClaimBonus * T(s, 'nose') };
            notices.push({ type: 'event', id, data: { id, kind } });
            if (G(s, 'catcher') >= 1 && s.auto.claim) {
              const res = claimEvent(s);
              notices.push({ type: 'eventClaimed', id, data: res });
            }
          } else {
            const res = applyEvent(s, id);
            s.stats.badEvents++;
            notices.push({ type: 'event', id, data: { id, kind, result: res } });
          }
        }
      }
    }
    // 6. challenge
    const a = s.challenge.active;
    if (a && CH[a] && s.runTotal >= challengeGoal(s, a)) {
      // completing a challenge ends the run with an automatic Feast (normal gain, reward already active),
      // topped up to a minimum so every completion pays some tangerines
      s.challenge.done[a] = true; s.challenge.active = null; s.challenge.goal = 0;
      let gain = doFeast(s, { force: true });
      const min = CONFIG.CHALLENGE.minTangerines;
      if (gain < min) {
        const extra = min - gain;
        s.tangerines += extra; s.tangerinesCycle += extra; s.stats.tangerinesEarned += extra;
        gain = min;
      }
      notices.push({ type: 'challengeDone', id: a, data: { gain } });
    }
    // 7. automation
    for (const n of runAutomation(s)) notices.push(n);
    // 8. achievements
    for (const id of checkAchievements(s)) notices.push({ type: 'achievement', id });
    return notices;
  }

  // ===================== offline (§4.12) =====================
  function offlineProgress(s, seconds) {
    const O = CONFIG.OFFLINE;
    if (!(seconds >= O.minSeconds)) return null;
    const secs = Math.min(seconds, O.maxSeconds);
    const copy = Object.assign({}, s, { effects: [], skunk: Object.assign({}, s.skunk, { active: false }) });
    const p = passiveRate(copy), c = clickValue(copy) * autoClicksPerSec(copy), r = rates(copy);
    const e = offlineEfficiency(s);
    const trash = (p + c) * secs * e, clothes = r.clothes * secs * e, paper = r.paper * secs * e;
    gainTrash(s, trash);
    s.clothes += clothes; s.paper += paper;
    // timers
    s.effects = s.effects.filter((x) => { x.remaining -= secs; return x.remaining > 0; });
    if (s.skunk.active) {
      const left = secs - s.skunk.remaining;
      if (left >= 0) {
        s.skunk.active = false; s.skunk.remaining = 0;
        s.skunk.cooldown = Math.max(0, skunkCooldown(s) - left);
      } else s.skunk.remaining -= secs;
    } else s.skunk.cooldown = Math.max(0, s.skunk.cooldown - secs);
    if (s.events.pending) {
      if (s.events.pending.remaining <= secs) {
        const id = s.events.pending.id;
        s.events.pending = null;
        markPendingLog(s, id, false);
      } else s.events.pending.remaining -= secs;
    }
    s.events.nextIn = Math.max(O.minEventCountdown, s.events.nextIn - secs);
    s.time += secs; s.runTime += secs;
    return { seconds: secs, trash, clothes, paper, efficiency: e };
  }

  // ===================== goal (§4.13) =====================
  function nextGoal(s, cps = 0) {
    let g;
    const a = s.challenge.active;
    if (a && CH[a]) g = { key: 'goal.challenge', params: { name: a }, cur: s.runTotal, target: challengeGoal(s, a), trash: true };
    else if (s.stats.feasts === 0) {
      const list = CONFIG.GOALS_EARLY;
      let target = list[list.length - 1];
      for (const x of list) if (x > s.runTotal) { target = x; break; }
      g = { key: target === 1e6 ? 'goal.firstTangerine' : 'goal.reach', params: { x: target }, cur: s.runTotal, target, trash: true };
    } else if (s.stats.harvests === 0) {
      g = { key: 'goal.firstGrape', params: {}, cur: s.tangerinesCycle + feastGain(s), target: CONFIG.GRAPE.base };
    } else if (s.monument < MONUMENT.costs.length) {
      g = { key: 'goal.monument', params: { stage: s.monument + 1 }, cur: s.grapes, target: monumentCost(s) };
    } else g = { key: 'goal.done', params: {}, cur: 1, target: 1 };
    let eta = null;
    if (g.trash) {
      const inc = incomeEstimate(s, cps);
      eta = inc > 0 ? Math.max(0, (g.target - g.cur) / inc) : null;
    }
    return { key: g.key, params: g.params, cur: g.cur, target: g.target, pct: Math.max(0, Math.min(1, g.target > 0 ? g.cur / g.target : 1)), eta };
  }

  // ===================== save (§4.14) =====================
  function serialize(s) { s.lastSave = Date.now(); return JSON.stringify(s); }
  const isObj = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);
  function mergeInto(def, saved) {
    if (!isObj(saved)) return def;
    for (const k of Object.keys(def)) {
      if (!(k in saved)) continue;
      const d = def[k], v = saved[k];
      if (typeof d === 'number') { if (typeof v === 'number' && isFinite(v)) def[k] = v; }
      else if (typeof d === 'boolean') { if (typeof v === 'boolean') def[k] = v; }
      else if (typeof d === 'string') { if (typeof v === 'string') def[k] = v; }
      else if (isObj(d)) mergeInto(d, v);
    }
    return def;
  }
  function deserialize(str) {
    let o;
    try { o = JSON.parse(str); } catch (e) { return newState(); }
    if (!isObj(o) || o.v !== CONFIG.SAVE_VERSION) return newState();
    const s = mergeInto(newState(), o);
    // special fields (null defaults, arrays, free-form maps)
    if (isObj(o.challenge) && typeof o.challenge.active === 'string' && CH[o.challenge.active]) s.challenge.active = o.challenge.active;
    if (isObj(o.challenge) && typeof o.challenge.goal === 'number' && isFinite(o.challenge.goal) && o.challenge.goal > 0) s.challenge.goal = o.challenge.goal;
    if (isObj(o.events)) {
      const p = o.events.pending;
      if (isObj(p) && EV[p.id] && typeof p.remaining === 'number' && isFinite(p.remaining)) s.events.pending = { id: p.id, remaining: p.remaining };
      if (s.events.lastKind !== 'good' && s.events.lastKind !== 'bad') s.events.lastKind = 'bad';
      if (Array.isArray(o.events.log)) {
        s.events.log = o.events.log.filter((x) => isObj(x) && EV[x.id])
          .slice(0, CONFIG.EVENTS.logSize)
          .map((x) => ({ t: isFinite(x.t) ? x.t : 0, id: x.id, kind: EV[x.id].kind, claimed: typeof x.claimed === 'boolean' ? x.claimed : null }));
      }
    }
    if (Array.isArray(o.effects)) {
      s.effects = o.effects.filter((e) => isObj(e) && isObj(e.mods) && isFinite(e.remaining) && e.remaining > 0)
        .map((e) => {
          const mods = {};
          for (const k of ['click', 'passive', 'secondary', 'all']) if (typeof e.mods[k] === 'number' && isFinite(e.mods[k])) mods[k] = e.mods[k];
          return { id: String(e.id), mods, remaining: e.remaining, duration: isFinite(e.duration) && e.duration > 0 ? e.duration : e.remaining };
        });
    }
    if (isObj(o.ach)) for (const k in o.ach) if (ACH[k] && o.ach[k] === true) s.ach[k] = true;
    return s;
  }

  // ===================== formatting (§4.15) =====================
  const SUFFIXES = ['K', 'M', 'B', 'T', 'Qa', 'Qi', 'Sx', 'Sp', 'Oc', 'No'];
  function fmt(n, notation = 'suffix') {
    if (typeof n !== 'number' || isNaN(n)) return '0';
    if (!isFinite(n)) return '∞';
    if (n < 0) return '-' + fmt(-n, notation);
    if (n < 1000) return String(n < 10 && n % 1 ? n.toFixed(1) : Math.floor(n));
    if (notation === 'sci' || n >= 1e33) {
      let e = Math.floor(Math.log10(n)), m = n / Math.pow(10, e);
      if (Number(m.toFixed(2)) >= 10) { m /= 10; e++; }
      return m.toFixed(2) + 'e' + e;
    }
    let k = Math.floor(Math.log10(n) / 3);
    let v = n / Math.pow(1000, k);
    if (v < 1) { k--; v *= 1000; }   // float guard
    let str = v < 100 ? v.toFixed(2) : v.toFixed(1);
    if (Number(str) >= 1000) {
      if (k < SUFFIXES.length) { k++; v /= 1000; str = v.toFixed(2); }
      else return fmt(n, 'sci');
    }
    if (k > SUFFIXES.length) return fmt(n, 'sci');
    return str + SUFFIXES[k - 1];
  }
  function fmtTime(sec) {
    sec = Math.max(0, Math.floor(sec || 0));
    const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), x = sec % 60;
    const p = (v) => (v < 10 ? '0' : '') + v;
    return h > 0 ? h + ':' + p(m) + ':' + p(x) : m + ':' + p(x);
  }

  const Engine = {
    newState, statValue, checkCond,
    allMult, passiveRate, clickValue, autoClicksPerSec, secondaryMult, rates, incomeEstimate, eventIncome,
    tangerineBoost, grapeTrashBoost, grapeTangerineBoost, achMult, offlineEfficiency, qol, effectMult, restrict,
    tangerineMult, achCount, skunkMult,
    isUnlocked, click, gainTrash,
    creatureVisible, creatureBlocked, hireCost, maxHire, hire,
    recipeVisible, recipeCost, canCraft, craft,
    researchCost, researchVisible, buyResearch,
    skunkDuration, skunkCooldown, canActivateSkunks, activateSkunks,
    tick, rollEvent, applyEvent, claimEvent, dismissEvent,
    challengeUnlocked, challengeGoal, startChallenge, abandonChallenge, challengeProgress,
    feastGain, feastSoftcap, orchardRate, nextTangerineAt, canFeast, doFeast, harvestGain, nextGrapeAt, canHarvest, doHarvest,
    tshopCost, gshopCost, buyTshop, buyGshop, monumentCost, buyMonument,
    checkAchievements, runAutomation, offlineProgress, serialize, deserialize, nextGoal, fmt, fmtTime,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = Engine;
  else root.Engine = Engine;
})(this);
