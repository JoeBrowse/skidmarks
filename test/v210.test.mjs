// Version 2.10: one rule for logged runs, the leg-day check, two tabs,
// the Health Connect import, quick log fine control, recovery as a range.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { legDayCheck, recentHardRun, hasLegWork } from '../src/plan/legCheck.js';
import { workoutToActivity, workoutsToActivities, HC_PERMISSIONS } from '../src/shared/healthConnect.js';
import { MODE_LIST, normaliseMode } from '../src/modes/modeList.js';
import { recoveryRange, stepValue, parseTyped, quickRunResult } from '../src/plan/quickLog.js';
import { guideRunFor } from '../src/plan/weekTally.js';

const NOW = Date.parse('2026-12-28T18:00:00Z');
const legs = [{ id: 'squat', muscle: 'Quads' }];
const arms = [{ id: 'curl', muscle: 'Biceps' }];

test('leg-day check: only for runners, only with leg work', () => {
  assert.equal(hasLegWork(legs), true);
  assert.equal(hasLegWork(arms), false);
  assert.equal(legDayCheck({ exercises: arms, activities: [], now: NOW }), null);
  assert.equal(legDayCheck({ exercises: legs, activities: [], usesRun: false, now: NOW }), null);
  const c = legDayCheck({ exercises: legs, activities: [], now: NOW });
  assert.equal(c.recent, null);
  assert.match(c.question, /long run in the next 3 days/);
  assert.match(c.yesText, /half your usual leg sets/);
});

test('leg-day check: a hard run in the last 24 hours shows a warning', () => {
  const hard = { type: 'run', at: '2026-12-28T08:00:00Z', minutes: 100, seconds: 0, rpe: 5 }; // load 500
  const easy = { type: 'run', at: '2026-12-28T08:00:00Z', minutes: 30, seconds: 0, rpe: 5 };
  const old = { ...hard, at: '2026-12-26T08:00:00Z' };
  const lift = { type: 'gym', at: '2026-12-28T08:00:00Z', minutes: 100, seconds: 0, rpe: 9 };
  assert.ok(recentHardRun([hard], NOW));
  assert.equal(recentHardRun([easy, old, lift], NOW), null);
  const c = legDayCheck({ exercises: legs, activities: [hard], now: NOW });
  assert.match(c.recentText, /training load 500/);
  assert.match(c.recentText, /lighter/);
});

test('Health Connect: runs map to activities, other sports are skipped', () => {
  const run = {
    id: 'abc',
    workoutType: 'RUNNING',
    startDate: '2026-12-27T07:00:00Z',
    endDate: '2026-12-27T07:50:00Z',
    duration: 3000,
    distance: 10012.4,
    sourceBundleId: 'com.google.android.apps.fitness',
    heartRate: [{ bpm: 140 }, { bpm: 150 }, { bpm: 400 }],
  };
  const a = workoutToActivity(run);
  assert.equal(a.type, 'run');
  assert.equal(a.durationSec, 3000);
  assert.equal(a.km, 10.012);
  assert.equal(a.avgHR, 145);
  assert.equal(a.maxHR, 150);
  assert.equal(a.externalId, 'hc:abc');
  assert.equal(a.fromStrava, false);
  assert.equal(workoutToActivity({ ...run, workoutType: 'RUNNING_TREADMILL' }).type, 'treadmill');
  assert.equal(workoutToActivity({ ...run, sourceBundleId: 'com.strava' }).fromStrava, true);
  assert.equal(workoutToActivity({ ...run, workoutType: 'BIKING' }), null);
  assert.equal(workoutToActivity({ ...run, duration: 0, endDate: run.startDate }), null);
  assert.equal(workoutsToActivities([run, { ...run, workoutType: 'YOGA' }, null]).length, 1);
  assert.deepEqual(HC_PERMISSIONS, ['READ_WORKOUTS', 'READ_DISTANCE', 'READ_HEART_RATE']);
});

test('Health Connect: the Android script asks only for what the app reads', () => {
  const s = readFileSync(new URL('../scripts/android-permissions.mjs', import.meta.url), 'utf8');
  for (const p of ['READ_EXERCISE', 'READ_DISTANCE', 'READ_HEART_RATE']) assert.ok(s.includes(`"${p}"`), p);
  assert.match(s, /tools:node="remove"/);
  assert.match(s, /privacy_policy_url/);
  assert.match(s, /MIN_SDK = 26/);
});

test('two tabs: Home and Lift; the old Run mode opens Home', () => {
  assert.deepEqual(MODE_LIST.map((m) => m.id), ['plan', 'lift']);
  assert.equal(MODE_LIST[0].label, 'Home');
  assert.equal(normaliseMode('run'), 'plan');
  assert.equal(normaliseMode('plan'), 'plan');
  assert.equal(normaliseMode('lift'), 'lift');
  assert.match(readFileSync(new URL('../src/plan/FirstOpen.jsx', import.meta.url), 'utf8'), /MODE_FOR_USE = \{ run: "plan"/);
  const screens = readFileSync(new URL('../src/runui/screens.js', import.meta.url), 'utf8');
  for (const id of ['run:weather', 'run:routes', 'run:coach', 'run:cycle', 'run:builder']) assert.ok(!screens.includes(`"${id}"`), id);
  for (const f of ['WeatherScreen', 'RoutesScreen', 'CoachScreen', 'CycleScreen', 'BuilderScreen']) {
    assert.equal(existsSync(new URL(`../src/runui/${f}.jsx`, import.meta.url)), false, f);
  }
});

test('recovery as a range of days, not hours', () => {
  assert.equal(recoveryRange(24), 'about 1 day');
  assert.equal(recoveryRange(36), '1 to 2 days');
  assert.equal(recoveryRange(54), 'about 2 days');
  assert.equal(recoveryRange(84), '3 to 4 days');
  const r = quickRunResult({ minutes: 100, seconds: 0, rpe: 5 });
  assert.match(r.text, /They need 3 to 4 days to recover/);
  assert.doesNotMatch(r.text, /hours/);
});

test('quick log fine control: steps and typed values', () => {
  assert.equal(stepValue(5, 0.1, 1, 0.5, 42), 5.1);
  assert.equal(stepValue(0.5, 0.1, -1, 0.5, 42), 0.5);
  assert.equal(stepValue(5.3, 0.1, -1, 0.5, 42), 5.2);
  assert.equal(stepValue(10, 1, 1, 1, 10), 10);
  assert.equal(parseTyped('dist', '5,2'), 5.2);
  assert.equal(parseTyped('dist', 'abc'), null);
  assert.equal(parseTyped('time', '45'), 2700);
  assert.equal(parseTyped('time', '25:30'), 1530);
  assert.equal(parseTyped('time', '1:05:30'), 3930);
  assert.equal(parseTyped('time', '25:75'), null);
  assert.equal(parseTyped('int', '7'), 7);
  assert.equal(parseTyped('int', '7.5'), null);
});

test('one rule for logged runs: no run in the guide means nothing is counted', () => {
  assert.equal(guideRunFor(null, '2026-12-28'), null);
  const src = readFileSync(new URL('../src/plan/logged.js', import.meta.url), 'utf8');
  assert.match(src, /markDone/);
  assert.doesNotMatch(src, /unplannedSession|adaptPlan/);
  for (const f of ['../src/runui/SummaryScreen.jsx', '../src/plan/QuickLog.jsx', '../src/shared/ui/DataScreen.jsx', '../src/shared/ui/HistoryImport.jsx', '../src/App.jsx', '../src/screens/WorkoutScreen.jsx']) {
    const s = readFileSync(new URL(f, import.meta.url), 'utf8');
    assert.doesNotMatch(s, /reportUnplannedRun|reportImportedRuns|reportUnplannedLift\(/, f);
  }
});
