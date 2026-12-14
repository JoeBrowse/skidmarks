// Skid Marks Wrapped (version 2.8): year-to-date numbers and story cards.
import test from 'node:test';
import assert from 'node:assert/strict';
import { computeWrapped, wrappedCards, wrappedShareText, heavyCompare, farCompare, clockType, legVerdict, personaFor, isRunType } from '../src/plan/wrapped.js';

const today = '2026-12-14';

function lift(date, exercises, hour = 18) {
  const at = new Date(`${date}T${String(hour).padStart(2, '0')}:12:34.567`).toISOString();
  return { id: `l-${date}`, date, at, dayName: 'Upper', exercises };
}
const bench = (w, reps = 8, sets = 3) => ({ id: 'bench-press', name: 'Bench Press', muscle: 'Chest', sets: Array.from({ length: sets }, () => ({ weight: String(w), reps: String(reps) })) });
const squat = (w) => ({ id: 'squat', name: 'Squat', muscle: 'Quads', sets: [{ weight: String(w), reps: '5' }, { weight: String(w), reps: '5' }] });
const run = (date, km, minutes, hour = 7) => ({ id: `r-${date}`, type: 'run', date, minutes: String(minutes), seconds: '0', distance: km, startedAt: new Date(`${date}T${String(hour).padStart(2, '0')}:05:00`).toISOString() });

const lifts = [
  lift('2025-11-01', [bench(50)]), // last year: sets the old best
  lift('2026-01-05', [bench(55)]),
  lift('2026-01-12', [bench(60), squat(80)]),
  lift('2026-02-02', [bench(62.5)]),
  lift('2026-03-02', [bench(65)]),
  lift('2026-03-09', [bench(65)]),
];
const activities = [
  run('2026-01-12', 5, 30),
  run('2026-01-14', 8, 48),
  run('2026-02-01', 21.1, 120),
  run('2026-03-09', 6, 33),
  run('2025-12-30', 30, 200), // last year: not counted
  { id: 'c1', type: 'cycle', date: '2026-04-01', minutes: '60', distance: 20 },
];

test('wrapped: counts only this year, and splits runs from lifts', () => {
  const w = computeWrapped({ lifts, activities, today });
  assert.equal(w.year, 2026);
  assert.equal(w.lifts.count, 5);
  assert.equal(w.runs.count, 4);
  assert.equal(w.otherCount, 1);
  assert.ok(Math.abs(w.runs.km - 40.1) < 0.01);
  assert.equal(w.runs.longest.km, 21.1);
  // Fastest pace over 3 km or more: 6 km in 33 min = 330 s/km.
  assert.equal(Math.round(w.runs.fastest.secPerKm), 330);
  assert.equal(w.hybridDays, 2, 'two days had a run and a lift');
  assert.equal(w.sessions, 10);
});

test('wrapped: tonnage, leg share and personal bests', () => {
  const w = computeWrapped({ lifts, activities, today });
  // Bench: 3 × 8 at 55, 60, 62.5, 65, 65 = 24 × 307.5 = 7380. Squat: 10 × 80 = 800.
  assert.equal(w.lifts.tonnageKg, 8180);
  assert.equal(w.lifts.legSessions, 1);
  assert.equal(w.lifts.legShare, 1 / 5);
  // Bench beats the old best four times (55, 60, 62.5, 65). The second 65 is not a new best.
  assert.equal(w.lifts.prCount, 4);
  assert.equal(w.lifts.topPr.name, 'Bench Press');
  assert.equal(w.lifts.topMuscle.key, 'Chest');
  assert.equal(w.lifts.heaviest.weight, 80);
});

test('wrapped: pounds become kilograms for the comparisons', () => {
  const w = computeWrapped({ lifts, activities, today, liftUnit: 'lb' });
  assert.equal(w.lifts.tonnageKg, Math.round(8180 * 0.45359237));
  const cards = wrappedCards(w, { liftUnit: 'lb' });
  const t = cards.find((c) => c.id === 'tonnage');
  assert.equal(t.unit, 'lb');
  assert.equal(t.big, '8,180');
});

test('wrapped: streak of weeks, best week and the busiest month', () => {
  const w = computeWrapped({ lifts, activities, today });
  // Weeks of 5 and 12 Jan are in a row. So are 26 Jan and 2 Feb.
  assert.equal(w.bestStreakWeeks, 2);
  // The 2-hour run on Sunday 1 Feb makes the week of 26 Jan the biggest.
  assert.equal(w.bestWeek.week, '2026-01-26');
  assert.equal(w.topMonth.name, 'January');
});

test('wrapped: the cards show only when there is data', () => {
  const empty = wrappedCards(computeWrapped({ today }));
  assert.deepEqual(empty.map((c) => c.id), ['intro', 'empty']);
  const cards = wrappedCards(computeWrapped({ lifts, activities, today }));
  const ids = cards.map((c) => c.id);
  for (const id of ['intro', 'days', 'run-km', 'run-best', 'tonnage', 'favourite', 'legs', 'prs', 'hybrid', 'streak', 'when', 'persona', 'end']) assert.ok(ids.includes(id), id);
  assert.equal(ids[ids.length - 1], 'end');
  for (const c of cards) {
    for (const k of ['line', 'sub']) if (c[k]) assert.ok(!/TSS|VDOT|injur/i.test(c[k]), `${c.id}.${k}`);
  }
  // Only runs: no lift cards.
  const runOnly = wrappedCards(computeWrapped({ activities, today })).map((c) => c.id);
  assert.ok(!runOnly.includes('tonnage') && !runOnly.includes('legs'));
});

test('wrapped: the plan card counts past planned sessions only', () => {
  const plan = { weeks: [{ days: [
    { iso: '2026-12-01', type: 'easy', done: { at: 'x' } },
    { iso: '2026-12-02', type: 'easy', done: false },
    { iso: '2026-12-03', type: 'rest', gym: { type: 'upper' }, gymDone: { at: 'x' } },
    { iso: '2026-12-04', type: 'easy', done: { at: 'x' } },
    { iso: '2026-12-05', type: 'easy', movedTo: '2026-12-06' },
    { iso: '2026-12-20', type: 'easy' },
  ] }] };
  const w = computeWrapped({ lifts, activities, plan, today });
  assert.deepEqual(w.plan, { plannedRuns: 3, doneRuns: 2, plannedLifts: 1, doneLifts: 1 });
  const card = wrappedCards(w).find((c) => c.id === 'plan');
  assert.equal(card.big, '75%');
});

test('wrapped: comparisons and words', () => {
  assert.equal(heavyCompare(500), null);
  assert.deepEqual(heavyCompare(24000), { count: 2, thing: 'double-decker buses' });
  assert.equal(heavyCompare(1000).thing, 'small car');
  const far = farCompare(400);
  assert.equal(far.text, 'London to Paris');
  assert.equal(far.next.text, "Land's End to John o' Groats");
  assert.equal(farCompare(2), null);
  assert.equal(clockType([7, 6, 8, 7]), null, 'too few start times');
  assert.equal(clockType([6, 7, 8, 7, 18]).key, 'early');
  assert.equal(clockType([21, 22, 23, 21, 12]).key, 'late');
  assert.match(legVerdict(0.1), /complaint/);
  assert.match(legVerdict(0.6), /thank/);
  assert.ok(isRunType('run') && isRunType('treadmill') && !isRunType('cycle'));
  const w = computeWrapped({ lifts, activities, today });
  assert.equal(personaFor(w).title, 'The Starter');
});

test('wrapped: the share text has totals and no dates', () => {
  const w = computeWrapped({ lifts, activities, today });
  const text = wrappedShareText(w);
  assert.match(text, /Ran 40\.1 km in 4 runs/);
  assert.match(text, /Lifted 8,180 kg/);
  assert.ok(!/2026-\d\d-\d\d/.test(text));
  assert.match(wrappedShareText(w, { runUnits: 'mi' }), /miles/);
});
