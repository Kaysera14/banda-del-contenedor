// Balance simulator with a seeded greedy bot. Contract: docs/ARCHITECTURE.md §9.
// node tools/sim.js [--seed 1] [--seeds 1] [--cps 2.5] [--minutes 150] [--claim 0.9] [--quiet] [--csv] [--strict] [--trace <minute>]
'use strict';
const DATA = require('../data.js');
const E = require('../engine.js');
const { CREATURES, RECIPES, RESEARCH, CHALLENGES, TSHOP, GSHOP } = DATA;

// ---------------------------------------------------------------- args
const args = { seed: 1, seeds: 1, cps: 2.5, minutes: 150, claim: 0.9, quiet: false, csv: false, strict: false, trace: -1 };
for (let i = 2; i < process.argv.length; i++) {
  const a = process.argv[i].replace(/^--/, '');
  if (a in args && typeof args[a] === 'boolean') args[a] = true;
  else if (a in args) args[a] = Number(process.argv[++i]);
}

function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const clone = (s) => JSON.parse(JSON.stringify(s));
const mmss = (sec) => E.fmtTime(sec);

const TSHOP_PRIORITY = ['paws', 'secondhand', 'family', 'pantry', 'eye', 'ferment', 'alarm', 'autoOpossum', 'longNap',
  'autoRaccoon', 'nose', 'autoSkunk', 'autoResearch', 'memory', 'workshop'];
const GSHOP_PRIORITY = ['must', 'bunch', 'basket', 'monument', 'orchard', 'heritage', 'cellar', 'catcher', 'autoFeast', 'luckyStreak', 'den', 'roots'];
const CRAFT_ORDER = ['perfume', 'squad', 'truck', 'gang', 'cart', 'coat'];

// ---------------------------------------------------------------- one run
function runSeed(seed) {
  const rng = mulberry32(seed);
  const s = E.newState();
  const cps = args.cps;
  const out = { seed, milestones: {}, feasts: [], harvests: [], challenges: [], events: [], snapshots: [], monument: [], achievements: [],
    checks: { firstEventAt: null, twoBad: false, maxLossFrac: 0, creatureZeroed: false, good: 0, bad: 0 } };
  const mark = (key, t) => { if (!(key in out.milestones)) out.milestones[key] = t; };
  let acc = 0, firstRun = true, challengeStartedAt = 0, lastKind = null, resets = 0, cycleStart = 0;
  out.samples = [];   // every 10 s: { t, income, resets, runTime } — for the 3-minute jump check

  const afterFeast = (t, gain, runLen, runTotal, how) => {
    resets++;
    out.feasts.push({ n: s.stats.feasts, t, gain, runLen, runTotal, how });
    if (s.stats.feasts >= 1) mark('feast1', t);
    firstRun = false;
    // 7. tangerine shop: keep half as boost
    let bought = true;
    while (bought) {
      bought = false;
      for (const id of TSHOP_PRIORITY) {
        const c = E.tshopCost(s, id);
        if (c !== null && c <= 0.5 * s.tangerines) { E.buyTshop(s, id); bought = true; break; }
      }
    }
  };

  const steps = Math.round(args.minutes * 60);
  for (let t = 1; t <= steps; t++) {
    // clicks
    acc += cps;
    while (acc >= 1) { E.click(s); acc--; }
    const pendingBefore = s.events.pending;
    const runTimeBefore = s.runTime, runTotalBefore = s.runTotal;
    const pre = { trash: s.trash, creatures: Object.assign({}, s.creatures) };
    const notices = E.tick(s, 1, rng);
    for (const n of notices) {
      if (n.type === 'event') {
        if (out.checks.firstEventAt === null) out.checks.firstEventAt = s.time;
        if (n.data.kind === 'bad') {
          out.checks.bad++;
          if (lastKind === 'bad') out.checks.twoBad = true;
          const res = n.data.result || { losses: {} };
          for (const k in res.losses) {
            const before = res.before && res.before[k] !== undefined ? res.before[k] : (k === 'trash' ? pre.trash : pre.creatures[k]);
            if (before > 0) out.checks.maxLossFrac = Math.max(out.checks.maxLossFrac, res.losses[k] / before);
            if (k !== 'trash' && pre.creatures[k] > 0 && s.creatures[k] === 0) out.checks.creatureZeroed = true;
          }
          out.events.push({ t, id: n.id, kind: 'bad', status: 'applied', res });
        } else {
          out.checks.good++;
          out.events.push({ t, id: n.id, kind: 'good', status: 'pending', res: null });
        }
        lastKind = n.data.kind;
      } else if (n.type === 'eventMissed') {
        const e = out.events.slice().reverse().find((x) => x.id === n.id && x.status === 'pending'); if (e) e.status = 'missed';
      } else if (n.type === 'challengeDone') {
        // completing a challenge performs an automatic Feast (run reset)
        out.challenges.push({ t, id: n.id, what: 'complete', runLen: runTimeBefore, gain: n.data ? n.data.gain : 0 });
        if (n.data && n.data.gain > 0) afterFeast(t, n.data.gain, runTimeBefore, runTotalBefore, 'challengeDone');
        else resets++;
      } else if (n.type === 'autoFeast') {
        afterFeast(t, n.data.gain, runTimeBefore, runTotalBefore, 'auto');
      } else if (n.type === 'achievement') {
        out.achievements.push({ t, id: n.id });
      }
    }
    // 1. skunks
    if (E.canActivateSkunks(s)) E.activateSkunks(s);
    // 2. events
    if (s.events.pending && s.events.pending !== pendingBefore) {
      const id = s.events.pending.id;
      const e = out.events.slice().reverse().find((x) => x.id === id && x.status === 'pending');
      if (rng() < args.claim) { const r = E.claimEvent(s); if (e) { e.status = 'claimed'; e.res = r; } }
    }
    // 3. buy loop
    for (let k = 0; k < 20; k++) {
      const income = E.incomeEstimate(s, cps);
      let best = null;
      const consider = (kind, id, cost, apply) => {
        if (!(cost > 0) || !isFinite(cost)) return;
        const c = clone(s); apply(c);
        const d = E.incomeEstimate(c, cps) - income;
        if (!(d > 0)) return;
        const score = cost / d + (income > 0 ? cost / income : 0);
        if (!best || score < best.score) best = { kind, id, cost, score };
      };
      for (const cr of CREATURES) {
        if (!E.creatureVisible(s, cr.id) || E.creatureBlocked(s, cr.id)) continue;
        consider('hire', cr.id, E.hireCost(s, cr.id), (c) => { c.creatures[cr.id]++; });
      }
      for (const r of RESEARCH) {
        if (!E.researchVisible(s, r.id)) continue;
        consider('research', r.id, E.researchCost(s, r.id), (c) => { c.research[r.id]++; });
      }
      if (!best || best.cost > s.trash) break;
      if (best.kind === 'hire') { if (!E.hire(s, best.id)) break; mark('hire.' + best.id, t); }
      else if (!E.buyResearch(s, best.id)) break;
    }
    // 4. craft
    for (const id of CRAFT_ORDER) {
      for (let k = 0; k < 5; k++) {
        if (!E.canCraft(s, id)) break;
        let take = id === 'perfume' || id === 'squad';
        if (!take) {
          const c = clone(s); E.craft(c, id);
          const d = E.incomeEstimate(c, cps) - E.incomeEstimate(s, cps);
          const need = E.recipeCost(s, id).creatures;
          let rebuy = 0;
          for (const cid in need) rebuy += E.hireCost(c, cid, need[cid]);
          take = d * 120 > rebuy;
        }
        if (!take) break;
        E.craft(s, id); mark('craft.' + id, t);
      }
    }
    if (firstRun) for (const x of [1e3, 1e4, 1e5, 1e6]) if (s.runTotal >= x) mark('run' + x.toExponential(0), t);
    // 5. abandon long challenges
    if (s.challenge.active && s.runTime > 1800) {
      out.challenges.push({ t, id: s.challenge.active, what: 'abandon', runLen: s.runTime });
      E.abandonChallenge(s);
    }
    // 6. feast (5. challenge start instead)
    if (!s.challenge.active) {
      const gain = E.feastGain(s);
      const want = s.stats.feasts === 0 ? gain >= 1 : (s.runTime >= 180 && gain >= Math.max(1, 0.5 * s.tangerinesCycle));
      if (want) {
        const ch = CHALLENGES.find((c) => E.challengeUnlocked(s, c.id) && !s.challenge.done[c.id]);
        const rl = s.runTime, rt = s.runTotal, f0 = s.stats.feasts;
        if (ch) {
          E.startChallenge(s, ch.id);
          resets++;
          out.challenges.push({ t, id: ch.id, what: 'start' });
          challengeStartedAt = t;
          if (s.stats.feasts > f0) afterFeast(t, gain, rl, rt, 'challenge');
        } else {
          const g = E.doFeast(s);
          if (g > 0) afterFeast(t, g, rl, rt, 'manual');
        }
      }
    }
    // 8. harvest
    // (not during a challenge: a Harvest would abandon it)
    // Harvest when the gain is at least half of all grapes earned so far, or — late game, when that bar is out of
    // reach — after a 20-minute cycle with a gain of at least 10% of grapes earned.
    const hg = s.challenge.active ? 0 : E.harvestGain(s);
    const cycleLen = t - cycleStart;
    if (hg >= Math.max(1, 0.5 * s.stats.grapesEarned) || (cycleLen >= 1200 && hg >= Math.max(1, 0.1 * s.stats.grapesEarned))) {
      cycleStart = t;
      const g = E.doHarvest(s);
      if (g > 0) {
        resets++;
        out.harvests.push({ n: s.stats.harvests, t, gain: g });
        mark('harvest1', t);
        // 9. grape shop
        let bought = true;
        while (bought) {
          bought = false;
          for (const id of GSHOP_PRIORITY) {
            const c = id === 'monument' ? E.monumentCost(s) : E.gshopCost(s, id);
            if (c === null || c > s.grapes) continue;
            if (id === 'monument') { E.buyMonument(s); out.monument.push({ t, stage: s.monument }); } else E.buyGshop(s, id);
            bought = true; break;
          }
        }
      }
    }
    // structural income (timed event effects removed) every 10 s, for the growth checks
    if (t % 10 === 0) out.samples.push({ t, income: E.incomeEstimate(Object.assign({}, s, { effects: [] }), cps), resets, runTime: s.runTime });
    if (args.trace >= 0 && t >= args.trace * 60 && t < args.trace * 60 + 240 && t % 10 === 0) {   // --trace <minute>: 4 minutes of detail
      console.log(`${mmss(t)} inc ${E.fmt(E.incomeEstimate(s, cps))} pass ${E.fmt(E.passiveRate(s))} click ${E.fmt(E.clickValue(s))} all ×${E.fmt(E.allMult(s))} run ${E.fmt(s.runTotal)} ` +
        `🦝${s.creatures.raccoon} 🐀${s.creatures.opossum} 🦨${s.creatures.skunk} 🍊${E.fmt(s.tangerines)} 🍇${s.grapes} 👕${E.fmt(s.clothes)} 📰${E.fmt(s.paper)} 🍾${E.fmt(s.glass)} sk ${s.skunk.active ? "on" : E.fmt(s.skunk.cooldown)} rt ${Math.round(s.runTime)} crafted ${JSON.stringify(s.crafted).replace(/"/g, '')} ` +
        `res ${JSON.stringify(s.research).replace(/"/g, '')} fx ${s.effects.map((e) => e.id).join(',')} ch ${s.challenge.active}`);
    }
    // snapshot
    if (t % 300 === 0) {
      out.snapshots.push({
        t, income: E.incomeEstimate(s, cps), runTotal: s.runTotal, lifetime: s.stats.lifetimeTrash,
        creatures: Object.assign({}, s.creatures), crafted: Object.assign({}, s.crafted),
        research: Object.fromEntries(Object.entries(s.research).filter(([, v]) => v > 0)),
        tangerines: s.tangerines, cycle: s.tangerinesCycle, grapes: s.grapes, feasts: s.stats.feasts, harvests: s.stats.harvests,
        challengesDone: E.statValue(s, 'challengesDone'), ach: E.achCount(s),
        gshop: Object.fromEntries(Object.entries(s.gshop).filter(([, v]) => v > 0)), monument: s.monument,
        feastGain: E.feastGain(s), feastCap: E.feastSoftcap(s),
      });
    }
  }
  for (const c of out.challenges) if (c.what === 'complete') mark('challenge.' + c.id, c.t);
  // largest trash/s jump into new territory inside any 3-minute window with no Feast/Harvest/challenge start/complete
  // in it: income(end) / max(income(start), best trash/s ever reached before start). Rebuilding a run back up to
  // the previous record after a prestige is not counted; only growth beyond the record is.
  out.maxJump = { ratio: 1, t: 0 };
  const sm = out.samples;
  let recBefore = 0;
  for (let i = 0; i < sm.length; i++) {
    const a = sm[i];
    const base = Math.max(a.income, recBefore);
    recBefore = Math.max(recBefore, a.income);
    if (a.t < 300 || a.runTime < 60 || !(base > 0)) continue;   // skip the first 5 min of the game and 1 min after a reset
    for (let j = i + 1; j < sm.length && sm[j].t - a.t <= 180; j++) {
      if (sm[j].resets !== a.resets) break;
      const ratio = sm[j].income / base;
      if (ratio > out.maxJump.ratio) out.maxJump = { ratio, t: a.t };
    }
  }
  // growth of the best trash/s reached so far over any 3-minute window (prestige included): catches prestige cascades
  out.maxRecordJump = { ratio: 1, t: 0 };
  let best = 0; const rec = sm.map((x) => (best = Math.max(best, x.income)));
  for (let i = 0; i + 18 < sm.length; i++) {
    if (sm[i].t < 900 || !(rec[i] > 0)) continue;   // after the first 15 min
    const ratio = rec[i + 18] / rec[i];
    if (ratio > out.maxRecordJump.ratio) out.maxRecordJump = { ratio, t: sm[i].t };
  }
  out.feastsBeforeHarvest = out.harvests.length ? out.feasts.filter((f) => f.t <= out.harvests[0].t).length : out.feasts.length;
  out.eventsPerHour = out.events.filter((e) => e.t <= 3600).length;   // events seen in the first hour
  out.at2h = { feasts: out.feasts.filter((f) => f.t <= 7200).length, harvests: out.harvests.filter((h) => h.t <= 7200).length };
  const m1 = out.monument.find((m) => m.stage === 1); if (m1) mark('monument1', m1.t);
  const m10 = out.monument.find((m) => m.stage === 10); if (m10) mark('monument10', m10.t);
  out.final = s;
  return out;
}

// ---------------------------------------------------------------- report
const seeds = [];
for (let i = 0; i < args.seeds; i++) seeds.push(args.seed + i);
const results = seeds.map(runSeed);

function printRun(r) {
  console.log(`\n=========== seed ${r.seed} (cps ${args.cps}, ${args.minutes} min) ===========`);
  console.log('Milestones:');
  for (const [k, t] of Object.entries(r.milestones).sort((a, b) => a[1] - b[1])) console.log(`  ${mmss(t).padStart(8)}  ${k}`);
  console.log('Feasts:');
  for (const f of r.feasts) console.log(`  #${f.n} ${mmss(f.t).padStart(8)} +${E.fmt(f.gain)} 🍊 run ${mmss(f.runLen)} total ${E.fmt(f.runTotal)} (${f.how})`);
  console.log('Harvests:');
  for (const h of r.harvests) console.log(`  #${h.n} ${mmss(h.t).padStart(8)} +${E.fmt(h.gain)} 🍇`);
  console.log('Challenges:');
  for (const c of r.challenges) console.log(`  ${mmss(c.t).padStart(8)} ${c.what} ${c.id}${c.runLen ? ' (run ' + mmss(c.runLen) + ')' : ''}${c.gain ? ' +' + E.fmt(c.gain) + ' 🍊' : ''}`);
  if (r.monument.length) console.log('Monument: ' + r.monument.map((m) => `stage ${m.stage} @${mmss(m.t)}`).join(', '));
  console.log('Events:');
  for (const e of r.events) {
    const fx = e.res ? Object.entries(Object.assign({}, e.res.gains, Object.fromEntries(Object.entries(e.res.losses || {}).map(([k, v]) => [k, -v]))))
      .map(([k, v]) => `${k} ${v >= 0 ? '+' : ''}${E.fmt(v)}`).join(' ') : '';
    console.log(`  ${mmss(e.t).padStart(8)} ${e.id.padEnd(16)} ${e.kind.padEnd(4)} ${e.status.padEnd(8)} ${fx}`);
  }
  console.log('Achievements: ' + r.achievements.map((a) => `${a.id}@${mmss(a.t)}`).join(', '));
  const peaks = [];
  for (const x of r.samples) { const k = Math.ceil(x.t / 300) - 1; peaks[k] = Math.max(peaks[k] || 0, x.income); }
  console.log('peak trash/s per 5 min: ' + peaks.map((v, k) => `${(k + 1) * 5}m ${E.fmt(v)}`).join(' | '));
  console.log(`Largest 3-min jump beyond the record (no prestige inside): ×${E.fmt(r.maxJump.ratio)} at ${mmss(r.maxJump.t)}; record trash/s 3-min growth ×${E.fmt(r.maxRecordJump.ratio)} at ${mmss(r.maxRecordJump.t)}; Feasts before 1st Harvest ${r.feastsBeforeHarvest}; by 2 h: ${r.at2h.feasts} Feasts, ${r.at2h.harvests} Harvests`);
  console.log('Snapshots:');
  for (const sn of r.snapshots) {
    console.log(`  ${mmss(sn.t).padStart(8)} inc ${E.fmt(sn.income)}/s run ${E.fmt(sn.runTotal)} life ${E.fmt(sn.lifetime)} 🦝${sn.creatures.raccoon} 🐀${sn.creatures.opossum} 🦨${sn.creatures.skunk}` +
      ` crafted ${JSON.stringify(sn.crafted).replace(/"/g, '')} 🍊${sn.tangerines} (cycle ${sn.cycle}) 🍇${sn.grapes} F${sn.feasts} H${sn.harvests} C${sn.challengesDone} A${sn.ach}`);
    console.log(`           research ${JSON.stringify(sn.research).replace(/"/g, '')}`);
    console.log(`           grape shop ${JSON.stringify(sn.gshop).replace(/"/g, '')} monument ${sn.monument} feastGain ${E.fmt(sn.feastGain)} (cap ${E.fmt(sn.feastCap)})`);
  }
}
if (args.csv) {
  console.log('seed,t,income,runTotal,lifetime,raccoon,opossum,skunk,tangerines,cycle,grapes,feasts,harvests,challengesDone');
  for (const r of results) for (const sn of r.snapshots)
    console.log([r.seed, sn.t, sn.income, sn.runTotal, sn.lifetime, sn.creatures.raccoon, sn.creatures.opossum, sn.creatures.skunk,
      sn.tangerines, sn.cycle, sn.grapes, sn.feasts, sn.harvests, sn.challengesDone].join(','));
} else if (!args.quiet) results.forEach(printRun);

// summary
const median = (a) => { const b = a.slice().sort((x, y) => x - y); return b.length ? b[Math.floor((b.length - 1) / 2)] : null; };
const keys = ['feast1', 'harvest1', 'monument1', 'monument10', ...CHALLENGES.map((c) => 'challenge.' + c.id)];
console.log(`\n=========== summary (${results.length} seed(s), cps ${args.cps}) ===========`);
for (const k of keys) {
  const ts = results.map((r) => r.milestones[k]).filter((x) => x !== undefined);
  if (!ts.length) { console.log(`  ${k.padEnd(24)} never`); continue; }
  console.log(`  ${k.padEnd(24)} min ${mmss(Math.min(...ts))}  median ${mmss(median(ts))}  max ${mmss(Math.max(...ts))}  (${ts.length}/${results.length})`);
}
const at120 = results.map((r) => r.snapshots.find((x) => x.t === 7200)).filter(Boolean);
if (at120.length) {
  const m = (f) => median(at120.map(f));
  console.log(`  at 2:00:00 (median): lifetime ${E.fmt(m((x) => x.lifetime))}, income ${E.fmt(m((x) => x.income))}/s, feasts ${m((x) => x.feasts)}, harvests ${m((x) => x.harvests)}, grapes ${E.fmt(m((x) => x.grapes))}, tangerines ${E.fmt(m((x) => x.tangerines))}, challenges ${m((x) => x.challengesDone)}, achievements ${m((x) => x.ach)}`);
}

const medOf = (f) => median(results.map(f));
const chRuns = {};
for (const r of results) for (const c of r.challenges) if (c.what === 'complete') (chRuns[c.id] = chRuns[c.id] || []).push(c.runLen);
console.log('  challenge runs (min / median): ' + CHALLENGES.map((c) => chRuns[c.id] ? `${c.id} ${mmss(Math.min(...chRuns[c.id]))} / ${mmss(median(chRuns[c.id]))}` : `${c.id} -`).join(', '));
console.log(`  events in the first hour (median) ${medOf((r) => r.eventsPerHour)}; first event (max) ${mmss(Math.max(...results.map((r) => r.checks.firstEventAt || 0)))}`);
console.log('  per seed: ' + results.map((r) => `#${r.seed} jump ×${E.fmt(r.maxJump.ratio)}@${mmss(r.maxJump.t)} H@2h ${r.at2h.harvests}`).join(', '));
console.log(`  Feasts before 1st Harvest (median) ${medOf((r) => r.feastsBeforeHarvest)}; by 2 h (median): ${medOf((r) => r.at2h.feasts)} Feasts, ${medOf((r) => r.at2h.harvests)} Harvests; largest 3-min jump ×${E.fmt(Math.max(...results.map((r) => r.maxJump.ratio)))} (median ×${E.fmt(medOf((r) => r.maxJump.ratio))}); record trash/s 3-min growth median ×${E.fmt(medOf((r) => r.maxRecordJump.ratio))}`);

// pacing checks
let anyFail = false;
const check = (name, okv) => { console.log(`  ${okv ? 'PASS' : 'FAIL'}  ${name}`); if (!okv) anyFail = true; };
console.log('Pacing checks:');
const f1 = results.map((r) => r.milestones.feast1);
const h1 = results.map((r) => r.milestones.harvest1);
const medT = (a) => (a.some((x) => x !== undefined) ? median(a.filter((x) => x !== undefined)) : undefined);
const fmtT = (x) => (x === undefined ? 'never' : mmss(x));
const inR = (x, lo, hi) => x !== undefined && x >= lo && x <= hi;
const strictTimes = args.cps === 2.5;   // timing targets are defined for the reference bot (cps 2.5)
if (strictTimes) {
  check(`first Feast median in [8:30, 12:00], every seed in [7:30, 14:00] (median ${fmtT(medT(f1))})`, inR(medT(f1), 510, 720) && f1.every((x) => inR(x, 450, 840)));
  check(`first Harvest median in [45, 55] min, every seed in [40, 62] (median ${fmtT(medT(h1))})`, inR(medT(h1), 2700, 3300) && h1.every((x) => inR(x, 2400, 3720)));
  const fb = medOf((r) => r.feastsBeforeHarvest);
  check(`Feasts before 1st Harvest median in [6, 12] (${fb})`, fb >= 6 && fb <= 12);
  const h2 = medOf((r) => r.at2h.harvests);
  check(`Harvests by 2 h median ≤ 10 (${h2})`, h2 <= 10);
  const m1 = medT(results.map((r) => r.milestones.monument1));
  check(`Golden Dumpster stage 1 median in [1:40, 2:30] (${fmtT(m1)})`, inR(m1, 6000, 9000));
  check('Golden Dumpster not completed before 4 h', results.every((r) => r.milestones.monument10 === undefined || r.milestones.monument10 >= 14400));
  const st = medT(results.map((r) => r.milestones['challenge.strike']));
  check(`Paw Strike median in [25, 40] min (${fmtT(st)})`, inR(st, 1500, 2400));
}
check(`largest 3-min trash/s jump outside prestige ≤ ×50 (max ×${E.fmt(Math.max(...results.map((r) => r.maxJump.ratio)))})`, results.every((r) => r.maxJump.ratio <= 50));
check('first event in [2:00, 3:00]', results.every((r) => r.checks.firstEventAt === null || (r.checks.firstEventAt >= 120 && r.checks.firstEventAt <= 180)));
const eph = medOf((r) => r.eventsPerHour);
check(`events in the first hour median in [8, 12] (${eph})`, eph >= 8 && eph <= 12);
const shortest = Math.min(...Object.values(chRuns).flat());
// challenge goals are tuned for the reference bot (cps ≤ 2.5); heavy clickers (cps 5) can blitz the click-driven ones
if (args.cps <= 2.5) check(`no challenge completed in under 90 s (shortest ${isFinite(shortest) ? mmss(shortest) : '-'})`, !(shortest < 90));
else console.log(`  info  shortest challenge run ${isFinite(shortest) ? mmss(shortest) : '-'} (90 s check only at cps ≤ 2.5)`);
check('no two consecutive bad events', results.every((r) => !r.checks.twoBad));
const G = results.reduce((a, r) => a + r.checks.good, 0), B = results.reduce((a, r) => a + r.checks.bad, 0);
check(`good:bad ratio in [1.9, 2.6] (${G}:${B} = ${(G / Math.max(1, B)).toFixed(2)})`, B === 0 ? false : (G / B >= 1.9 && G / B <= 2.6));
check(`no event loss > 25% (max ${(Math.max(...results.map((r) => r.checks.maxLossFrac)) * 100).toFixed(1)}%)`, results.every((r) => r.checks.maxLossFrac <= 0.25 + 1e-9));
check('no creature type reduced to 0 by an event', results.every((r) => !r.checks.creatureZeroed));
check('all 6 challenges completed within the sim', results.every((r) => r.challenges.filter((c) => c.what === 'complete').length >= CHALLENGES.length));
if (args.strict && anyFail) process.exit(1);
