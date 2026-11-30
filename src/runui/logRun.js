/* ---------------------------------------------------------------
   LOG A RUN (version 2.6): pure helpers for the run:log screen.

   Three ways to log a planned run (or a run with no plan):
   1. Record it in the app (the recorder, with voice cues).
   2. Import the file from your watch app or Strava (FIT, GPX or TCX).
   3. Type the time and the distance.
   Ways 2 and 3 make a draft for the run summary (run:summary). There the
   user adds the effort (RPE), the feel, the shoes and a note, and saves.
   The summary marks the plan day as done.
--------------------------------------------------------------- */

import { isRunType } from "../plan/unplanned.js";

const KM_PER_MI = 1.609344;
// A pace outside this range is almost always a typing error.
export const PACE_LIMITS = { fastSecPerKm: 150, slowSecPerKm: 1200 };

const pad = (n) => String(n).padStart(2, "0");

/* The start time for a typed run: now when the day is today, else midday. */
export function typedStart(iso, now = new Date()) {
  const today = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  const [y, m, d] = String(iso || today).split("-").map(Number);
  const at = iso && iso !== today ? new Date(y, m - 1, d, 12, 0, 0) : new Date(now.getTime());
  return at.toISOString();
}

/* The planned-run fields that every draft carries. */
function planFields(workout, planIso) {
  return {
    mode: workout ? "plan" : "free",
    planIso: planIso || null,
    workoutId: workout && workout.id ? workout.id : null,
    workoutType: workout ? workout.type || null : null,
    workoutTitle: workout ? workout.title || null : null,
  };
}

/* Typed stats to a summary draft. Returns { draft } or { error }.
   input: { iso, durationSec, distance, units: 'km'|'mi', workout, planIso, now } */
export function typedDraft({ iso, durationSec, distance, units = "km", workout = null, planIso = null, now = new Date() } = {}) {
  const sec = Math.round(Number(durationSec));
  const dist = Number(distance);
  if (!Number.isFinite(sec) || sec <= 0) return { error: "Type the time of the run, for example 32:30 or 1:05:00." };
  if (!Number.isFinite(dist) || dist <= 0) return { error: "Type the distance of the run." };
  const km = units === "mi" ? dist * KM_PER_MI : dist;
  const pace = sec / km;
  if (pace < PACE_LIMITS.fastSecPerKm || pace > PACE_LIMITS.slowSecPerKm) return { error: "The time and the distance give a pace that is not possible for a run. Check both values." };
  return {
    draft: {
      type: "run",
      startedAt: typedStart(iso, now),
      durationSec: sec,
      km: Math.round(km * 1000) / 1000,
      splits: [],
      splitUnit: units,
      laps: [],
      origin: "typed",
      recordedWith: "typed",
      ...planFields(workout, planIso),
    },
  };
}

/* An activity from an imported file (import/index.js readOneActivity) to a summary draft.
   Returns { draft } or { error } (for example a bike ride). */
export function fileDraft(activity, { workout = null, planIso = null } = {}) {
  const a = activity || {};
  if (!isRunType(a.type)) return { error: `This file holds a ${a.type || "different"} activity, not a run. Choose the file of your run.` };
  if (!(Number(a.durationSec) > 0)) return { error: "The file has no time for the run." };
  return {
    draft: {
      ...a,
      type: a.type === "treadmill" ? "treadmill" : "run",
      splits: Array.isArray(a.splits) ? a.splits : [],
      laps: Array.isArray(a.laps) ? a.laps : [],
      recordedWith: "file",
      ...planFields(workout, planIso),
    },
  };
}
