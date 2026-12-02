// Version 2.7: a fluid week. Do a missed run today, move or skip a gym session,
// and "I feel really tired" offers a skip when nothing changes.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../src/run/engine.js';
import { verdicts } from './engine-helpers.mjs';

const MON = '2026-11-30', TUE = '2026-12-01', WED = '2026-12-02', THU = '2026-12-03', FRI = '2026-12-04', SAT = '2026-12-05';
const plan = E.buildPlan({ goal: 'half', runDays: [2, 4, 6], longRunDay: 6, gymDays: [{ day: 1, type: 'legs', intensity: 'heavy', name: 'Legs' }, { day: 3, type: 'upper', intensity: 'heavy', name: 'Push' }, { day: 5, type: 'upper', intensity: 'heavy', name: 'Pull' }], experience: 'some', currentWeeklyKm: 20, score: 38, today: MON });
const day = (p, iso) => E.allDays(p).find((d) => d.iso === iso);
const safe = (p) => p.safety.every((s) => s.ok) && Object.values(verdicts(p)).every((f) => !f.length);

test('the owner\'s case: Tuesday\'s run missed, done on Wednesday instead of the gym', () => {
  const r = E.adapt(plan, { type: 'catchUp', fromIso: TUE, toIso: WED, activityId: 'a1' }, { today: WED });
  assert.ok(!r.refused, r.reason);
  assert.ok(E.isRun(day(r.plan, WED)));
  assert.equal(day(r.plan, WED).done.activityId, 'a1');
  assert.equal(day(r.plan, WED).gym.name, 'Push', 'the gym session stays on its date');
  assert.equal(day(r.plan, TUE).type, 'rest');
  assert.match(day(r.plan, TUE).adjusted, /Moved to/);
  assert.ok(safe(r.plan));
  assert.match(r.message, /counts as the run from/);
  // and then the Push session moves to Thursday, or is skipped
  const m = E.adapt(r.plan, { type: 'moveGym', fromIso: WED, toIso: THU }, { today: WED });
  assert.ok(!m.refused, m.reason);
  assert.equal(day(m.plan, THU).gym.name, 'Push');
  assert.equal(day(m.plan, WED).gym, null);
  assert.ok(safe(m.plan));
  const s = E.adapt(r.plan, { type: 'skipGym', iso: WED }, { today: WED });
  assert.equal(day(s.plan, WED).gym.advice, 'rest');
});

test('catchUp refusals: today already has a run, an old run, a done run', () => {
  assert.match(E.adapt(plan, { type: 'catchUp', fromIso: TUE, toIso: THU }, { today: THU }).reason, /already on that day/);
  assert.match(E.adapt(plan, { type: 'catchUp', fromIso: TUE, toIso: '2026-12-07' }, { today: '2026-12-07' }).reason, /last 3 days/);
  const done = E.adapt(plan, { type: 'catchUp', fromIso: TUE, toIso: WED, activityId: 'x' }, { today: WED }).plan;
  assert.match(E.adapt(done, { type: 'catchUp', fromIso: TUE, toIso: WED }, { today: WED }).reason, /no missed run/);
});

test('a hard run that takes the place of an easy one makes the next hard run easy', () => {
  const r = E.adapt(plan, { type: 'catchUp', fromIso: TUE, toIso: WED, activityId: 'a1', intensity: 'hard' }, { today: WED });
  const thu = day(r.plan, THU);
  assert.ok(!E.isHardRun(thu), `Thursday is ${thu.type}`);
  assert.ok(safe(r.plan));
});

test('moveGym refusals and heavy legs near the long run', () => {
  assert.match(E.adapt(plan, { type: 'moveGym', fromIso: WED, toIso: MON }, { today: TUE }).reason, /past day/);
  assert.match(E.adapt(plan, { type: 'moveGym', fromIso: MON, toIso: FRI }, { today: MON }).reason, /already has a gym session/);
  const noPull = E.adapt(plan, { type: 'skipGym', iso: FRI }, { today: MON }).plan;
  const legs = E.adapt(noPull, { type: 'moveGym', fromIso: MON, toIso: FRI }, { today: MON });
  if (!legs.refused) {
    assert.notEqual(day(legs.plan, FRI).gym.advice, 'normal', 'heavy legs the day before the long run are light');
    assert.ok(safe(legs.plan));
  }
  assert.match(E.adapt(plan, { type: 'skipGym', iso: TUE }, { today: MON }).reason, /no gym session/);
});

test('"I feel really tired" on an easy day offers to skip today', () => {
  const t = E.adapt(plan, { type: 'tired' }, { today: MON });
  if (!t.changes.length) {
    assert.deepEqual(t.offers, ['skip-today']);
    assert.match(t.message, /skip today/);
  }
  const easy = E.adapt(plan, { type: 'tired' }, { today: SAT });
  assert.ok(Array.isArray(easy.offers));
});
