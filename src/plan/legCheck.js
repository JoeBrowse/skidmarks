import { isHardActivity, activityLoadOf } from "../lib/activities.js";
import { sessionTime } from "../lib/dates.js";

/* ---------------------------------------------------------------
   LEG-DAY CHECK (version 2.10; spec v1.1 section 14)

   The week has no fixed days (version 2.9), so the app cannot keep
   heavy legs away from the long run in advance. Instead, Lift checks
   when a workout with leg work starts:
   - a long or hard run in the last 24 hours (lib/activities.js
     isHardActivity: RPE 9+ or load 450+): the legs are tired;
   - the user's answer to "a long run or a hard run in the next 2 to 3
     days?" The rules come from docs/research/concurrent-training.md:
     no heavy legs within 48 hours before a hard run or 72 hours before
     the long run.
   Information only. It cannot predict injury.
--------------------------------------------------------------- */

export const LEG_MUSCLES = new Set(["Quads", "Hamstrings", "Glutes", "Calves", "Lower Back"]);
const RUN_TYPES = new Set(["run", "treadmill", "trail"]);
const DAY_MS = 24 * 3600 * 1000;

export function hasLegWork(exercises) {
  return (exercises || []).some((e) => e && LEG_MUSCLES.has(e.muscle));
}

/* The newest long or hard run in the last 24 hours, or null. */
export function recentHardRun(activities, now = Date.now()) {
  let best = null;
  for (const a of activities || []) {
    if (!a || !RUN_TYPES.has(a.type)) continue;
    const at = sessionTime(a);
    if (at === null || at > now || now - at > DAY_MS) continue;
    if (!isHardActivity(a)) continue;
    if (!best || at > best.at) best = { at, load: activityLoadOf(a), rpe: Number(a.rpe) || null };
  }
  return best;
}

/* What the check card shows. Returns null when there is nothing to say.
   input: { exercises, activities, usesRun, now } */
export function legDayCheck({ exercises, activities, usesRun = true, now = Date.now() } = {}) {
  if (!usesRun || !hasLegWork(exercises)) return null;
  const recent = recentHardRun(activities, now);
  return {
    recent,
    recentText: recent
      ? `You did a long or hard run in the last 24 hours (training load ${recent.load}). Your legs are tired. Make the leg work lighter today: do about half your usual leg sets, and stop each set 3 reps before failure.`
      : null,
    question: "Do you plan a long run in the next 3 days, or a hard run in the next 2 days?",
    yesText: "Then keep the legs light today: about half your usual leg sets, and stop each set 3 reps before failure. Heavy leg work makes the run harder, and the run makes leg recovery slower. You can also do the leg work after the run.",
  };
}
