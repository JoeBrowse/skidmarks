// Plan home, design 5 (version 2.5): readiness areas, the coach message, what comes next.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readinessGroups, readinessLines, coachMessage, upcoming, listWords } from '../src/plan/coach.js';
import { buildPlan } from '../src/run/engine.js';

const HOUR = 3600 * 1000;
const ago = (h) => Date.now() - h * HOUR;
// A hard leg session 2 hours ago (legs red) and a hard pull session 40 hours ago.
const DATES = {
  Quads: { primary: ago(2), primaryHard: true },
  Hamstrings: { primary: ago(2), primaryHard: true },
  Back: { primary: ago(40), primaryHard: true },
};

test('readinessGroups: each area takes the worst stage of its muscles', () => {
  const g = readinessGroups(DATES);
  const legs = g.areas.find((a) => a.id === 'legs');
  assert.equal(legs.stage, 'red');
  assert.ok(legs.hours > 24);
  assert.ok(g.red.includes('Legs'));
  assert.ok(g.green.includes('Chest'));
  assert.equal(g.stages.Quads, 'red');
  assert.equal(readinessGroups({}).red.length, 0);
  assert.deepEqual(readinessLines(readinessGroups({})), [{ stage: 'green', label: 'Everything', text: 'ready' }]);
  assert.equal(listWords(['Back', 'Arms']), 'Back and Arms');
  assert.equal(listWords(['Legs', 'Back', 'Arms']), 'Legs, Back and Arms');
});

const today = '2026-11-29'; // a Sunday
const plan = buildPlan({ goal: 'half', runDays: [2, 4, 6], longRunDay: 6, gymDays: [{ day: 1, type: 'legs', intensity: 'heavy', name: 'Legs' }, { day: 3, type: 'upper', intensity: 'heavy', name: 'Push' }, { day: 5, type: 'upper', intensity: 'heavy', name: 'Pull' }], experience: 'some', currentWeeklyKm: 20, score: 38, today });
const label = (g) => g.name || g.type;

test('rest day before the plan starts: the start date, the legs, and the next session', () => {
  const items = upcoming(plan, null, today, 2);
  assert.equal(items[0].kind, 'gym');
  assert.equal(items[0].gym.name, 'Legs');
  assert.equal(items[1].kind, 'run');
  const m = coachMessage({ info: { run: null, gym: null }, plan, today, groups: readinessGroups(DATES), next: items[0], label });
  assert.equal(m.headline, 'Rest today');
  assert.ok(m.lines.some((l) => /Your plan starts on/.test(l)));
  assert.ok(m.lines.includes('Your legs are still recovering.'));
  assert.ok(m.lines.includes('Next: Legs on Monday.'));
});

test('a leg day with legs not recovered says so; an upper day says the muscles are ready', () => {
  const groups = readinessGroups(DATES);
  const legs = coachMessage({ info: { gym: { type: 'legs', name: 'Legs' } }, plan, today, groups, label });
  assert.equal(legs.headline, 'Gym today: Legs');
  assert.match(legs.lines[0], /legs are not fully recovered/);
  const push = coachMessage({ info: { gym: { type: 'upper', name: 'Push' } }, plan, today, groups, label });
  assert.equal(push.lines[0], 'The muscles for this session are ready.');
});

test('a run day and a finished day', () => {
  const run = coachMessage({ info: { run: { title: 'Easy run', effortText: 'Easy: slow enough to talk.', type: 'easy' } }, plan, today, groups: readinessGroups({}), label });
  assert.equal(run.headline, 'Run today');
  assert.equal(run.lines[0], 'Easy run. Easy: slow enough to talk.');
  assert.equal(run.lines.length, 1);
  const done = coachMessage({ info: { run: { title: 'Easy run', done: { at: 1 } } }, plan, today, groups: readinessGroups({}), label });
  assert.equal(done.headline, 'Done for today');
});

test('upcoming without a plan reads the master week', () => {
  const items = upcoming(null, { gymDays: [{ day: 3, type: 'upper', name: 'Push' }] }, today, 2);
  assert.deepEqual(items.map((i) => [i.iso, i.gym.name]), [['2026-12-02', 'Push']]);
});

test('every message sentence is short and plain', () => {
  const groups = readinessGroups(DATES);
  const msgs = [
    coachMessage({ info: {}, plan, today, groups, next: upcoming(plan, null, today, 1)[0], label }),
    coachMessage({ info: { gym: { type: 'full', name: 'Full body' } }, plan, today, groups, label }),
    coachMessage({ info: { run: { title: 'Long run', effortText: 'Easy all the way.', type: 'long' } }, plan, today, groups, label }),
  ];
  for (const m of msgs) for (const l of m.lines) for (const s of l.split(/(?<=\.)\s+/)) assert.ok(s.split(/\s+/).length <= 20, s);
});
