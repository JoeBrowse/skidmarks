import { activityLoadOf, isHardActivity, isLightActivity } from "../lib/activities.js";
import { recoveryHoursFor } from "../lib/recovery.js";
import { PACE_LIMITS } from "../runui/logRun.js";
import { addDays } from "../run/engine/util.js";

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
  const range = recoveryRange(hours);
  return {
    load,
    hard,
    light,
    hours,
    range,
    text: `Training load ${load} (effort ${record.rpe} × ${mins} min). ${word} work for your legs. They need ${range} to recover. This is information only.`,
  };
}

/* Version 2.10: recovery as a range of days, not an exact number of
   hours. The recovery table is a rough guide, so an exact hour count
   promises too much. */
export function recoveryRange(hours) {
  const h = Number(hours) || 0;
  if (h <= 30) return "about 1 day";
  if (h <= 42) return "1 to 2 days";
  if (h <= 60) return "about 2 days";
  if (h <= 78) return "2 to 3 days";
  return "3 to 4 days";
}

/* Version 2.10: fine control for the sliders. One tap on − or + moves
   the value by one step. The result stays in [min, max]. */
export function stepValue(value, step, dir, min, max) {
  const v = Number(value) + (dir < 0 ? -1 : 1) * Number(step);
  const d = String(step).includes(".") ? String(step).split(".")[1].length : 0;
  const r = Number(v.toFixed(d));
  return Math.min(max, Math.max(min, r));
}

/* Version 2.10: a value that the user types. Returns a number, or null
   when the text is not a value of this kind.
   kind "dist": "5", "5.2" or "5,2".
   kind "time": "45" (minutes), "25:30" (min:sec) or "1:05:30" (h:min:sec). Returns seconds.
   kind "int": a whole number. */
export function parseTyped(kind, text) {
  const t = String(text == null ? "" : text).trim().replace(",", ".");
  if (!t) return null;
  if (kind === "time") {
    if (!/^\d+(:\d{1,2}){0,2}$/.test(t)) return null;
    const p = t.split(":").map(Number);
    if (p.slice(1).some((n) => n > 59)) return null;
    const sec = p.length === 1 ? p[0] * 60 : p.length === 2 ? p[0] * 60 + p[1] : p[0] * 3600 + p[1] * 60 + p[2];
    return sec > 0 ? sec : null;
  }
  if (!/^\d+(\.\d+)?$/.test(t)) return null;
  const n = Number(t);
  if (kind === "int") return Number.isInteger(n) ? n : null;
  return n;
}

/* The day of a logged run (version 2.11.1): Today, Yesterday or Choose date.
   value: { day: "today" | "yesterday" | "pick", pickIso }. */
export const DAY_CHOICES = [
  { id: "today", label: "Today" },
  { id: "yesterday", label: "Yesterday" },
  { id: "pick", label: "Choose date" },
];

export function initialDay(today) {
  return { day: "today", pickIso: addDays(today, -2) };
}

/* The date of the choice, or { error }. */
export function dayIso(value, today) {
  const v = value || {};
  const iso = v.day === "yesterday" ? addDays(today, -1) : v.day === "pick" ? v.pickIso : today;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso || "")) return { error: "Choose a date." };
  if (iso > today) return { error: "The date cannot be in the future." };
  return { iso };
}

/* Version 2.11.2: number boxes with − and + (no sliders) in the run log.
   stepperText: the text in the box for a value.
   holdStep: the step while a button is held down. The step gets bigger
   after 1.5 s and after 4 s, so a large change does not take long. */
export function stepperText(kind, v) {
  const n = Number(v);
  if (!Number.isFinite(n)) return "";
  if (kind === "time") {
    const r = Math.round(n);
    const h = Math.floor(r / 3600), m = Math.floor((r % 3600) / 60), s = r % 60;
    return h ? `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}` : `${m}:${String(s).padStart(2, "0")}`;
  }
  if (kind === "int") return String(Math.round(n));
  const c = Math.round(n * 100);
  return c % 10 === 0 ? (c / 100).toFixed(1) : (c / 100).toFixed(2);
}

export function holdStep(kind, step, heldMs) {
  const s = Number(step);
  if (kind === "time") return heldMs >= 4000 ? Math.max(s, 60) : heldMs >= 1500 ? Math.max(s, 10) : s;
  if (kind === "dist") return heldMs >= 4000 ? Math.max(s, 1) : s;
  return s;
}
