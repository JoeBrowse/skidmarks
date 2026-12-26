import * as engine from "../run/engine.js";
import { usesLift, normaliseUse } from "./weekSetup.js";

/* ---------------------------------------------------------------
   RUN START (version 2.9; spec v1.1 section 13)

   The optional running guide. After "Your week" the user gives:
     - a recent run: distance, time and effort (RPE 1 to 10), or "I do
       not run yet";
     - about how far they run in a week now (the app suggests a value);
     - what they train for (no race, or a 5K to a marathon).
   The engine then builds the plan as before, with all its safety rules.
   The app shows the result once, as a rough weekly build-up and a
   suggested week layout. The Run page does not give daily orders.

   Pure functions: the screen is RunStart.jsx.
--------------------------------------------------------------- */

export const START_GOALS = [
  { id: "keepfit", label: "Just run", detail: "No race. The distance builds up slowly, then holds." },
  { id: "runwalk", label: "Run/walk to 5K", detail: "For new runners. The walk breaks get shorter." },
  { id: "5k", label: "5K" },
  { id: "10k", label: "10K" },
  { id: "half", label: "Half marathon" },
  { id: "marathon", label: "Marathon" },
];

// A result counts as a fitness test only at a hard effort. An easy run
// says little about race pace, so the plan then uses effort words.
export const HARD_EFFORT_RPE = 7;

export function effortWord(rpe) {
  const r = Math.round(Number(rpe) || 0);
  if (r <= 2) return "Very easy";
  if (r <= 4) return "Easy";
  if (r <= 6) return "Steady";
  if (r <= 8) return "Hard";
  return "All out";
}

/* A first guess at the distance a week: the recent run × runs a week. */
export function estimateWeeklyKm(distKm, runsPerWeek) {
  const d = Number(distKm) || 0;
  const n = Math.max(1, Math.round(Number(runsPerWeek) || 1));
  return Math.round(d * n);
}

export function experienceFrom({ runsNow, weeklyKm }) {
  if (!runsNow) return "new";
  const w = Number(weeklyKm) || 0;
  if (w < 15) return "new";
  if (w <= 40) return "some";
  return "experienced";
}

/* Checks a recent run. Returns { ok, error, score }. score is null when
   the effort was not hard enough to count as a fitness test. */
export function readRecentRun({ distKm, timeSec, rpe }) {
  const d = Number(distKm);
  const t = Number(timeSec);
  if (!(d > 0) || !(t > 0)) return { ok: false, error: "Give the distance and the time.", score: null };
  const pace = t / d;
  if (pace < 150 || pace > 1200) return { ok: false, error: "This pace is not possible. Check the distance and the time.", score: null };
  if (Number(rpe) < HARD_EFFORT_RPE) return { ok: true, error: "", score: null };
  const check = engine.checkResult(d, t);
  if (!check.ok) return { ok: true, error: "", score: null };
  return { ok: true, error: "", score: engine.fitnessScore(d, t) };
}

/* The run profile that the plan reads. `prev` is the old profile: keys
   that this flow does not own stay. */
export function runStartProfile(input, prev = {}, master = {}) {
  const i = input || {};
  const p = prev || {};
  const m = master || {};
  const runsNow = !!i.runsNow;
  const goal = START_GOALS.some((g) => g.id === i.goal) ? i.goal : runsNow ? "keepfit" : "runwalk";
  const G = engine.GOALS[goal];
  const weeklyKm = runsNow ? Math.max(0, Math.round(Number(i.weeklyKm) || 0)) : 0;
  const experience = experienceFrom({ runsNow, weeklyKm });
  const recent = runsNow ? readRecentRun(i) : { ok: false, score: null };
  const use = m.use === "lift" ? "both" : normaliseUse(m.use) || normaliseUse(p.use) || "run";
  return {
    ...p,
    use,
    level: !runsNow ? "new" : experience === "experienced" ? "racer" : "some",
    goal,
    raceDate: G && !G.noDate && i.raceDate ? i.raceDate : null,
    goalTimeSec: G && !G.noDate ? p.goalTimeSec || null : null,
    runDays: Array.isArray(m.runDays) ? m.runDays : p.runDays,
    longRunDay: Number.isInteger(m.longRunDay) ? m.longRunDay : p.longRunDay,
    experience,
    units: i.units === "mi" ? "mi" : "km",
    coachBy: p.coachBy === "pace" ? "pace" : "feel",
    score: recent.score,
    currentWeeklyKm: weeklyKm,
    weeklyKmTyped: true,
    usualLongRunKm: null,
    usualLongRunTyped: false,
    fitnessSource: runsNow ? "result" : "new",
    useHistory: false,
    resultKm: runsNow ? Number(i.distKm) || null : null,
    resultSec: runsNow ? Number(i.timeSec) || null : null,
    recentRun: runsNow ? { km: Number(i.distKm) || null, sec: Number(i.timeSec) || null, rpe: Math.round(Number(i.rpe) || 0) || null } : null,
    usesLift: usesLift(use),
    consentAt: i.consent ? p.consentAt || new Date().toISOString() : null,
    onboarded: true,
  };
}

const FASTER = new Set(["tempo", "cruise", "intervals", "reps", "hills", "fartlek", "racepace", "sharpener", "timetrial"]);
const round1 = (n) => Math.round(n * 10) / 10;

/* A week as plain parts: easy runs, faster runs, the long run. No days. */
export function weekLayout(week) {
  const runs = (week && week.days ? week.days : []).filter(engine.isRun);
  const parts = { easy: [], faster: [], long: [], runwalk: [] };
  for (const d of runs) {
    if (d.type === "long" || d.type === "longfinish") parts.long.push(d.km);
    else if (d.type === "runwalk") parts.runwalk.push(d.km);
    else if (FASTER.has(d.type)) parts.faster.push(d.km);
    else parts.easy.push(d.km);
  }
  const lines = [];
  const kmText = (list) => {
    const lo = Math.min(...list);
    const hi = Math.max(...list);
    return Math.abs(hi - lo) < 0.5 ? `about ${round1(lo)} km` : `${round1(lo)} to ${round1(hi)} km`;
  };
  if (parts.runwalk.length) lines.push({ kind: "runwalk", count: parts.runwalk.length, text: `${parts.runwalk.length} run/walk ${parts.runwalk.length === 1 ? "session" : "sessions"}, ${kmText(parts.runwalk)}` });
  if (parts.easy.length) lines.push({ kind: "easy", count: parts.easy.length, text: `${parts.easy.length} easy ${parts.easy.length === 1 ? "run" : "runs"}, ${kmText(parts.easy)}` });
  if (parts.faster.length) lines.push({ kind: "faster", count: parts.faster.length, text: `${parts.faster.length} faster ${parts.faster.length === 1 ? "run" : "runs"} (for example hills or tempo), ${kmText(parts.faster)}` });
  if (parts.long.length) lines.push({ kind: "long", count: parts.long.length, text: `1 longer run, ${kmText(parts.long)}` });
  return lines;
}

/* The rough build-up of a plan, for one summary card. */
export function buildUpSummary(plan) {
  if (!plan || !Array.isArray(plan.weeks) || !plan.weeks.length) return null;
  const weeks = plan.weeks;
  const kms = weeks.map((w) => Number(w.km) || 0);
  // The race week holds the race itself: it is not a training week.
  const isRace = (w) => w.kind === "race" || (w.days || []).some((d) => d.type === "race");
  const training = weeks.filter((w) => !isRace(w));
  const pool = training.length ? training : weeks;
  const top = pool.reduce((m, w) => ((Number(w.km) || 0) > (Number(m.km) || 0) ? w : m), pool[0]);
  const peakKm = Number.isFinite(plan.peakKm) && plan.peakKm > 0 ? plan.peakKm : Number(top.km) || 0;
  const peakWeek = Number.isInteger(plan.peakWeek) ? plan.peakWeek : weeks.indexOf(top) + 1;
  const startKm = kms[0];
  const perWeekKm = peakWeek > 1 ? round1((peakKm - startKm) / (peakWeek - 1)) : 0;
  const raceWeek = weeks.find(isRace);
  const virtual = (plan.races || []).some((r) => r.iso === plan.raceIso && r.virtual);
  return {
    weeks: weeks.length,
    startKm: round1(startKm),
    peakKm: round1(peakKm),
    peakWeek,
    perWeekKm,
    startLongKm: round1(Number(weeks[0].longKm) || 0),
    peakLongKm: round1(Math.max(...pool.map((w) => Number(w.longKm) || 0))),
    cutbacks: weeks.filter((w) => w.cutback).length,
    raceIso: plan.raceIso || null,
    raceLabel: virtual ? "Goal day" : "Race",
    goalName: plan.goalName,
    bars: kms.map(round1),
    raceBar: raceWeek ? weeks.indexOf(raceWeek) : -1,
    layout: weekLayout(weeks[0]),
  };
}
