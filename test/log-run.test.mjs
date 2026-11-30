// Log a run (version 2.6): typed stats and an imported file become a summary draft.
import test from 'node:test';
import assert from 'node:assert/strict';
import { typedDraft, fileDraft, typedStart } from '../src/runui/logRun.js';
import { readOneActivity, setDOMParser } from '../src/shared/import/index.js';
import { JSDOM } from 'jsdom';

setDOMParser(new JSDOM('').window.DOMParser);
const workout = { id: 'w1', type: 'easy', title: 'Easy run', iso: '2026-12-01' };

test('typed stats: time and distance make a draft with the plan day', () => {
  const r = typedDraft({ iso: '2026-12-01', durationSec: 1950, distance: '5', units: 'km', workout, planIso: '2026-12-01', now: new Date(2026, 11, 3, 9) });
  assert.ok(r.draft);
  assert.equal(r.draft.km, 5);
  assert.equal(r.draft.durationSec, 1950);
  assert.equal(r.draft.planIso, '2026-12-01');
  assert.equal(r.draft.workoutTitle, 'Easy run');
  assert.equal(r.draft.recordedWith, 'typed');
  assert.equal(new Date(r.draft.startedAt).getHours(), 12, 'an earlier day starts at midday');
  const mi = typedDraft({ durationSec: 1950, distance: 3.1, units: 'mi' });
  assert.ok(Math.abs(mi.draft.km - 4.989) < 0.01);
  assert.equal(mi.draft.mode, 'free');
});

test('typed stats: missing or impossible values give an error', () => {
  assert.match(typedDraft({ durationSec: null, distance: 5 }).error, /time/);
  assert.match(typedDraft({ durationSec: 1800, distance: '' }).error, /distance/);
  assert.match(typedDraft({ durationSec: 60, distance: 10 }).error, /not possible/);
  assert.match(typedDraft({ durationSec: 36000, distance: 1 }).error, /not possible/);
});

test('typedStart: today keeps the time now', () => {
  const now = new Date(2026, 11, 3, 18, 30);
  assert.equal(typedStart('2026-12-03', now), now.toISOString());
});

const GPX = `<?xml version="1.0"?><gpx version="1.1" creator="test" xmlns="http://www.topografix.com/GPX/1/1"><trk><name>Morning run</name><type>running</type><trkseg>
<trkpt lat="51.5000" lon="-0.1000"><time>2026-12-01T07:00:00Z</time></trkpt>
<trkpt lat="51.5045" lon="-0.1000"><time>2026-12-01T07:03:00Z</time></trkpt>
<trkpt lat="51.5090" lon="-0.1000"><time>2026-12-01T07:06:00Z</time></trkpt>
</trkseg></trk></gpx>`;

test('an imported GPX file becomes a run draft for the planned day, not saved', async () => {
  const a = await readOneActivity({ name: 'run.gpx', bytes: new TextEncoder().encode(GPX) });
  assert.equal(a.durationSec, 360);
  assert.ok(a.km > 0.9 && a.km < 1.1, `km ${a.km}`);
  const r = fileDraft(a, { workout, planIso: '2026-12-01' });
  assert.ok(r.draft, r.error);
  assert.equal(r.draft.type, 'run');
  assert.equal(r.draft.planIso, '2026-12-01');
  assert.equal(r.draft.recordedWith, 'file');
});

test('a bike ride or an unreadable file is refused with a reason', async () => {
  assert.match(fileDraft({ type: 'cycle', durationSec: 3600 }).error, /not a run/);
  await assert.rejects(() => readOneActivity({ name: 'notes.txt', bytes: new TextEncoder().encode('hello') }), /not a FIT, GPX or TCX/);
});
