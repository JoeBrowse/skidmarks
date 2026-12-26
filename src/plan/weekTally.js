import * as engine from "../run/engine.js";
import { liftPerWeekOf } from "./weekSetup.js";

/* ---------------------------------------------------------------
   THIS WEEK (version 2.9; spec v1.1 section 13)

   The week is counts, not fixed days. The user trains on any day.
   - weekTally(): runs, lifts and distance this week (Monday to Sunday)
     against the user's targets from "Your week" and the guide.
   - guideRunFor(): which run of the guide a logged run counts as. Any
     run in the week counts: first the run of that day, then the
     nearest run of the week that is not done.

   Pure functions. The values are information only.
--------------------------------------------------------------- */

const isRunAct = (a) => a && (a.type === "run" || a.type === "treadmill" || a.type === "trail");
const isLiftAct = (a) => a && a.source === "lift";

export function weekBounds(today) {
  const start = engine.mondayOf(today);
  return { start, end: engine.addDays(start, 6) };
}

/* acts: listActivities() items ({ date, type, km, source }).
   Returns { start, end, runs, runTarget, lifts, liftTarget, km, guideKm, longKm }. */
export function weekTally({ acts = [], today, master = {}, plan = null }) {
  const { start, end } = weekBounds(today);
  const inWeek = (acts || []).filter((a) => a && a.date >= start && a.date <= end);
  const runs = inWeek.filter(isRunAct);
  const liftDates = new Set(inWeek.filter(isLiftAct).map((a) => a.date));
  const m = master || {};
  const runTarget = Number(m.runPerWeek) > 0 ? Number(m.runPerWeek) : Array.isArray(m.runDays) ? m.runDays.length : 0;
  const liftTarget = m.use === "run" ? 0 : Math.round(liftPerWeekOf({ liftPerWeek: m.liftPerWeek != null ? m.liftPerWeek : Array.isArray(m.gymDays) ? m.gymDays.length : 0, rolling: m.liftRolling }));
  const week = plan ? engine.weekOf(plan, today) : null;
  return {
    start,
    end,
    runs: runs.length,
    runTarget,
    lifts: liftDates.size,
    liftTarget,
    km: Math.round(runs.reduce((s, a) => s + (Number(a.km) || 0), 0) * 10) / 10,
    guideKm: week ? Math.round((week.km || 0) * 10) / 10 : null,
    hasGuide: !!plan,
    guideStartIso: plan && plan.startIso > today ? plan.startIso : null,
    longKm: week ? Math.round((week.longKm || 0) * 10) / 10 : null,
  };
}

/* The guide run that a run on `iso` counts as, or null. */
export function guideRunFor(plan, iso) {
  if (!plan) return null;
  const week = engine.weekOf(plan, iso);
  if (!week) return null;
  const open = week.days.filter((d) => engine.isRun(d) && !d.done);
  if (!open.length) return null;
  const same = open.find((d) => d.iso === iso);
  if (same) return same;
  const dist = (d) => Math.abs(Date.parse(d.iso) - Date.parse(iso));
  // Prefer an easy run: a logged run does not "use up" the long run unless it is the only one left.
  const easyFirst = [...open].sort((a, b) => (a.intensity === "long") - (b.intensity === "long") || dist(a) - dist(b));
  return easyFirst[0];
}

/* ---------------------------------------------------------------
   GUIDE BAR (version 2.11.4)

   The runs of the guide for the week of `today`, for the bar on Home.
   The guide has no fixed weekdays, so the bar shows the runs in order,
   with no dates. Before the guide starts, it shows week 1 and the
   start date. After the last week, it returns null.
   Returns { weekN, weeks, startsIso, runs: [{ id, iso, title, type,
   km, min, done, effortText }] } or null.
--------------------------------------------------------------- */
export function guideBarRuns(plan, today) {
  if (!plan || !Array.isArray(plan.weeks) || !plan.weeks.length) return null;
  let week = engine.weekOf(plan, today);
  let startsIso = null;
  if (!week && plan.weeks[0].startIso > today) {
    week = plan.weeks[0];
    startsIso = plan.startIso || week.startIso;
  }
  if (!week) return null;
  const runs = (week.days || [])
    .filter(engine.isRun)
    .map((d) => ({ id: d.id, iso: d.iso, title: d.title || "Run", type: d.type, km: Number(d.km) || 0, min: Number(d.min) || 0, done: !!d.done, effortText: d.effortText || "" }));
  if (!runs.length) return null;
  return { weekN: week.n || plan.weeks.indexOf(week) + 1, weeks: plan.weeks.length, startsIso, runs };
}
