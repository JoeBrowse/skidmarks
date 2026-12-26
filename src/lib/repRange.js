/* ---------------------------------------------------------------
   REP RANGES (version 2.11)

   A programme exercise (or a free workout exercise) can have a target
   rep range, for example 8 to 12. The workout shows the range next to
   what you did last time, and a short hint:
   - all sets reached the top of the range: add a little weight;
   - a set was below the bottom: keep the weight;
   - else: try for one more rep a set.
   Stored on a programme day exercise as repLow and repHigh. For a free
   workout, the range of each exercise is kept under the key
   "rep-targets" ({ [exerciseId]: { low, high } }).
--------------------------------------------------------------- */

export const REP_TARGETS_KEY = "rep-targets";
export const REP_MIN = 1;
export const REP_MAX = 50;

const intIn = (v) => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) && n >= REP_MIN && n <= REP_MAX ? n : null;
};

/* A clean range, or null. A single number gives a range of one. */
export function normaliseRange(low, high) {
  let lo = intIn(low);
  let hi = intIn(high);
  if (lo === null && hi === null) return null;
  if (lo === null) lo = hi;
  if (hi === null) hi = lo;
  if (lo > hi) [lo, hi] = [hi, lo];
  return { low: lo, high: hi };
}

/* The range of a programme exercise: repLow and repHigh, or the older
   single "reps" target. */
export function rangeOfEntry(e) {
  if (!e) return null;
  return normaliseRange(e.repLow != null ? e.repLow : e.reps, e.repHigh != null ? e.repHigh : e.reps);
}

export function rangeText(r) {
  if (!r) return "";
  return r.low === r.high ? `${r.low} reps` : `${r.low}–${r.high} reps`;
}

/* The hint for the next session, from the last session's sets. Returns
   { kind: "add" | "keep" | "more", text } or null. */
export function rangeHint(r, lastSets) {
  if (!r) return null;
  const reps = (lastSets || []).map((s) => parseInt(s && s.reps, 10)).filter((n) => Number.isFinite(n) && n > 0);
  if (!reps.length) return null;
  if (reps.every((n) => n >= r.high)) return { kind: "add", text: `Last time every set reached ${r.high} reps. Add a little weight today.` };
  if (reps.some((n) => n < r.low)) return { kind: "keep", text: `Last time a set was below ${r.low} reps. Keep the same weight today.` };
  return { kind: "more", text: "Keep the weight. Try to do one more rep in each set." };
}

/* The one warm-up set for an exercise that is not the first for its
   muscle (version 2.11): even a warm muscle gets one set at 50% of the
   working weight. About 8 reps for a compound, 10 for an isolation. */
export function feelerSet(topWeight, type) {
  const reps = type === "compound" ? 8 : 10;
  const w = parseFloat(topWeight);
  if (!(w > 0)) return { weight: "50%", reps, placeholder: true };
  const step = w < 20 ? 0.5 : w < 60 ? 1 : 2.5;
  const weight = Math.round((w * 0.5) / step) * step;
  if (!(weight > 0)) return null;
  return { weight: String(Math.round(weight * 10) / 10), reps };
}
