// Version 2.9: days per week, the running guide, the quick log, fatigue from load.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as ws from '../src/plan/weekSetup.js';
import * as rs from '../src/plan/runStart.js';
import { weekTally, guideRunFor } from '../src/plan/weekTally.js';
import { quickRunCheck, quickRunResult } from '../src/plan/quickLog.js';
import { isHardActivity, activityLoadOf, HARD_ACTIVITY_LOAD } from '../src/lib/activities.js';
import { computeMuscleLastMap } from '../src/lib/recovery.js';
import { readyMessage, readinessGroups } from '../src/plan/coach.js';
import { buildPlan, isRun, allDays } from '../src/run/engine.js';
import { planOptions } from '../src/plan/planState.js';
import { verdicts } from './engine-helpers.mjs';

const TODAY = '2026-12-28';

test('Your week: counts 1 to 7 and Rolling; no programme and no fixed gym days', () => {
  const w = ws.weekFromFreq({ use: 'both', liftPerWeek: 4, runPerWeek: 3 });
  assert.deepEqual(w.gymDays, []);
  assert.equal(w.programme, null);
  assert.equal(w.liftPerWeek, 4);
  assert.deepEqual(w.runDays, [2, 4, 6]);
  const m = ws.toMasterRecord(w, ws.freqToAnswers({ use: 'both', liftPerWeek: 4, runPerWeek: 3 }), {});
  assert.equal(m.liftPerWeek, 4);
  assert.equal(m.runPerWeek, 3);
  assert.equal(m.liftProgramme, null);
  const r = ws.weekFromFreq({ use: 'lift', rolling: '2-1', liftPerWeek: 3 });
  assert.equal(r.rolling, '2-1');
  assert.ok(Math.abs(r.liftPerWeek - 4.7) < 0.01);
  assert.deepEqual(r.runDays, []);
  assert.equal(ws.guidedPrefill(ws.toMasterRecord(r, ws.freqToAnswers({ use: 'lift', rolling: '2-1' }), {}), 'beginner').presetKey, 'upper-lower');
  assert.match(ws.liftFreqText({ rolling: '3-1' }), /3 on, 1 off/);
  for (let n = 1; n <= 7; n++) {
    const p = ws.runPattern(n);
    assert.equal(p.runDays.length, n);
    assert.ok(p.runDays.includes(p.longRunDay));
  }
  assert.ok(ws.weekFromFreq({ use: 'run', runPerWeek: 7 }).warnings.some((x) => /rest day/.test(x)));
  assert.ok(ws.weekFromFreq({ use: 'both', liftPerWeek: 5, runPerWeek: 4 }).warnings.some((x) => /Run first/.test(x)));
});

test('defaultFreq keeps an earlier week (old fixed days or new counts)', () => {
  assert.deepEqual(ws.defaultFreq('both', { runDays: [2, 6], gymDays: [{ day: 1 }, { day: 3 }, { day: 5 }] }), { use: 'both', liftPerWeek: 3, rolling: null, runPerWeek: 2 });
  assert.deepEqual(ws.defaultFreq('both', { runPerWeek: 4, liftPerWeek: 2, liftRolling: '1-1' }), { use: 'both', liftPerWeek: 2, rolling: '1-1', runPerWeek: 4 });
  assert.deepEqual(ws.defaultFreq('run', null), { use: 'run', liftPerWeek: 0, rolling: null, runPerWeek: 3 });
});

test('running guide: a recent run gives a score only at a hard effort; the build-up is slow and honest', () => {
  assert.equal(rs.readRecentRun({ distKm: 5, timeSec: 1500, rpe: 5 }).score, null);
  assert.ok(rs.readRecentRun({ distKm: 5, timeSec: 1500, rpe: 8 }).score > 30);
  assert.equal(rs.readRecentRun({ distKm: 5, timeSec: 300, rpe: 8 }).ok, false);
  assert.equal(rs.estimateWeeklyKm(5, 3), 15);
  const master = { use: 'both', ...ws.runPattern(3), gymDays: [] };
  const p = rs.runStartProfile({ runsNow: true, distKm: 5, timeSec: 1650, rpe: 8, weeklyKm: 15, goal: 'half', consent: true }, {}, master);
  assert.equal(p.onboarded, true);
  assert.equal(p.experience, 'some');
  assert.deepEqual(p.recentRun, { km: 5, sec: 1650, rpe: 8 });
  const plan = buildPlan(planOptions(p, master, [], { today: TODAY }));
  const sum = rs.buildUpSummary(plan);
  assert.ok(sum.startKm > 0 && sum.peakKm > sum.startKm);
  assert.ok(sum.perWeekKm > 0 && sum.perWeekKm <= sum.startKm * 0.15, `about +${sum.perWeekKm} km a week`);
  assert.ok(sum.cutbacks >= 1);
  assert.equal(sum.peakKm, Math.round(plan.peakKm * 10) / 10, 'the race week is not the biggest training week');
  assert.equal(sum.raceLabel, 'Goal day');
  assert.ok(sum.layout.some((l) => l.kind === 'long'));
  for (const s of plan.safety) assert.ok(s.ok, `${s.id}: ${s.failures && s.failures[0]}`);
  const fresh = rs.runStartProfile({ runsNow: false, goal: 'runwalk', consent: true }, {}, master);
  assert.equal(fresh.fitnessSource, 'new');
  assert.equal(fresh.currentWeeklyKm, 0);
});

test('every count and goal: the guide keeps every safety rule', () => {
  const bad = [];
  let n = 0;
  for (const runs of [1, 2, 3, 4, 5, 6]) for (const goal of ['keepfit', 'runwalk', '5k', '10k', 'half', 'marathon']) for (const input of [{ runsNow: false }, { runsNow: true, distKm: 5, timeSec: 1800, rpe: 6, weeklyKm: 10 }, { runsNow: true, distKm: 10, timeSec: 2700, rpe: 8, weeklyKm: 40 }]) {
    const master = { use: 'both', ...ws.runPattern(runs), gymDays: [] };
    const p = rs.runStartProfile({ ...input, goal, consent: true }, {}, master);
    let plan;
    try {
      plan = buildPlan(planOptions(p, master, [], { today: TODAY }));
    } catch (e) {
      bad.push(`${runs} ${goal} ${input.runsNow}: throws ${e.message}`);
      continue;
    }
    n++;
    for (const s of plan.safety) if (!s.ok) bad.push(`${runs} ${goal} ${input.runsNow}: ${s.id}: ${s.failures[0]}`);
    for (const [rule, f] of Object.entries(verdicts(plan))) if (f.length) bad.push(`${runs} ${goal} ${input.runsNow}: verdict ${rule}: ${f[0]}`);
    assert.ok(rs.buildUpSummary(plan));
  }
  assert.ok(n > 80, `${n} plans`);
  assert.deepEqual(bad.slice(0, 8), [], `${bad.length} failures`);
});

test('fatigue: a long easy run or a very hard run counts as hard work; a short easy run does not', () => {
  assert.equal(activityLoadOf({ minutes: 45, seconds: 0, rpe: 6 }), 270);
  assert.equal(isHardActivity({ minutes: 45, rpe: 6 }), false);
  assert.equal(isHardActivity({ minutes: 90, rpe: 5 }), true);
  assert.equal(isHardActivity({ minutes: 20, rpe: 9 }), true);
  assert.equal(HARD_ACTIVITY_LOAD, 450);
  const at = '2026-12-28T08:00:00.000Z';
  const long = computeMuscleLastMap([], [{ type: 'run', at, minutes: 100, rpe: 5 }]);
  const short = computeMuscleLastMap([], [{ type: 'run', at, minutes: 30, rpe: 5 }]);
  const legMuscle = Object.keys(long).find((m) => long[m].primary);
  assert.ok(legMuscle);
  assert.equal(long[legMuscle].primaryHard, true);
  assert.equal(short[legMuscle].primaryHard, false);
});

test('quick log: checks the pace, and says the load in plain words', () => {
  assert.equal(quickRunCheck({ dist: 5, sec: 30 * 60 }).ok, true);
  assert.equal(quickRunCheck({ dist: 5, sec: 5 * 60 }).ok, false);
  const mi = quickRunCheck({ dist: 3, sec: 30 * 60, units: 'mi' });
  assert.ok(Math.abs(mi.km - 4.828) < 0.001);
  const r = quickRunResult({ minutes: 50, seconds: 0, rpe: 6 });
  assert.equal(r.load, 300);
  assert.equal(r.hard, false);
  assert.match(r.text, /Training load 300 \(effort 6 × 50 min\)\. Normal work for your legs\. They need about 2 days to recover/);
  const l = quickRunResult({ minutes: 30, seconds: 0, rpe: 6 });
  assert.equal(l.light, true);
  assert.equal(l.hours, 24);
});

test('this week: counts runs, lift days and distance; any run counts as a guide run', () => {
  const master = { use: 'both', runPerWeek: 3, liftPerWeek: 3, ...ws.runPattern(3) };
  const acts = [
    { date: '2026-12-28', type: 'run', km: 5, source: 'activity' },
    { date: '2026-12-29', type: 'run', km: 6, source: 'activity' },
    { date: '2026-12-29', type: 'lift', source: 'lift' },
    { date: '2026-12-29', type: 'lift', source: 'lift' },
    { date: '2026-12-27', type: 'run', km: 9, source: 'activity' },
  ];
  const t = weekTally({ acts, today: '2026-12-30', master });
  assert.deepEqual([t.runs, t.runTarget, t.lifts, t.liftTarget, t.km], [2, 3, 1, 3, 11]);
  assert.equal(t.guideKm, null);
  assert.equal(t.hasGuide, false);
  const p = rs.runStartProfile({ runsNow: true, distKm: 5, timeSec: 1800, rpe: 6, weeklyKm: 15, goal: 'keepfit', consent: true }, {}, master);
  const plan = buildPlan(planOptions(p, master, [], { today: '2026-12-28' }));
  // A run on Monday (no guide run that day) counts as the nearest easy run, not the long run.
  const g = guideRunFor(plan, '2026-12-28');
  assert.ok(g && isRun(g) && g.intensity !== 'long');
  assert.ok(weekTally({ acts, today: '2026-12-30', master, plan }).guideKm > 0);
  assert.ok(allDays(plan).length > 0);
});

test('headline from the muscle map only', () => {
  assert.equal(readyMessage(readinessGroups({})).kind, 'ready');
  const now = Date.now();
  const map = computeMuscleLastMap([], [{ type: 'run', at: new Date(now - 3600e3).toISOString(), minutes: 120, rpe: 7 }]);
  assert.equal(readyMessage(readinessGroups(map)).kind, 'legs-red');
});
