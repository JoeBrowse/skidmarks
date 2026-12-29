// Version 2.11: exercise variations, full names, muscles, restore,
// rep ranges and the 50% warm-up set.
import test from 'node:test';
import assert from 'node:assert/strict';
import { EXERCISES, ALL_EXERCISES_BY_ID as A, EXERCISE_METHODS, VARIANT_NAMES, SECONDARY_MUSCLES, SHIPPED_ORDER, METHOD_KIND } from '../src/data/exercises.js';
import { exerciseDisplayName, variantName, methodsFor, defaultMethodFor, exerciseMatchesQuery, matchingMethods, isCableExercise, isMachineExercise } from '../src/lib/exercises.js';
import { normaliseRange, rangeOfEntry, rangeText, rangeHint, feelerSet } from '../src/lib/repRange.js';

const MUSCLES = new Set(Object.keys(EXERCISES));

test('every method has a full name, and every name is unique', () => {
  const seen = new Map();
  for (const [id, ex] of Object.entries(A)) {
    if (ex.type === 'mobility') continue;
    for (const m of methodsFor(id)) {
      const n = variantName(ex, m);
      assert.ok(n && n.length > 2, `${id} ${m}`);
      assert.ok(!seen.has(n), `${n} is used by ${seen.get(n)} and ${id}`);
      seen.set(n, id);
    }
  }
  for (const id of Object.keys(VARIANT_NAMES)) {
    for (const m of Object.keys(VARIANT_NAMES[id])) assert.ok(methodsFor(id).includes(m), `${id}: no method ${m}`);
  }
});

test('full names read the way a lifter says them', () => {
  assert.equal(variantName(A['incline-press'], 'Dumbbell'), 'Incline Dumbbell Press');
  assert.equal(exerciseDisplayName(A['incline-press']), 'Incline Dumbbell Press');
  assert.equal(variantName(A['bent-over-row'], 'T-Bar'), 'T-Bar Row');
  assert.equal(variantName(A['squat'], 'Hack'), 'Hack Squat');
  assert.equal(variantName(A['pull-ups'], 'Bodyweight'), 'Pull-Up');
  assert.equal(variantName(A['pull-ups'], 'Assisted'), 'Assisted Pull-Up');
  assert.equal(variantName(A['plank'], 'Bodyweight'), 'Plank');
  assert.equal(exerciseDisplayName(A['pec-deck']), 'Pec Deck');
});

test('the old default method stays first, so old sessions keep their meaning', () => {
  const OLD_FIRST = {
    'bench-press': 'Barbell', 'incline-press': 'Dumbbell', 'bent-over-row': 'Barbell', 'chest-supported-row': 'Machine',
    'pullover': 'Dumbbell', 'overhead-press': 'Barbell', 'front-raise': 'Dumbbell', 'lateral-raise': 'Cable',
    'upright-row': 'Cable', 'reverse-fly': 'Cable', 'preacher-curl': 'EZ Bar', 'hammer-curl': 'Dumbbell',
    'eugene-curl': 'Cable', 'reverse-eugene-curl': 'Cable', 'overhead-extension': 'Cable', 'skull-crusher': 'Dumbbell',
    'close-grip-bench': 'Barbell', 'squat': 'Back', 'lunge': 'Dumbbell', 'romanian-deadlift': 'Barbell',
    'good-morning': 'Barbell', 'hip-thrust': 'Barbell', 'bulgarian-split-squat': 'Dumbbell', 'reverse-lunge': 'Dumbbell',
    'hip-abduction': 'Machine', 'hip-adduction': 'Machine', 'standing-calf-raise': 'Machine', 'tibialis-raise': 'Kettlebell',
    'reverse-curl': 'Barbell', 'wrist-curl': 'Dumbbell', 'reverse-wrist-curl': 'Dumbbell', 'shrug': 'Dumbbell',
    'farmers-carry': 'Kettlebell', 'deadlift': 'Barbell',
  };
  for (const [id, m] of Object.entries(OLD_FIRST)) assert.equal(defaultMethodFor(id), m, id);
  // New method lists: the first entry is the way the exercise was before.
  assert.equal(defaultMethodFor('cable-fly'), 'Mid');
  assert.equal(defaultMethodFor('cable-curl'), 'Cable');
  assert.equal(defaultMethodFor('lat-pulldown'), 'Cable');
  assert.equal(defaultMethodFor('leg-curl'), 'Lying');
  assert.equal(variantName(A['leg-curl'], 'Lying'), 'Lying Leg Curl');
});

test('cable and machine status follows the method', () => {
  assert.equal(isCableExercise(A['cable-curl'], 'Barbell'), false);
  assert.equal(isCableExercise(A['cable-curl'], 'Cable'), true);
  assert.equal(isMachineExercise(A['lat-pulldown'], 'Machine'), true);
  assert.equal(isCableExercise(A['lat-pulldown'], 'Machine'), false);
  assert.equal(isMachineExercise(A['squat'], 'Goblet'), false);
  assert.equal(isMachineExercise(A['squat'], 'Hack'), true);
  assert.equal(isMachineExercise(A['seated-dips'], 'Bodyweight'), false);
  for (const k of Object.values(METHOD_KIND)) assert.ok(['free', 'cable', 'machine'].includes(k));
});

test('search finds a way by its full name', () => {
  assert.ok(exerciseMatchesQuery(A['bent-over-row'], 't-bar'));
  assert.deepEqual(matchingMethods(A['squat'], 'goblet'), ['Goblet']);
  assert.ok(exerciseMatchesQuery(A['incline-press'], 'incline dumbbell'));
  assert.ok(exerciseMatchesQuery(A['chin-up'], 'chin up'));
});

test('every muscle in the tables is a real group; no exercise lists its own muscle as secondary', () => {
  for (const [id, list] of Object.entries(SECONDARY_MUSCLES)) {
    assert.ok(A[id], id);
    for (const m of list) assert.ok(MUSCLES.has(m), `${id}: ${m}`);
    const own = Object.entries(EXERCISES).find(([, l]) => l.some((e) => e.id === id))[0];
    assert.ok(!list.includes(own), `${id} lists ${own}`);
  }
  for (const id of Object.keys(EXERCISE_METHODS)) assert.ok(A[id], id);
  // A few checks of the 2.11 review.
  assert.ok(SECONDARY_MUSCLES['overhead-press'].includes('Triceps'));
  assert.ok(SECONDARY_MUSCLES['deadlift'].includes('Quads'));
  assert.ok(!SECONDARY_MUSCLES['squat'].includes('Hamstrings'));
  assert.ok(SECONDARY_MUSCLES['cable-fly'].includes('Front Delts'));
});

test('the shipped order lists every built-in exercise once', () => {
  const ids = Object.values(SHIPPED_ORDER).flat();
  assert.equal(new Set(ids).size, ids.length);
  for (const id of ['decline-press', 'dumbbell-fly', 'chin-up']) assert.ok(ids.includes(id), id);
});

test('rep ranges and hints', () => {
  assert.deepEqual(normaliseRange(12, 8), { low: 8, high: 12 });
  assert.deepEqual(normaliseRange(10, null), { low: 10, high: 10 });
  assert.equal(normaliseRange(null, null), null);
  assert.deepEqual(rangeOfEntry({ reps: 8 }), { low: 8, high: 8 });
  assert.deepEqual(rangeOfEntry({ repLow: 6, repHigh: 10 }), { low: 6, high: 10 });
  assert.equal(rangeText({ low: 8, high: 12 }), '8–12 reps');
  const r = { low: 8, high: 12 };
  assert.equal(rangeHint(r, [{ reps: '12' }, { reps: '13' }]).kind, 'add');
  assert.equal(rangeHint(r, [{ reps: '9' }, { reps: '7' }]).kind, 'keep');
  assert.equal(rangeHint(r, [{ reps: '10' }, { reps: '9' }]).kind, 'more');
  assert.equal(rangeHint(r, []), null);
});

test('one warm-up set at 50% of the working weight', () => {
  assert.deepEqual(feelerSet(100, 'compound'), { weight: '50', reps: 8 });
  assert.deepEqual(feelerSet(12.5, 'isolation'), { weight: '6.5', reps: 10 });
  assert.equal(feelerSet(null, 'compound').placeholder, true);
});

test('2.11.1: the day of a logged run', async () => {
  const { dayIso, initialDay, DAY_CHOICES } = await import('../src/plan/quickLog.js');
  const today = '2026-12-26';
  assert.deepEqual(DAY_CHOICES.map((d) => d.label), ['Today', 'Yesterday', 'Choose date']);
  assert.deepEqual(dayIso(initialDay(today), today), { iso: today });
  assert.deepEqual(dayIso({ day: 'yesterday' }, today), { iso: '2026-12-25' });
  assert.deepEqual(dayIso({ day: 'pick', pickIso: '2026-11-03' }, today), { iso: '2026-11-03' });
  assert.equal(initialDay(today).pickIso, '2026-12-24');
  assert.ok(dayIso({ day: 'pick', pickIso: '2026-12-27' }, today).error);
  assert.ok(dayIso({ day: 'pick', pickIso: '' }, today).error);
  assert.deepEqual(dayIso({ day: 'yesterday' }, '2027-01-01'), { iso: '2026-12-31' });
});

test('2.11.1: the new programme screen has Guided (beta), Preset and Custom', async () => {
  const { readFileSync } = await import('node:fs');
  const src = readFileSync(new URL('../src/screens/ProgrammeBuilderScreen.jsx', import.meta.url), 'utf8');
  const step0 = src.slice(src.indexOf('{step === 0 && ('), src.indexOf('{step === 1 && ('));
  assert.ok(step0.includes('programme-guided-beta') && step0.includes('Beta'));
  assert.ok(!step0.includes('Recommended'));
  assert.ok(!step0.includes('COLORS.accent'), 'Guided is not outlined in the accent colour');
  assert.ok(step0.includes('programme-preset-list') && step0.includes('programme-custom'));
});

test('2.11.2: run log number boxes', async () => {
  const { stepperText, holdStep, stepValue, parseTyped } = await import('../src/plan/quickLog.js');
  assert.equal(stepperText('dist', 5), '5.0');
  assert.equal(stepperText('dist', 5.25), '5.25');
  assert.equal(stepperText('time', 1800), '30:00');
  assert.equal(stepperText('time', 6000), '1:40:00');
  assert.equal(stepperText('int', 7), '7');
  assert.equal(stepValue(5, 0.1, 1, 0.1, 160), 5.1);
  assert.equal(stepValue(5.0, 0.1, -1, 0.1, 160), 4.9);
  assert.equal(stepValue(1800, 1, 1, 1, 86400), 1801);
  assert.equal(stepValue(0.1, 0.1, -1, 0.1, 160), 0.1);
  assert.equal(holdStep('time', 1, 500), 1);
  assert.equal(holdStep('time', 1, 2000), 10);
  assert.equal(holdStep('time', 1, 5000), 60);
  assert.equal(holdStep('dist', 0.1, 5000), 1);
  assert.equal(holdStep('int', 1, 9000), 1);
  // What the user types round-trips through the box text.
  assert.equal(parseTyped('time', stepperText('time', 1745)), 1745);
  assert.equal(parseTyped('dist', stepperText('dist', 12.3)), 12.3);
  // The quick log has no slider.
  const { readFileSync } = await import('node:fs');
  const src = readFileSync(new URL('../src/plan/QuickLog.jsx', import.meta.url), 'utf8');
  assert.ok(!/type="range"|<Slider/.test(src));
});

test('2.11.3: stats and the cardio log are on Home, not on the Lift home', async () => {
  const { readFileSync } = await import('node:fs');
  const read = (f) => readFileSync(new URL(f, import.meta.url), 'utf8');
  const plan = read('../src/plan/PlanHome.jsx');
  const lift = read('../src/screens/HomeScreen.jsx');
  assert.ok(plan.includes('<StatsPanel') && plan.includes('<ActivityPanel'));
  assert.ok(!lift.includes('<ActivityPanel') && !lift.includes('Week Streak'));
  assert.ok(lift.includes('lift-exercise-db'));
});

test('2.11.4: guide bar runs, no body map on Home, light outline, full-width picker rows', async () => {
  const { readFileSync } = await import('node:fs');
  const read = (f) => readFileSync(new URL(f, import.meta.url), 'utf8');
  const { guideBarRuns } = await import('../src/plan/weekTally.js');
  const day = (id, iso, km, min, done = false, type = 'easy') => ({ id, iso, type, title: 'Easy run', km, min, done, intensity: 'easy' });
  const plan = {
    startIso: '2026-12-21',
    weeks: [
      { n: 1, startIso: '2026-12-21', days: [day('a', '2026-12-22', 4, 28, true), { id: 'r', iso: '2026-12-23', type: 'rest' }, day('b', '2026-12-24', 5, 35), day('c', '2026-12-27', 7, 48, false, 'long')] },
      { n: 2, startIso: '2026-12-28', days: [day('d', '2026-12-29', 5, 35)] },
    ],
  };
  const now = guideBarRuns(plan, '2026-12-26');
  assert.equal(now.weekN, 1);
  assert.equal(now.weeks, 2);
  assert.equal(now.startsIso, null);
  assert.deepEqual(now.runs.map((r) => [r.id, r.min, r.done]), [['a', 28, true], ['b', 35, false], ['c', 48, false]]);
  const before = guideBarRuns(plan, '2026-12-10');
  assert.equal(before.startsIso, '2026-12-21');
  assert.equal(before.runs.length, 3);
  assert.equal(guideBarRuns(plan, '2027-02-01'), null);
  assert.equal(guideBarRuns(null, '2026-12-26'), null);

  const home = read('../src/plan/PlanHome.jsx');
  assert.ok(home.includes('<GuideBar') && !home.includes('<BodyCard'));
  assert.ok(read('../src/components/BodyMap.jsx').includes('THEME.theme === "light"'));
  assert.ok(/width: "100%",\s*boxSizing: "border-box",\s*gap: 10/.test(read('../src/components/ExercisePicker.jsx')));
});

test('2.11.5: no set colour from another way; an added exercise goes to the bottom', async () => {
  const { readFileSync } = await import('node:fs');
  const read = (f) => readFileSync(new URL(f, import.meta.url), 'utf8');
  const { buildLastEntry, setProgressTone } = await import('../src/lib/history.js');
  const hist = [{ date: '2026-08-19', sets: [{ weight: '30', reps: '8' }], method: 'Barbell' }];
  const machine = buildLastEntry(hist, '', 'Machine', 'overhead-press');
  assert.equal(machine.brandMismatch, true);
  const barbell = buildLastEntry(hist, '', 'Barbell', 'overhead-press');
  assert.ok(!barbell.brandMismatch);
  assert.equal(setProgressTone({ weight: '18', reps: '6' }, barbell.sets[0]), 'down');
  const card = read('../src/components/ExerciseCard.jsx');
  assert.ok(card.includes('const sameWay = last && !last.brandMismatch ? last : null;'));
  assert.ok(card.includes('warmupSets(sameWay && sameWay.weight)'));
  assert.ok(/const lastSets = sameWay && sameWay\.sets/.test(card));
  const ws = read('../src/screens/WorkoutScreen.jsx');
  assert.ok(ws.includes('setExercises((prev) => [...prev, ex]);'));
  assert.ok(!ws.includes('reorderByType'));
  assert.ok(ws.includes('lastForTone = sameWay && !sameWay.brandMismatch ? sameWay : null'));
});
