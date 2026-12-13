// Plain Node tests for data.js + engine.js. Run: node tools/test.js
'use strict';
const DATA = require('../data.js');
const E = require('../engine.js');
const { CONFIG } = DATA;

let pass = 0, fail = 0;
function ok(cond, name) {
  if (cond) pass++;
  else { fail++; console.log('FAIL: ' + name); }
}
function near(a, b, name, eps = 1e-6) { ok(Math.abs(a - b) <= eps * Math.max(1, Math.abs(b)), `${name} (got ${a}, want ${b})`); }
function test(name, fn) {
  try { fn(); } catch (e) { fail++; console.log('FAIL (threw): ' + name + ' — ' + (e && e.stack || e)); }
}
const seq = (...vals) => { let i = 0; return () => vals[Math.min(i++, vals.length - 1)]; };
const fresh = () => E.newState();

// ---------------------------------------------------------------- data
test('data tables', () => {
  ok(DATA.CREATURES.length === 3 && DATA.RECIPES.length === 6 && DATA.RESEARCH.length === 12, 'table sizes 1');
  ok(DATA.TSHOP.length === 15 && DATA.GSHOP.length === 11 && DATA.CHALLENGES.length === 6, 'table sizes 2');
  ok(DATA.EVENTS.length === 12 && DATA.ACHIEVEMENTS.length === 33 && DATA.QOL.length === 7, 'table sizes 3');
  const good = DATA.EVENTS.filter((e) => e.kind === 'good').reduce((a, e) => a + e.weight, 0);
  const bad = DATA.EVENTS.filter((e) => e.kind === 'bad').reduce((a, e) => a + e.weight, 0);
  ok(good === 60 && bad === 56, 'event weights 60/56 (≈2.2:1 good:bad once "never two bad in a row" applies)');
  near(DATA.softcap(400, 100), 200, 'softcap');
  near(DATA.softcapLog(50, 100), 50, 'softcapLog linear below c');
  near(DATA.softcapLog(100 * Math.E, 100), 200, 'softcapLog logarithmic above c');
});

// ---------------------------------------------------------------- costs
test('hire costs', () => {
  const s = fresh();
  ok(E.hireCost(s, 'raccoon') === 25, 'first raccoon 25');
  ok(E.hireCost(s, 'opossum') === 60, 'first opossum 60');
  ok(E.hireCost(s, 'raccoon', 2) === Math.ceil(25 + 25 * 1.22), 'geometric sum 2');
  s.creatures.raccoon = 3;
  ok(E.hireCost(s, 'raccoon') === Math.ceil(25 * 1.22 * 1.22), 'growth^(owned-start)');
  s.research.flyers = 2;
  ok(E.hireCost(s, 'raccoon') === Math.ceil(25 * 1.22 * 1.22 * 0.81), 'flyers discount');
  s.trash = 1000;
  const m = E.maxHire(s, 'raccoon');
  ok(E.hireCost(s, 'raccoon', m) <= 1000 && E.hireCost(s, 'raccoon', m + 1) > 1000, 'maxHire exact');
  const s2 = fresh(); s2.trash = 10;
  ok(E.hire(s2, 'raccoon') === 0 && s2.creatures.raccoon === 1, 'unaffordable hire fails');
  s2.trash = 100;
  ok(E.hire(s2, 'opossum') === 0, 'invisible opossum not hireable');
  s2.runTotal = 20;
  ok(E.hire(s2, 'opossum') === 1 && s2.trash === 40, 'hire opossum');
  ok(E.hire(s2, 'skunk') === 0, 'skunk invisible at runTotal 20');
});

test('research costs & visibility', () => {
  const s = fresh();
  ok(E.researchCost(s, 'gloves') === 150, 'gloves cost');
  ok(!E.researchVisible(s, 'gloves'), 'gloves hidden at 0');
  s.runTotal = 37.5; ok(E.researchVisible(s, 'gloves'), 'gloves visible at 25%');
  ok(!E.researchVisible(s, 'flashlight'), 'flashlight needs opossum');
  s.trash = 150; ok(E.buyResearch(s, 'gloves') && s.research.gloves === 1 && s.trash === 0, 'buy gloves');
  ok(E.researchCost(s, 'gloves') === 1800, 'gloves level 2 cost');
  near(E.clickValue(s), 1.5 * E.allMult(s), 'gloves click x1.5');
  s.research.gloves = 5; s.trash = 1e12; s.runTotal = 1e12;
  ok(!E.buyResearch(s, 'gloves'), 'capped research');
});

// ---------------------------------------------------------------- recipes
test('recipes spend creatures and weaken click', () => {
  const s = fresh();
  s.creatures.raccoon = 5; s.clothes = 10;
  ok(E.recipeVisible(s, 'coat'), 'coat visible at clothes 5');
  const clickBefore = E.clickValue(s);
  ok(E.craft(s, 'coat') === 1, 'craft coat');
  ok(s.creatures.raccoon === 2 && s.clothes === 0 && s.crafted.coat === 1, 'coat consumed 3 raccoons and 10 clothes');
  ok(E.clickValue(s) < clickBefore, 'click weakened after spending raccoons');
  near(E.clickValue(s) / clickBefore, 2 / 5, 'click scales with raccoons');
  ok(s.stats.crafts.coat === 1 && s.stats.craftsTotal === 1, 'craft stats');
  ok(E.recipeCost(s, 'coat').res.clothes === 15, 'coat cost grows x1.5');
  ok(E.passiveRate(s) > 0, 'coat produces passive');
  ok(E.rates(s).clothes > 0, 'coat produces clothes');
  ok(!E.canCraft(s, 'coat'), 'cannot craft without raccoons');
  s.tshop.secondhand = 1;
  ok(E.recipeCost(s, 'coat').res.clothes === 8, 'secondhand halves coat clothes');
  // cart: click bonus
  const c = fresh(); c.creatures.raccoon = 4; c.clothes = 30; c.paper = 30;
  ok(E.craft(c, 'cart') === 1 && c.creatures.raccoon === 2, 'cart spends 2 raccoons');
  near(E.clickValue(c), 2 * 1.5 * E.allMult(c), 'cart click x1.5');
  // cap
  const k = fresh(); k.crafted.truck = 5; k.stats.feasts = 3; k.creatures = { raccoon: 99, opossum: 99, skunk: 99 };
  k.clothes = k.paper = k.glass = 1e12; ok(!E.canCraft(k, 'truck'), 'truck capped');
});

// ---------------------------------------------------------------- skunks
test('skunk buff, cooldown, not consumed', () => {
  const s = fresh();
  ok(!E.canActivateSkunks(s), 'no skunks no patrol');
  s.creatures.skunk = 4; s.creatures.opossum = 10;
  const passOff = E.passiveRate(s);
  ok(E.activateSkunks(s), 'activate');
  ok(s.creatures.skunk === 4, 'skunks not consumed by patrol');
  ok(s.skunk.count === 4 && s.skunk.remaining === 30 && s.stats.skunkUses === 1, 'patrol state');
  near(E.passiveRate(s) / passOff, 1 + 0.1 * 4, 'trash buff +10% per skunk');
  ok(E.rates(s).glass > 0, 'glass while active');
  const sk = fresh(); sk.skunk = { active: true, remaining: 30, cooldown: 0, count: 40 };
  near(E.skunkMult(sk), 1 + 0.1 * 10 * Math.sqrt(40 / 10), 'skunk bonus diminishing beyond 10 (square root)');
  sk.skunk.count = 10; const m10 = E.skunkMult(sk) - 1; sk.skunk.count = 40;
  ok(E.skunkMult(sk) - 1 < 4 * m10, '4x skunks give less than 4x bonus');
  s.creatures.skunk = 0; // spending during patrol does not shorten it
  ok(s.skunk.count === 4, 'count frozen');
  ok(!E.activateSkunks(s), 'cannot re-activate while active');
  for (let i = 0; i < 30; i++) E.tick(s, 1, () => 0.5);
  ok(!s.skunk.active && s.skunk.cooldown === 90, 'cooldown starts when patrol ends');
  s.creatures.skunk = 4;
  ok(!E.canActivateSkunks(s), 'on cooldown');
  for (let i = 0; i < 90; i++) E.tick(s, 1, () => 0.5);
  ok(E.canActivateSkunks(s), 'ready after cooldown');
  s.research.whistle = 2; s.research.nap = 4;
  ok(E.skunkDuration(s) === 50 && E.skunkCooldown(s) === 50, 'whistle/nap');
  // orange cat removed
  s.effects.push({ id: 'orangeCat', mods: { click: 0.25 }, remaining: 100, duration: 120 });
  E.activateSkunks(s);
  ok(!s.effects.some((e) => e.id === 'orangeCat'), 'skunks remove orange cat');
});

// ---------------------------------------------------------------- prestige formulas
test('feast gain formula', () => {
  const s = fresh();
  s.runTotal = 999999; ok(E.feastGain(s) === 0 && !E.canFeast(s), '999,999 → 0');
  s.runTotal = 1e6; ok(E.feastGain(s) === 1, '1M → 1');
  s.runTotal = 4e6; ok(E.feastGain(s) === 2, '4M → 2');
  s.runTotal = 2.5e7; ok(E.feastGain(s) === 5, '25M → 5');
  s.runTotal = 1e8; ok(E.feastGain(s) === 10, '100M → 10');
  s.runTotal = 1e9; ok(E.feastGain(s) === 31, '1e9 → 31');
  // softcap above CONFIG.TANGERINE.softcap (40): square root
  ok(E.feastSoftcap(s) === 40, 'base feast softcap 40');
  s.runTotal = 1e10; ok(E.feastGain(s) === Math.floor(40 * Math.sqrt(100 / 40)), '1e10 → 63 (softcapped from 100)');
  s.runTotal = 1e14; ok(E.feastGain(s) === Math.floor(40 * Math.sqrt(1e4 / 40)), '1e14 → 632 instead of 10,000');
  s.runTotal = 1e6; near(E.nextTangerineAt(s), 4e6, 'nextTangerineAt');
  s.gshop.bunch = 1; ok(E.feastGain(s) === 2, 'bunch x2');
});

test('feast softcap raised by basket and monument; nextTangerineAt exact', () => {
  const s = fresh();
  s.gshop.basket = 2; ok(E.feastSoftcap(s) === 40 * 16, 'basket x4 per level');
  s.monument = 3; ok(E.feastSoftcap(s) === 40 * 16 * 8, 'monument x2 per stage');
  const c = fresh(); c.runTotal = 1e14; const g0 = E.feastGain(c);
  c.gshop.basket = 1; ok(E.feastGain(c) > g0, 'higher cap → more tangerines');
  for (const setup of [(x) => {}, (x) => { x.gshop.bunch = 2; }, (x) => { x.gshop.basket = 1; x.grapes = 7; }, (x) => { x.monument = 2; }]) {
    for (const rt of [0, 5e5, 3e6, 1e9, 2e10, 1e13, 5e16]) {
      const t = fresh(); setup(t); t.runTotal = rt;
      const g = E.feastGain(t), at = E.nextTangerineAt(t);
      ok(at > rt, `nextTangerineAt above current (${rt})`);
      t.runTotal = at * (1 + 1e-9); ok(E.feastGain(t) === g + 1, `gain +1 at nextTangerineAt (${rt})`);
      t.runTotal = at * (1 - 1e-6); ok(E.feastGain(t) === g, `gain unchanged just below (${rt})`);
    }
  }
});

test('orchard: passive tangerines', () => {
  const s = fresh(); s.runTotal = 1e8;   // feastGain 10
  ok(E.orchardRate(s) === 0, 'no orchard → 0');
  s.gshop.orchard = 1; near(E.orchardRate(s), 0.1, '1% of feastGain per second');
  s.gshop.orchard = 3; near(E.orchardRate(s), 0.4, '4% at level 3');
  s.gshop.orchard = 1;
  for (let i = 0; i < 25; i++) E.tick(s, 1, () => 0.5);
  ok(s.tangerines === 2 && Number.isInteger(s.tangerines), 'whole tangerines only (2 after 25 s at 0.1/s)');
  near(s.orchardAcc, 0.5, 'fraction kept in orchardAcc', 1e-6);
  ok(s.tangerinesCycle === 2 && s.stats.tangerinesEarned === 2 && s.stats.feasts === 0, 'counts toward cycle and stats, not feasts');
  ok(s.runTotal >= 1e8, 'no reset');
  const c = fresh(); c.stats.feasts = 1; c.gshop.orchard = 3; c.runTotal = 1e8;
  E.startChallenge(c, 'strike'); c.runTotal = 1e5;
  ok(E.orchardRate(c) === 0, 'not during challenges');
  for (let i = 0; i < 20; i++) E.tick(c, 1, () => 0.5);
  ok(c.orchardAcc === 0, 'nothing accumulates in a challenge');
  const h = fresh(); h.tangerinesCycle = 1e3; h.orchardAcc = 0.7; E.doHarvest(h); ok(h.orchardAcc === 0, 'harvest clears orchardAcc');
});

test('harvest gain formula', () => {
  const s = fresh();
  ok(CONFIG.GRAPE.base === 15, 'grape base 15');
  s.tangerinesCycle = 14; ok(E.harvestGain(s) === 0, '14 → 0');
  s.tangerinesCycle = 15; ok(E.harvestGain(s) === 1, '15 → 1');
  s.tangerinesCycle = 120; ok(E.harvestGain(s) === 2, '120 → 2');
  s.tangerinesCycle = 405; ok(E.harvestGain(s) === 3, '405 → 3');
  s.tangerinesCycle = 15000; ok(E.harvestGain(s) === 10, '15,000 → 10');
  s.tangerinesCycle = 14; s.runTotal = 1e6; ok(E.harvestGain(s) === 1, 'pending feast gain counts');
  s.tangerinesCycle = 15; s.runTotal = 0; ok(E.nextGrapeAt(s) === 120, 'nextGrapeAt');
});

test('feast reset & keeps', () => {
  const s = fresh();
  s.runTotal = 4e6; s.trash = 5000; s.clothes = 5; s.paper = 6; s.glass = 7;
  s.creatures = { raccoon: 20, opossum: 30, skunk: 5 }; s.crafted.coat = 4; s.research.gloves = 3;
  s.tshop.paws = 2; s.grapes = 3; s.ach.firstRummage = true; s.stats.clicks = 50;
  s.effects.push({ id: 'fullMoon', mods: { all: 2 }, remaining: 100, duration: 300 });
  s.events.nextIn = 123; s.skunk = { active: true, remaining: 5, cooldown: 0, count: 5 };
  ok(E.doFeast(s) === 2, 'feast returns gain');
  ok(s.tangerines === 2 && s.tangerinesCycle === 2 && s.stats.feasts === 1 && s.stats.tangerinesEarned === 2, 'tangerines awarded');
  ok(s.trash === 0 && s.clothes === 0 && s.paper === 0 && s.glass === 0 && s.runTotal === 0 && s.runTime === 0, 'run resources reset');
  ok(s.creatures.raccoon === 1 && s.creatures.opossum === 0 && s.creatures.skunk === 0, 'creatures reset');
  ok(s.crafted.coat === 0 && s.research.gloves === 0, 'crafted & research reset');
  ok(s.tshop.paws === 2 && s.grapes === 3 && s.ach.firstRummage && s.stats.clicks === 50, 'shops/ach/stats kept');
  ok(s.effects.length === 1 && s.events.nextIn === 123, 'effects & event timer kept');
  ok(!s.skunk.active && s.skunk.cooldown === 0, 'skunk reset');
  ok(E.doFeast(s) === 0 && s.stats.feasts === 1, 'cannot feast with gain 0');
  // keep-upgrades
  const k = fresh();
  k.runTotal = 1e6; k.creatures = { raccoon: 21, opossum: 30, skunk: 10 }; k.crafted.coat = 10; k.research.map = 2;
  k.tshop.memory = 1; k.tshop.family = 2; k.tshop.pantry = 2; k.gshop.den = 2;
  E.doFeast(k);
  ok(k.research.map === 2, 'memory keeps research on feast');
  ok(k.creatures.raccoon === 1 + 4 + 4 && k.creatures.opossum === 0 + 4 + 6 && k.creatures.skunk === 2, 'family + den 20%');
  ok(k.crafted.coat === 2, 'den keeps crafted');
  ok(k.trash === 2e4 && k.runTotal === 0, 'pantry start trash not in runTotal');
});

test('harvest reset & keeps', () => {
  const s = fresh();
  s.tangerinesCycle = 120; s.tangerines = 300; s.runTotal = 1e5; s.research.map = 3;
  s.tshop.paws = 3; s.tshop.alarm = 1; s.tshop.memory = 1; s.tshop.family = 1;
  s.creatures.raccoon = 50; s.gshop.den = 2; s.crafted.coat = 5;
  s.challenge.done.strike = true;
  const g = E.doHarvest(s);
  ok(g === 2 && s.grapes === 2 && s.stats.harvests === 1 && s.stats.grapesEarned === 2, 'grapes awarded');
  ok(s.tangerines === 0 && s.tangerinesCycle === 0, 'tangerines reset');
  ok(s.tshop.paws === 0 && s.tshop.alarm === 0 && s.tshop.memory === 0, 'tshop reset');
  ok(s.research.map === 0, 'memory does not protect across harvest');
  ok(s.creatures.raccoon === 1 && s.crafted.coat === 0, 'den not applied on harvest; family reset before');
  ok(s.challenge.done.strike, 'challenges kept');
  ok(s.stats.feasts === 0 && s.stats.tangerinesEarned === 0, 'pending feast not awarded');
  const k = fresh();
  k.tangerinesCycle = 15; k.research.map = 3; k.tshop.alarm = 1; k.tshop.paws = 2; k.tshop.workshop = 1;
  k.gshop.heritage = 1; k.gshop.roots = 1; k.gshop.cellar = 2;
  E.doHarvest(k);
  ok(k.tshop.alarm === 1 && k.tshop.workshop === 1 && k.tshop.paws === 0, 'heritage keeps automation only');
  ok(k.research.map === 3, 'roots keeps research');
  ok(k.tangerines === 50 && k.tangerinesCycle === 0, 'cellar start tangerines');
  ok(E.doHarvest(k) === 0, 'no harvest at 0 gain');
});

test('unspent-currency boosts', () => {
  const s = fresh();
  const base = E.allMult(s);
  s.tangerines = 20; near(E.allMult(s) / base, 2, '20 tangerines x2');
  s.tangerines = 100; near(E.allMult(s) / base, 6, '100 tangerines x6');
  s.tangerines = 400; near(E.tangerineBoost(s), 1 + 0.05 * 100 * (1 + Math.log(4)), 'tangerine softcap (log above 100)');
  s.tangerines = 1e6; ok(E.tangerineBoost(s) < 1 + 0.05 * 100 * 11, 'tangerine boost stays logarithmic');
  s.tangerines = 0; s.grapes = 4;
  near(E.allMult(s) / base, 2, '4 grapes x2 trash');
  near(E.grapeTangerineBoost(s), 1.4, '4 grapes x1.4 tangerine gain');
  s.runTotal = 1e6 * Math.pow(1 / 1.4, 2) * 1.0001; ok(E.feastGain(s) === 1, 'grape boost raises feast gain');
  s.grapes = 20 * Math.E; near(E.grapeTrashBoost(s), 1 + 0.25 * 40, 'grape softcap (log above 20)');
  near(E.grapeTangerineBoost(s), 1 + 0.1 * 40, 'grape tangerine softcap (log above 20)');
  s.grapes = 0; s.ach = { firstRummage: true, clicks100: true };
  near(E.allMult(s) / base, 1.04, 'achievements +2% each');
  // no unspent-currency boost while a challenge is active
  const c = fresh(); c.tangerines = 100; c.grapes = 20;
  ok(E.tangerineBoost(c) > 1 && E.grapeTrashBoost(c) > 1 && E.grapeTangerineBoost(c) > 1, 'boosts on outside challenges');
  c.challenge.active = 'strike';
  ok(E.tangerineBoost(c) === 1 && E.grapeTrashBoost(c) === 1 && E.grapeTangerineBoost(c) === 1, 'boosts off during a challenge');
  near(E.allMult(c), E.allMult(fresh()), 'allMult without unspent boosts in a challenge');
});

test('flashlight boosts opossum paper', () => {
  const s = fresh(); s.creatures.opossum = 10;
  const p0 = E.rates(s).paper, t0 = E.passiveRate(s);
  s.research.flashlight = 2;
  near(E.rates(s).paper / p0, 2.25, 'paper ×1.5 per level');
  near(E.passiveRate(s) / t0, 2.25, 'trash ×1.5 per level');
});

// ---------------------------------------------------------------- events
function ticksUntil(s, rng, cond, max = 5000) {
  const all = [];
  for (let i = 0; i < max; i++) { const n = E.tick(s, 1, rng); all.push(...n); if (cond(n)) return all; }
  return all;
}

test('first event at configured time and always good', () => {
  for (let seed = 0; seed < 20; seed++) {
    const s = fresh();
    const r = seed / 20;
    s.events.lastKind = 'bad';
    // even with an rng that would pick a bad event, the first is good
    const notices = ticksUntil(s, () => 0.99 - r * 0.01, (n) => n.some((x) => x.type === 'event'));
    const ev = notices.find((x) => x.type === 'event');
    ok(ev && s.time >= CONFIG.EVENTS.firstAt - 1e-6, 'first event not before firstAt');
    ok(ev && ev.data.kind === 'good', 'first event good');
  }
  const s = fresh(); s.time = 100;
  ok(E.rollEvent(s, () => 0) === null, 'rollEvent null before firstAt');
  // with dt = 0.1 the event still fires right after firstAt
  const t = fresh();
  for (let i = 0; i < (CONFIG.EVENTS.firstAt + 10) * 10; i++) E.tick(t, 0.1, () => 0.5);
  ok(t.stats.eventsSeen === 1, 'event fires with dt 0.1 near firstAt');
  ok(CONFIG.EVENTS.firstAt >= 120 && CONFIG.EVENTS.firstAt <= 180, 'first event between 2 and 3 min');
});

test('event frequency and timer independence', () => {
  const E2 = CONFIG.EVENTS;
  ok(E2.minInterval >= 240 && E2.maxInterval <= 480, 'interval 4–8 min');
  // events per hour with instant claims: ≈ 3600 / mean interval
  const s = fresh(); let n = 0;
  let x = 7; const rng = () => { x = (x * 1103515245 + 12345) % 2147483648; return x / 2147483648; };
  for (let i = 0; i < 36000; i++) { for (const m of E.tick(s, 1, rng)) if (m.type === 'event') n++; if (s.events.pending) E.claimEvent(s); }
  ok(n / 10 >= 8 && n / 10 <= 12, `8–12 events per hour (${n / 10})`);
  // nextIn after a roll is drawn from [min, max] × 0.8^nose
  const r = fresh(); r.time = 1000; r.events.nextIn = 0.5;
  E.tick(r, 1, () => 0.999); ok(r.events.nextIn <= E2.maxInterval && r.events.nextIn >= E2.minInterval, 'interval range');
  const k = fresh(); k.time = 1000; k.events.nextIn = 0.5; k.tshop.nose = 1;
  E.tick(k, 1, () => 0); near(k.events.nextIn, E2.minInterval * 0.8, 'nose shortens interval');
  // Feast, Harvest, challenge start and challenge completion never touch the countdown
  const f = fresh(); f.runTotal = 4e6; f.events.nextIn = 77; E.doFeast(f); ok(f.events.nextIn === 77, 'feast keeps timer');
  f.tangerinesCycle = 1e4; E.doHarvest(f); ok(f.events.nextIn === 77, 'harvest keeps timer');
  f.stats.feasts = 1; E.startChallenge(f, 'strike'); ok(f.events.nextIn === 77, 'challenge start keeps timer');
  E.gainTrash(f, 1e9); E.tick(f, 1, () => 0.5); ok(f.challenge.done.strike && f.events.nextIn === 76, 'challenge completion keeps timer');
});

test('never two bad in a row', () => {
  const s = fresh(); s.time = 1000; s.stats.feasts = 5; s.creatures.opossum = 10;
  s.events.lastKind = 'bad';
  for (let i = 0; i < 200; i++) ok(DATA.EVENTS.find((e) => e.id === E.rollEvent(s, () => i / 200)).kind === 'good', 'after bad only good');
  s.events.lastKind = 'good';
  ok(E.rollEvent(s, () => 0.999) === 'storm', 'bad possible after good');
  // simulate many events
  const t = fresh(); t.stats.feasts = 5; t.creatures.opossum = 10;
  let x = 12345; const rng = () => { x = (x * 1103515245 + 12345) % 2147483648; return x / 2147483648; };
  let last = null, twoBad = false, nGood = 0, nBad = 0;
  for (let i = 0; i < 200000; i++) {
    const ns = E.tick(t, 1, rng);
    for (const n of ns) if (n.type === 'event') {
      if (n.data.kind === 'bad') { nBad++; if (last === 'bad') twoBad = true; } else nGood++;
      last = n.data.kind;
    }
    if (t.events.pending) E.claimEvent(t);
  }
  ok(!twoBad, 'no two consecutive bad events in long run');
  ok(nGood > nBad, `good outnumber bad (${nGood}:${nBad})`);
  ok(nGood / nBad >= 1.8 && nGood / nBad <= 2.6, `good:bad about 2:1–2.5:1 (${nGood}:${nBad})`);
});

test('guards for loss events', () => {
  const s = fresh(); s.time = 1000; s.events.lastKind = 'good';
  // no feasts → storm & animalControl ineligible
  for (let i = 0; i < 100; i++) { const id = E.rollEvent(s, () => i / 100); ok(id !== 'storm' && id !== 'animalControl', 'loss events need a feast'); }
  s.stats.feasts = 1; s.creatures.opossum = 3;
  for (let i = 0; i < 100; i++) ok(E.rollEvent(s, () => i / 100) !== 'animalControl', 'animalControl needs 4 opossums');
});

test('loss caps', () => {
  const s = fresh(); s.stats.feasts = 1;
  s.creatures.opossum = 4; let r = E.applyEvent(s, 'animalControl');
  ok(s.creatures.opossum === 3 && r.losses.opossum === 1, '4 opossums → lose 1');
  s.creatures.opossum = 3; E.applyEvent(s, 'animalControl');
  ok(s.creatures.opossum === 3, 'below 4 untouched');
  s.creatures.opossum = 100; E.applyEvent(s, 'animalControl');
  ok(s.creatures.opossum === 85, '15% of 100');
  for (const n of [4, 5, 7, 10, 13, 50, 1000]) {
    s.creatures.opossum = n; r = E.applyEvent(s, 'animalControl');
    ok(r.losses.opossum <= Math.floor(n * 0.25) && s.creatures.opossum >= 1, `cap 25% and never last (${n})`);
  }
  // storm scales with income, capped at 25% of trash
  const t = fresh(); t.creatures.opossum = 10; t.trash = 1e9;
  const pr = E.passiveRate(t);
  r = E.applyEvent(t, 'storm');
  near(r.losses.trash, 60 * pr, 'storm = 60 s of passive');
  const runTotal = t.runTotal;
  t.trash = 100; r = E.applyEvent(t, 'storm');
  near(t.trash, 75, 'storm capped at 25%');
  ok(t.runTotal === runTotal, 'losses do not touch runTotal');
  const u = fresh(); u.creatures.opossum = 1000; u.trash = 1e12;
  const big = E.applyEvent(u, 'storm').losses.trash;
  ok(big > 60 * E.passiveRate(fresh()) * 100, 'loss scales with income');
});

test('good event expiry and claim', () => {
  const s = fresh();
  ticksUntil(s, () => 0, (n) => n.some((x) => x.type === 'event'));
  ok(s.events.pending && s.events.pending.remaining === 60, 'pending with 60 s window');
  ok(s.events.log[0].claimed === null, 'log pending');
  const nextIn = s.events.nextIn;
  const notes = ticksUntil(s, () => 0, (n) => n.some((x) => x.type === 'eventMissed'), 100);
  ok(notes.some((x) => x.type === 'eventMissed') && !s.events.pending, 'good event lost after 60 s');
  ok(s.events.log[0].claimed === false, 'log missed');
  ok(s.events.nextIn === nextIn, 'countdown paused while pending');
  ok(s.stats.goodEvents === 0, 'missed not counted as good');
  // claim
  const c = fresh(); c.creatures.raccoon = 30;
  ticksUntil(c, () => 0, (n) => n.some((x) => x.type === 'event'));
  ok(c.events.pending.id === 'abandonedHouse', 'rng 0 → abandonedHouse');
  const before = c.trash;
  const res = E.claimEvent(c);
  ok(res && res.gains.trash > 0 && c.trash > before && c.stats.goodEvents === 1 && !c.events.pending, 'claim applies');
  ok(c.events.log[0].claimed === true, 'log claimed');
  ok(E.claimEvent(c) === null, 'nothing to claim');
  // nose: longer window
  const n = fresh(); n.tshop.nose = 1;
  ticksUntil(n, () => 0, (x) => x.some((y) => y.type === 'event'));
  ok(n.events.pending.remaining === 90, 'nose +30 s');
  // catcher auto-claim
  const a = fresh(); a.gshop.catcher = 1;
  const an = ticksUntil(a, () => 0, (x) => x.some((y) => y.type === 'event'));
  ok(an.some((x) => x.type === 'eventClaimed') && !a.events.pending && a.stats.goodEvents === 1, 'catcher auto-claims');
});

test('bad events apply automatically', () => {
  const s = fresh(); s.time = 2000; s.events.nextIn = 1; s.events.lastKind = 'good';
  // pick orangeCat: good weight 60 + animalControl and storm ineligible → bad pool order: recyclingDay(14), orangeCat(14)
  // eligible total = 60 + 28 = 88; orangeCat range [74, 88)
  const ns = E.tick(s, 1, seq(80 / 88, 0.5));
  ok(ns.some((x) => x.type === 'event' && x.data.kind === 'bad'), 'bad event notice');
  ok(s.effects.some((e) => e.id === 'orangeCat') && !s.events.pending && s.stats.badEvents === 1, 'bad applied without claim');
  ok(s.events.lastKind === 'bad', 'lastKind bad');
});

test('timed effects and lucky streak', () => {
  const s = fresh(); s.creatures.opossum = 10;
  const p = E.passiveRate(s);
  E.applyEvent(s, 'lessRecycling');
  near(E.passiveRate(s), 3 * p, 'lessRecycling x3');
  E.applyEvent(s, 'lessRecycling');
  ok(s.effects.length === 1, 'same effect refreshes, no stacking');
  for (let i = 0; i < 120; i++) E.tick(s, 1, () => 0.5);
  ok(s.effects.length === 0, 'effect expires');
  s.gshop.luckyStreak = 1;
  E.applyEvent(s, 'fullMoon');
  ok(s.effects[0].remaining === 450, 'lucky x1.5 duration');
  E.applyEvent(s, 'recyclingDay');
  ok(s.effects.find((e) => e.id === 'recyclingDay').remaining === 180, 'lucky not for bad');
  const g = fresh(); g.gshop.luckyStreak = 1; g.creatures.raccoon = 20;
  const r = E.applyEvent(g, 'newFriends');
  ok(r.gains.raccoon === 4 && g.creatures.raccoon === 24, 'lucky x2 gift');
});

// ---------------------------------------------------------------- challenges
test('challenge start / complete / abandon', () => {
  const s = fresh();
  ok(!E.startChallenge(s, 'strike'), 'locked before first feast');
  s.stats.feasts = 1; s.runTotal = 4e6; s.creatures.raccoon = 30;
  ok(E.challengeUnlocked(s, 'strike') && !E.challengeUnlocked(s, 'diet'), 'unlock conds');
  ok(E.startChallenge(s, 'strike'), 'start strike');
  ok(s.tangerines === 2 && s.stats.feasts === 2, 'start does a feast first (awards tangerines)');
  ok(s.runTotal === 0 && s.creatures.raccoon === 1, 'run reset');
  ok(s.challenge.active === 'strike' && s.creatures.opossum === 15, 'active + start bonus');
  ok(E.clickValue(s) === 0, 'strike: no click trash');
  { const k = fresh(); k.creatures.raccoon = 1; let n = 0;
    for (let i = 0; i < 20; i++) if (E.click(k)) n++;
    ok(n === DATA.CONFIG.CLICK.maxPerSecond && k.stats.clicks === n, 'manual clicks capped per second');
    E.tick(k, 1, () => 0.5); ok(E.click(k) !== null, 'cap resets next second'); }
  const c0 = s.clothes; E.click(s); ok(s.clothes > c0, 'strike: clicks still give clothes');
  ok(!E.startChallenge(s, 'strike'), 'only one at a time');
  ok(E.challengeProgress(s).goal === DATA.CHALLENGES[0].goal, 'progress');
  s.tangerines = 0; s.creatures.raccoon = 40; s.research.gloves = 2;
  E.gainTrash(s, 9e6);   // goal reached; feastGain(normal) = 3
  const feastsBefore = s.stats.feasts, earnedBefore = s.stats.tangerinesEarned;
  const ns = E.tick(s, 0.1, () => 0.5);
  const dn = ns.find((x) => x.type === 'challengeDone' && x.id === 'strike');
  ok(dn && dn.data && dn.data.gain === 3, 'completion notice with Feast gain');
  ok(s.challenge.done.strike && s.challenge.active === null, 'done, restriction lifted');
  ok(s.tangerines === 3 && s.stats.feasts === feastsBefore + 1 && s.stats.tangerinesEarned === earnedBefore + 3, 'completion awards a normal Feast');
  ok(s.runTotal === 0 && s.creatures.raccoon === 1 && s.research.gloves === 0, 'completion resets the run (challenge purchases lost)');
  ok(E.clickValue(s) > 0, 'click restored');
  // completion below 1 tangerine: run still resets, no Feast counted
  const lo = fresh(); lo.stats.feasts = 3; E.startChallenge(lo, 'diet'); lo.creatures.raccoon = 9;
  E.gainTrash(lo, DATA.CHALLENGES[1].goal);
  const ln = E.tick(lo, 0.1, () => 0.5).find((x) => x.type === 'challengeDone');
  const minT = DATA.CONFIG.CHALLENGE.minTangerines;
  ok(ln && ln.data.gain === minT && lo.tangerines === minT && lo.tangerinesCycle === minT && lo.stats.feasts === 3 && lo.creatures.raccoon === 1 && lo.challenge.done.diet, 'low-gain completion resets and pays the minimum tangerines');
  // goal scales with the record run and is frozen at start
  const g = fresh(); g.stats.feasts = 8; g.stats.bestRunTotal = 1e12;
  const rcy = DATA.CHALLENGES.find((c) => c.id === 'recycling');
  near(E.challengeGoal(g, 'recycling'), rcy.goalBestFraction * 1e12, 'goal = fraction of record run');
  ok(E.startChallenge(g, 'recycling') && g.challenge.goal > 0, 'goal frozen at start');
  const frozen = g.challenge.goal; g.stats.bestRunTotal = 1e15;
  ok(E.challengeGoal(g, 'recycling') === frozen && E.challengeProgress(g).goal === frozen, 'frozen goal ignores later records');
  E.gainTrash(g, frozen * 0.99); ok(!E.tick(g, 0.1, () => 0.5).some((x) => x.type === 'challengeDone'), 'not done below frozen goal');
  near(E.challengeGoal(fresh(), 'strike'), DATA.CHALLENGES[0].goal, 'base goal is the floor');
  const r2 = fresh(); r2.creatures.raccoon = 10; const cvN = E.clickValue(r2);
  r2.challenge.active = 'recycling'; near(E.clickValue(r2), cvN * rcy.restrict.clickMult, 'recycling halves clicks');
  E.abandonChallenge(g); ok(g.challenge.goal === 0, 'abandon clears goal');
  const sv = fresh(); sv.challenge.active = 'diet'; sv.challenge.goal = 5e6;
  ok(E.deserialize(E.serialize(sv)).challenge.goal === 5e6, 'goal survives save/load');
  const t = fresh(); t.creatures.raccoon = 1;
  t.challenge.done.strike = true;
  near(E.clickValue(t), 2 * E.allMult(t), 'strike reward base click x2');
  ok(!E.startChallenge(t, 'strike'), 'cannot redo done challenge');
  // forced feast with gain 0 does not count as feast
  const z = fresh(); z.stats.feasts = 3; z.runTotal = 100; z.creatures.raccoon = 9;
  ok(E.startChallenge(z, 'diet') && z.stats.feasts === 3 && z.tangerines === 0 && z.creatures.raccoon === 1, 'forced feast with 0 gain resets only');
  near(E.allMult(z) / E.allMult(fresh()), 0.1, 'diet trashMult');
  // a manual Feast that abandons a challenge pays the normal (boosted) gain
  const m = fresh(); m.stats.feasts = 1; m.grapes = 20; E.startChallenge(m, 'strike'); m.runTotal = 4e6;
  const normal = E.feastGain(Object.assign({}, m, { challenge: { active: null, done: m.challenge.done } }));
  ok(normal > E.feastGain(m) && E.doFeast(m) === normal, 'feast during a challenge pays the normal gain');
  E.abandonChallenge(z);
  ok(z.challenge.active === null && !z.challenge.done.diet, 'abandon: no reward');
  // feast during challenge abandons it
  const f = fresh(); f.stats.feasts = 5; E.startChallenge(f, 'raccoonsOnly');
  ok(E.creatureBlocked(f, 'opossum') && f.runTotal === 0, 'raccoonsOnly blocks opossums');
  f.runTotal = 100; f.trash = 1e5; ok(E.hire(f, 'opossum') === 0, 'blocked hire fails');
  f.runTotal = 1e6; E.doFeast(f); ok(f.challenge.active === null && !f.challenge.done.raccoonsOnly, 'feast abandons challenge');
  // recycling: no secondary
  const r = fresh(); r.stats.feasts = 8; E.startChallenge(r, 'recycling');
  ok(E.click(r).clothes === 0 && E.secondaryMult(r) === 0, 'recycling no secondary');
  // amnesia: research counts 0
  const a = fresh(); a.stats.harvests = 2; a.tshop.memory = 1; a.research.gloves = 3; a.runTotal = 1e5;
  E.startChallenge(a, 'amnesia');
  near(E.clickValue(a), E.allMult(a), 'amnesia: kept levels count as 0');
  ok(!E.buyResearch(a, 'map') && !E.researchVisible(a, 'gloves'), 'amnesia: no research');
  // inflation
  const i = fresh(); i.stats.harvests = 1; E.startChallenge(i, 'inflation');
  i.creatures.raccoon = 2; ok(E.hireCost(i, 'raccoon') === Math.ceil(25 * 1.3), 'inflation growth +0.1');
  // rewards
  const w = fresh(); w.challenge.done.raccoonsOnly = true; w.challenge.done.recycling = true;
  ok(E.recipeCost(w, 'coat').creatures.raccoon === 2, 'coat needs 2 raccoons');
  ok(E.recipeCost(w, 'coat').res.clothes === 8, 'recipe cost x0.75');
  w.crafted.coat = 1; near(E.passiveRate(w), 40 * E.allMult(w), 'coat x2');
});

// ---------------------------------------------------------------- automation
test('automation', () => {
  const s = fresh(); s.tshop.autoRaccoon = 1; s.trash = 1000; s.runTotal = 1000;
  E.runAutomation(s);
  ok(s.creatures.raccoon === 11, 'auto hire max 10 per tick');
  const h = fresh(); h.tshop.autoRaccoon = 1; h.trash = 40; E.runAutomation(h);
  ok(h.creatures.raccoon === 1, 'auto hire only when cost <= 50% of trash');
  s.auto.hire.raccoon = false; const n = s.creatures.raccoon; s.trash = 1e6; E.runAutomation(s);
  ok(s.creatures.raccoon === n, 'toggle off');
  const f = fresh(); f.gshop.autoFeast = 1; f.runTotal = 4e6; f.runTime = 30;
  E.runAutomation(f); ok(f.stats.feasts === 0, 'autoFeast waits 60 s');
  f.runTime = 61; const ns = E.runAutomation(f);
  ok(f.stats.feasts === 1 && ns[0].type === 'autoFeast' && ns[0].data.gain === 2, 'autoFeast fires');
  const k = fresh(); k.tshop.alarm = 1; k.creatures.skunk = 1; E.runAutomation(k);
  ok(k.skunk.active, 'alarm releases skunks');
});

// ---------------------------------------------------------------- achievements
test('achievements & qol', () => {
  const s = fresh(); s.stats.clicks = 2500;
  const got = E.checkAchievements(s);
  ok(got.includes('clicks2500') && got.includes('firstRummage'), 'earned');
  ok(E.qol(s, 'autoClick1') && E.autoClicksPerSec(s) === 1, 'auto click qol');
  ok(E.checkAchievements(s).length === 0, 'not re-earned');
});

// ---------------------------------------------------------------- save
test('save round-trip', () => {
  const s = fresh();
  s.trash = 1234.5; s.creatures.opossum = 7; s.crafted.coat = 2; s.research.map = 1; s.tshop.paws = 2;
  s.gshop.must = 1; s.challenge.active = 'diet'; s.challenge.done.strike = true; s.ach.firstRummage = true;
  s.events.pending = { id: 'fullMoon', remaining: 30 }; s.events.log.push({ t: 1, id: 'fullMoon', kind: 'good', claimed: null });
  s.effects.push({ id: 'orangeCat', mods: { click: 0.25 }, remaining: 10, duration: 120 });
  s.auto.hire.skunk = false; s.stats.crafts.coat = 3;
  const str = E.serialize(s);
  ok(s.lastSave > 0, 'lastSave stamped');
  const t = E.deserialize(str);
  ok(JSON.stringify(t) === JSON.stringify(s), 'identical after round-trip');
  ok(E.deserialize('garbage').trash === 0, 'garbage → new state');
  ok(E.deserialize(JSON.stringify({ v: 99, trash: 5 })).trash === 0, 'wrong version → new state');
  const partial = E.deserialize(JSON.stringify({ v: 1, trash: 50, creatures: { raccoon: 4 }, bogus: 1, stats: { clicks: 'x' } }));
  ok(partial.trash === 50 && partial.creatures.raccoon === 4 && partial.creatures.opossum === 0, 'missing fields default');
  ok(!('bogus' in partial) && partial.stats.clicks === 0, 'unknown dropped, bad numbers default');
  ok(E.deserialize(JSON.stringify({ v: 1, trash: null })).trash === 0, 'null → default');
  // old save without the new fields (orchardAcc, gshop.basket/orchard)
  const old = JSON.parse(str); delete old.orchardAcc; delete old.gshop.basket; delete old.gshop.orchard;
  const o = E.deserialize(JSON.stringify(old));
  ok(o.orchardAcc === 0 && o.gshop.basket === 0 && o.gshop.orchard === 0 && o.gshop.must === 1, 'old save migrates new fields to defaults');
  ok(E.feastSoftcap(o) === CONFIG.TANGERINE.softcap && E.orchardRate(o) === 0, 'old save works with new functions');
});

// ---------------------------------------------------------------- offline
test('offline progress', () => {
  const s = fresh(); s.creatures.opossum = 10;
  ok(E.offlineProgress(s, 59) === null, '<60 s → null');
  const pr = E.passiveRate(s);
  s.effects.push({ id: 'fullMoon', mods: { all: 2 }, remaining: 100, duration: 300 });
  s.skunk = { active: true, remaining: 20, cooldown: 0, count: 3 }; s.creatures.skunk = 3;
  s.events.nextIn = 500; s.events.pending = { id: 'fullMoon', remaining: 50 };
  const play = s.stats.playTime;
  const r = E.offlineProgress(s, 1000);
  near(r.trash, pr * 1000 * 0.5, 'passive × secs × 50% without effects/skunks');
  near(s.trash, r.trash, 'trash added');
  near(r.paper, 10 * 0.02 * 1000 * 0.5, 'paper offline');
  ok(s.effects.length === 0, 'effects expired');
  ok(!s.skunk.active && s.skunk.cooldown === 0, 'skunk ended, cooldown fully elapsed');
  const sk = fresh(); sk.creatures.skunk = 1; sk.skunk = { active: true, remaining: 20, cooldown: 0, count: 1 };
  E.offlineProgress(sk, 100); ok(!sk.skunk.active && sk.skunk.cooldown === 10, 'cooldown reduced by leftover');
  ok(s.events.pending === null && s.events.nextIn === 30, 'pending expired, countdown floor 30');
  ok(s.time === 1000 && s.runTime === 1000 && s.stats.playTime === play, 'time advanced, playTime not');
  const t = fresh(); t.creatures.opossum = 1;
  ok(E.offlineProgress(t, 1e6).seconds === 8 * 3600, 'cap 8 h');
  const u = fresh(); u.tshop.longNap = 1; u.ach.hourPlayed = true;
  ok(E.offlineEfficiency(u) === 1, 'efficiency 100%');
});

// ---------------------------------------------------------------- goal & formatting
test('nextGoal & fmt', () => {
  const s = fresh();
  let g = E.nextGoal(s); ok(g.key === 'goal.reach' && g.target === 1e3 && g.eta === null, 'first goal 1K');
  s.runTotal = 2e5; s.creatures.opossum = 10;
  g = E.nextGoal(s); ok(g.key === 'goal.firstTangerine' && g.target === 1e6 && g.eta > 0, 'first tangerine goal');
  s.stats.feasts = 1; s.tangerinesCycle = 50;
  g = E.nextGoal(s); ok(g.key === 'goal.firstGrape' && g.target === CONFIG.GRAPE.base && g.eta === null, 'grape goal');
  s.stats.harvests = 1; s.grapes = 1;
  g = E.nextGoal(s); ok(g.key === 'goal.monument' && g.target === 3 && g.params.stage === 1, 'monument goal');
  ok(E.fmt(5.5) === '5.5' && E.fmt(999) === '999' && E.fmt(1500) === '1.50K' && E.fmt(250.3e6) === '250.3M', 'fmt suffix');
  ok(E.fmt(1.234e45) === '1.23e45' && E.fmt(1500, 'sci') === '1.50e3', 'fmt sci');
  ok(E.fmt(999999) === '1.00M', 'fmt rounding boundary');
  ok(E.fmt(Infinity) === '∞' && E.fmt(-1500) === '-1.50K', 'fmt edge');
  ok(E.fmtTime(65) === '1:05' && E.fmtTime(3725) === '1:02:05', 'fmtTime');
});

test('monument', () => {
  const s = fresh(); s.grapes = 2e5;
  for (let i = 0; i < 10; i++) ok(E.buyMonument(s), 'stage ' + (i + 1));
  ok(s.won && s.monument === 10 && E.monumentCost(s) === null && !E.buyMonument(s), 'won');
});

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
