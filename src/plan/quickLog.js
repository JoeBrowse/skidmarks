import { activityLoadOf, isHardActivity, isLightActivity } from "../lib/activities.js";
import { recoveryHoursFor } from "../lib/recovery.js";
import { PACE_LIMITS } from "../runui/logRun.js";

/* Pure helpers for the quick run log (QuickLog.jsx, version 2.9). */

const MI = 1.609344;

/* A pure check for the quick log. Returns { ok, error, km, sec }. */
export function quickRunCheck({ dist, sec, units = "km" }) {
  const km = units === "mi" ? Number(dist) * MI : Number(dist);
  const s = Number(sec);
  if (!(km > 0) || !(s > 0)) return { ok: false, error: "Set the distance and the time." };
  const pace = s / km;
  if (pace < PACE_LIMITS.fastSecPerKm || pace > PACE_LIMITS.slowSecPerKm) return { ok: false, error: "This pace is not possible for a run. Check the distance and the time." };
  return { ok: true, error: "", km: Math.round(km * 1000) / 1000, sec: Math.round(s) };
}

/* The text after a save: the load and what it means for the legs. */
export function quickRunResult(record) {
  const load = activityLoadOf(record);
  const hard = isHardActivity(record);
  const light = !hard && isLightActivity(record);
  const mins = Math.round((Number(record.minutes) || 0) + (Number(record.seconds) || 0) / 60);
  // The thighs take longest of the leg muscles in the recovery table.
  const hours = Math.round(recoveryHoursFor("Quads", !light, hard));
  const word = hard ? "Hard" : light ? "Light" : "Normal";
  return {
    load,
    hard,
    light,
    hours,
    text: `Training load ${load} (effort ${record.rpe} × ${mins} min). ${word} work for your legs. They need about ${hours} hours. This is information only.`,
  };
}
