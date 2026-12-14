import * as engine from "../run/engine.js";
import { normaliseActivity } from "../shared/store.js";
import { wasSelfTimed, PPL_GROUP } from "../lib/stats.js";
import { estimateOneRM } from "../lib/progression.js";
import { sessionMinutes } from "../lib/load.js";
import { dateStrOf, MONTH_NAMES } from "../lib/dates.js";

/* ---------------------------------------------------------------
   SKID MARKS WRAPPED

   A look back at the year to date. All of it comes from data on the
   phone: the lift log, the activity store and the plan. Nothing goes
   to the network.

   computeWrapped() makes the numbers. wrappedCards() turns them into
   the story cards. Both are pure, so the tests can check them.

   Rules:
   - A card shows only when it has enough data. A card with one run
     in it says nothing.
   - Comparisons use round, public numbers. Each one says "about".
   - No fitness score, form or zone here. Simple mode stays simple.
--------------------------------------------------------------- */

const LB_TO_KG = 0.45359237;
const LEG_MUSCLES = new Set(["Quads", "Hamstrings", "Glutes", "Calves"]);
const WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const MONTHS_LONG = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

// Heavy things, lightest first (kg, rounded public figures).
export const HEAVY_THINGS = [
  { kg: 1000, one: "small car", many: "small cars" },
  { kg: 6000, one: "African elephant", many: "African elephants" },
  { kg: 12000, one: "double-decker bus", many: "double-decker buses" },
  { kg: 150000, one: "blue whale", many: "blue whales" },
  { kg: 400000, one: "International Space Station", many: "International Space Stations" },
];

// Distances, shortest first (km, rounded public figures).
export const FAR_PLACES = [
  { km: 5, text: "a parkrun" },
  { km: 42.2, text: "a marathon" },
  { km: 340, text: "London to Paris" },
  { km: 1400, text: "Land's End to John o' Groats" },
  { km: 4500, text: "the width of the USA" },
  { km: 40075, text: "the distance around the Earth" },
];

export function isRunType(type) {
  return /run|treadmill|trail|jog/i.test(String(type || ""));
}

function weekMonday(iso) {
  const d = new Date(`${iso}T12:00:00`);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return dateStrOf(d);
}

function weekdayIndex(iso) {
  return (new Date(`${iso}T12:00:00`).getDay() + 6) % 7;
}

function topEntry(obj) {
  const e = Object.entries(obj).sort((a, b) => b[1] - a[1])[0];
  return e ? { key: e[0], value: e[1] } : null;
}

// Biggest object that the weight covers at least once.
export function heavyCompare(kg) {
  let pick = null;
  for (const t of HEAVY_THINGS) if (kg >= t.kg) pick = t;
  if (!pick) return null;
  const n = kg / pick.kg;
  const count = n >= 10 ? Math.round(n) : Math.round(n * 10) / 10;
  return { count, thing: count === 1 ? pick.one : pick.many };
}

// Longest route that the distance covers, plus the next goal.
export function farCompare(km) {
  let pick = null;
  let next = null;
  for (const p of FAR_PLACES) {
    if (km >= p.km) pick = p;
    else if (!next) next = p;
  }
  if (!pick) return null;
  const n = km / pick.km;
  const times = n >= 10 ? Math.round(n) : Math.round(n * 10) / 10;
  return { times, text: pick.text, next: next ? { text: next.text, share: Math.round((km / next.km) * 100) } : null };
}

/* Time of day from start times. Lifts count only when the app timed
   them itself (imports carry a made-up 09:00). */
function hourOf(item) {
  if (item.source === "lift") return wasSelfTimed(item.raw) ? new Date(item.raw.at).getHours() : null;
  const s = item.raw && (item.raw.startedAt || item.raw.at);
  if (!s || !String(s).includes("T")) return null;
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? null : d.getHours();
}

export function clockType(hours) {
  if (hours.length < 5) return null;
  const share = (fn) => hours.filter(fn).length / hours.length;
  const early = share((h) => h >= 4 && h < 9);
  const late = share((h) => h >= 20 || h < 4);
  const lunch = share((h) => h >= 11 && h < 14);
  if (early >= 0.4) return { key: "early", title: "Early bird", line: "You trained before 9 AM most of the time." };
  if (late >= 0.4) return { key: "late", title: "Night owl", line: "You trained after 8 PM most of the time." };
  if (lunch >= 0.4) return { key: "lunch", title: "Lunch break hero", line: "You trained in the middle of the day most of the time." };
  const evening = share((h) => h >= 17 && h < 20);
  if (evening >= 0.4) return { key: "evening", title: "After-work regular", line: "You trained after work most of the time." };
  return { key: "any", title: "Any time, any day", line: "Your start times change a lot. You fit training in where you can." };
}

/* ---------- the numbers ---------- */

export function computeWrapped({ lifts = [], activities = [], plan = null, today, liftUnit = "kg", settings = {} } = {}) {
  const year = Number(String(today).slice(0, 4));
  const from = `${year}-01-01`;
  const inYear = (iso) => !!iso && iso >= from && iso <= today;
  const toKg = (w) => (liftUnit === "lb" ? w * LB_TO_KG : w);

  // Personal bests need the history before this year too.
  const allLifts = (lifts || []).filter((s) => s && s.date && (s.exercises || []).length);
  allLifts.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  const bestBefore = {};
  const prs = {};
  let prCount = 0;
  let heaviest = null;

  const yearLifts = [];
  for (const s of allLifts) {
    const counts = inYear(s.date);
    if (counts) yearLifts.push(s);
    for (const ex of s.exercises || []) {
      const name = ex.name || ex.id;
      let best = 0;
      for (const st of ex.sets || []) {
        const w = parseFloat(st.weight);
        const r = parseInt(st.reps, 10);
        if (!(w > 0 && r > 0)) continue;
        best = Math.max(best, estimateOneRM(w, r) || 0);
        if (counts && (!heaviest || w > heaviest.weight)) heaviest = { weight: w, reps: r, name, date: s.date };
      }
      if (!best) continue;
      if (counts && bestBefore[name] && best > bestBefore[name]) {
        prCount += 1;
        const entry = (prs[name] = prs[name] || { count: 0, gain: 0 });
        entry.count += 1;
        entry.gain += best - bestBefore[name];
      }
      bestBefore[name] = Math.max(bestBefore[name] || 0, best);
    }
  }

  const runs = [];
  const others = [];
  for (const a of activities || []) {
    const n = normaliseActivity(a);
    if (!inYear(n.date)) continue;
    if (isRunType(n.type)) runs.push(n);
    else others.push(n);
  }

  // One list of every session this year, for the calendar numbers.
  const liftItems = yearLifts.map((s) => ({ source: "lift", date: s.date, minutes: sessionMinutes(s, settings) || 0, raw: s }));
  const all = [...liftItems, ...runs.map((r) => ({ ...r, source: "run" })), ...others.map((o) => ({ ...o, source: "other" }))];

  // Lift totals.
  let sets = 0, reps = 0, tonnageKg = 0, legSessions = 0;
  const muscleSets = {};
  const exerciseSets = {};
  const ppl = { Push: 0, Pull: 0, Legs: 0 };
  for (const s of yearLifts) {
    let hasLegs = false;
    for (const ex of s.exercises || []) {
      const list = ex.sets || [];
      sets += list.length;
      const name = ex.name || ex.id;
      exerciseSets[name] = (exerciseSets[name] || 0) + list.length;
      if (ex.muscle) {
        muscleSets[ex.muscle] = (muscleSets[ex.muscle] || 0) + list.length;
        if (PPL_GROUP[ex.muscle]) ppl[PPL_GROUP[ex.muscle]] += list.length;
        if (LEG_MUSCLES.has(ex.muscle) && list.length) hasLegs = true;
      }
      for (const st of list) {
        const w = parseFloat(st.weight);
        const r = parseInt(st.reps, 10);
        if (r > 0) reps += r;
        if (w > 0 && r > 0) tonnageKg += toKg(w) * r;
      }
    }
    if (hasLegs) legSessions += 1;
  }

  // Run totals.
  let runKm = 0, runMin = 0, longest = null, fastest = null;
  for (const r of runs) {
    const km = Number(r.km) || 0;
    const min = Number(r.minutes) || 0;
    runKm += km;
    runMin += min;
    if (km > 0 && (!longest || km > longest.km)) longest = { km, date: r.date };
    // Fastest pace over a run of 3 km or more. Shorter efforts can be strides or a GPS jump.
    if (km >= 3 && min > 0) {
      const pace = (min * 60) / km;
      if (pace >= 150 && (!fastest || pace < fastest.secPerKm)) fastest = { secPerKm: pace, km, date: r.date };
    }
  }

  // Calendar numbers.
  const days = new Set(all.map((x) => x.date));
  const weekCount = {};
  const weekMinutes = {};
  const byWeekday = new Array(7).fill(0);
  const byMonth = new Array(12).fill(0);
  let totalMin = 0;
  for (const x of all) {
    const wk = weekMonday(x.date);
    weekCount[wk] = (weekCount[wk] || 0) + 1;
    weekMinutes[wk] = (weekMinutes[wk] || 0) + (Number(x.minutes) || 0);
    byWeekday[weekdayIndex(x.date)] += 1;
    byMonth[Number(x.date.slice(5, 7)) - 1] += 1;
    totalMin += Number(x.minutes) || 0;
  }
  const weeks = Object.keys(weekCount).sort();
  let bestStreak = 0;
  let streak = 0;
  let prev = null;
  for (const w of weeks) {
    const gap = prev ? Math.round((new Date(`${w}T12:00:00`) - new Date(`${prev}T12:00:00`)) / (7 * 86400000)) : 1;
    streak = gap === 1 ? streak + 1 : 1;
    bestStreak = Math.max(bestStreak, streak);
    prev = w;
  }
  const bestWeek = topEntry(weekMinutes);
  const liftDays = new Set(yearLifts.map((s) => s.date));
  const hybridDays = [...new Set(runs.map((r) => r.date))].filter((d) => liftDays.has(d)).length;
  const weekend = byWeekday[5] + byWeekday[6];
  const hours = all.map(hourOf).filter((h) => h !== null);
  const topWeekday = byWeekday.some(Boolean) ? byWeekday.indexOf(Math.max(...byWeekday)) : null;
  const topMonth = byMonth.some(Boolean) ? byMonth.indexOf(Math.max(...byMonth)) : null;
  const weeksSoFar = Math.max(1, Math.ceil((new Date(`${today}T12:00:00`) - new Date(`${from}T12:00:00`)) / (7 * 86400000)));

  // The plan: past planned runs and lifts this year, and how many were done.
  let plannedRuns = 0, doneRuns = 0, plannedLifts = 0, doneLifts = 0;
  if (plan) {
    for (const d of engine.allDays(plan)) {
      if (!d || !inYear(d.iso) || d.iso >= today) continue;
      if (engine.isRun(d) && !d.movedTo) {
        plannedRuns += 1;
        if (d.done) doneRuns += 1;
      }
      if (d.gym && !d.gym.skipped && d.gym.advice !== "rest") {
        plannedLifts += 1;
        if (d.gymDone) doneLifts += 1;
      }
    }
  }

  return {
    year,
    from,
    today,
    sessions: all.length,
    activeDays: days.size,
    totalMinutes: Math.round(totalMin),
    weeksSoFar,
    activeWeeks: weeks.length,
    bestStreakWeeks: bestStreak,
    bestWeek: bestWeek ? { week: bestWeek.key, minutes: Math.round(bestWeek.value), sessions: weekCount[bestWeek.key] } : null,
    topWeekday: topWeekday === null ? null : { name: WEEKDAYS[topWeekday], count: byWeekday[topWeekday] },
    weekendShare: all.length ? weekend / all.length : 0,
    topMonth: topMonth === null ? null : { name: MONTHS_LONG[topMonth], short: MONTH_NAMES[topMonth], count: byMonth[topMonth] },
    byMonth,
    clock: clockType(hours),
    hybridDays,
    otherCount: others.length,
    runs: {
      count: runs.length,
      km: runKm,
      minutes: Math.round(runMin),
      longest,
      fastest,
    },
    lifts: {
      count: yearLifts.length,
      sets,
      reps,
      tonnageKg: Math.round(tonnageKg),
      // In the unit that the user logs in, for display.
      tonnage: Math.round(liftUnit === "lb" ? tonnageKg / LB_TO_KG : tonnageKg),
      legSessions,
      legShare: yearLifts.length ? legSessions / yearLifts.length : 0,
      topMuscle: topEntry(muscleSets),
      topExercise: topEntry(exerciseSets),
      ppl,
      heaviest,
      prCount,
      topPr: Object.entries(prs).sort((a, b) => b[1].gain - a[1].gain).map(([name, v]) => ({ name, ...v }))[0] || null,
    },
    plan: { plannedRuns, doneRuns, plannedLifts, doneLifts },
  };
}

/* ---------- the story cards ---------- */

const fmtInt = (n) => Math.round(n).toLocaleString("en-GB");
const fmtOne = (n) => (Math.round(n * 10) / 10).toLocaleString("en-GB");

function hoursText(min) {
  const h = min / 60;
  return h >= 10 ? fmtInt(h) : fmtOne(h);
}

export function personaFor(w) {
  const r = w.runs.count;
  const l = w.lifts.count;
  if (r >= 6 && l >= 6 && w.hybridDays >= 4) return { title: "The Hybrid", line: "You ran and you lifted. Some days you did both. Few people do this." };
  if (r >= 6 && l >= 6) return { title: "The All-Rounder", line: "You split your year between the road and the gym." };
  if (w.sessions >= 8 && w.weekendShare >= 0.5) return { title: "The Weekend Warrior", line: "Most of your training was on Saturday and Sunday." };
  if (l >= r && l >= 6) return { title: "The Iron Regular", line: "The gym is your place. You kept going back." };
  if (r > l && r >= 6) return { title: "The Road Runner", line: "You put the miles in. The road knows your name." };
  return { title: "The Starter", line: "Every year starts with one session. You have started." };
}

export function legVerdict(share) {
  if (share >= 0.5) return "Your legs thank you. No skipped leg days here.";
  if (share >= 0.3) return "Your legs noticed some gaps. They are not angry. Yet.";
  if (share > 0) return "Your legs have sent a complaint. Next year, give them more days.";
  return "Your legs did not get a gym day this year. Running counts for something.";
}

/* Each card: { id, kicker, big, unit, line, sub, tone }.
   tone picks the colour: "accent", "ok", "trend" or "plain". */
export function wrappedCards(w, { runUnits = "km", liftUnit = "kg" } = {}) {
  const cards = [];
  const kmText = (km) => (runUnits === "mi" ? fmtOne(km / engine.KM_PER_MI) : fmtOne(km));
  const distUnit = runUnits === "mi" ? "miles" : "km";

  cards.push({ id: "intro", kicker: `Skid Marks Wrapped ${w.year}`, big: String(w.year), line: "Your year so far, in numbers.", sub: "Tap the right side to go on. Tap the left side to go back.", tone: "accent" });

  if (!w.sessions) {
    cards.push({ id: "empty", kicker: "Nothing yet", big: "0", unit: "sessions", line: "There are no sessions in the app for this year.", sub: "Log a run or a lift. Then come back here.", tone: "plain" });
    return cards;
  }

  cards.push({
    id: "days",
    kicker: "You showed up",
    big: fmtInt(w.activeDays),
    unit: w.activeDays === 1 ? "day" : "days",
    line: `${fmtInt(w.sessions)} sessions in total. That is ${hoursText(w.totalMinutes)} hours of work.`,
    sub: w.totalMinutes >= 120 ? `That is about ${fmtInt(w.totalMinutes / 120)} films of 2 hours each.` : null,
    tone: "accent",
  });

  if (w.runs.count >= 2 && w.runs.km > 0) {
    const far = farCompare(w.runs.km);
    cards.push({
      id: "run-km",
      kicker: "You ran",
      big: kmText(w.runs.km),
      unit: distUnit,
      line: `${fmtInt(w.runs.count)} runs. ${hoursText(w.runs.minutes)} hours on your feet.`,
      sub: far ? `That is about ${far.times === 1 ? "" : `${fmtOne(far.times)} × `}${far.text}.${far.next ? ` You are ${far.next.share}% of the way to ${far.next.text}.` : ""}` : null,
      tone: "trend",
    });
  }

  if (w.runs.longest && w.runs.count >= 2) {
    const lines = [`Your longest run was on ${engine.fmtDate(w.runs.longest.date)}.`];
    if (w.runs.fastest) lines.push(`Your fastest pace over 3 km or more: ${engine.fmtPace(w.runs.fastest.secPerKm, runUnits)}.`);
    cards.push({ id: "run-best", kicker: "Your longest run", big: kmText(w.runs.longest.km), unit: distUnit, line: lines[0], sub: lines[1] || null, tone: "trend" });
  }

  if (w.lifts.count >= 2 && w.lifts.tonnageKg > 0) {
    const heavy = heavyCompare(w.lifts.tonnageKg);
    const total = w.lifts.tonnage;
    const big = total >= 10000 ? `${fmtOne(total / 1000)}k` : fmtInt(total);
    cards.push({
      id: "tonnage",
      kicker: "You lifted",
      big,
      unit: liftUnit,
      line: `${fmtInt(w.lifts.count)} gym sessions. ${fmtInt(w.lifts.sets)} sets. ${fmtInt(w.lifts.reps)} reps.`,
      sub: heavy ? `That is the weight of about ${fmtOne(heavy.count)} ${heavy.thing}.` : null,
      tone: "accent",
    });
  }

  if (w.lifts.topMuscle && w.lifts.topExercise) {
    cards.push({
      id: "favourite",
      kicker: "Your favourite muscle",
      big: w.lifts.topMuscle.key,
      line: `${fmtInt(w.lifts.topMuscle.value)} sets went to ${w.lifts.topMuscle.key}.`,
      sub: `Your top exercise: ${w.lifts.topExercise.key}, with ${fmtInt(w.lifts.topExercise.value)} sets.`,
      tone: "ok",
      small: true,
    });
  }

  if (w.lifts.count >= 4) {
    cards.push({
      id: "legs",
      kicker: "Leg day attendance",
      big: `${Math.round(w.lifts.legShare * 100)}%`,
      line: `${fmtInt(w.lifts.legSessions)} of your ${fmtInt(w.lifts.count)} gym sessions trained the legs.`,
      sub: legVerdict(w.lifts.legShare),
      tone: w.lifts.legShare >= 0.5 ? "ok" : "accent",
    });
  }

  if (w.lifts.prCount > 0) {
    const top = w.lifts.topPr;
    const gain = top ? Math.round(top.gain) : 0;
    cards.push({
      id: "prs",
      kicker: "Personal bests",
      big: fmtInt(w.lifts.prCount),
      unit: w.lifts.prCount === 1 ? "new best" : "new bests",
      line: "A best is a higher estimated 1RM than all of your earlier sessions.",
      sub: top && gain > 0 ? `Your biggest jump: ${top.name}, up about ${gain} ${liftUnit}.` : null,
      tone: "ok",
    });
  } else if (w.lifts.heaviest) {
    cards.push({
      id: "heaviest",
      kicker: "Your heaviest set",
      big: fmtOne(w.lifts.heaviest.weight),
      unit: liftUnit,
      line: `${w.lifts.heaviest.name}, ${w.lifts.heaviest.reps} reps, on ${engine.fmtDate(w.lifts.heaviest.date)}.`,
      tone: "ok",
    });
  }

  if (w.hybridDays >= 2) {
    cards.push({
      id: "hybrid",
      kicker: "Double days",
      big: fmtInt(w.hybridDays),
      unit: "days",
      line: "On these days you ran and lifted.",
      sub: "The plan keeps the hard parts apart. You did the work.",
      tone: "trend",
    });
  }

  if (w.activeWeeks >= 2) {
    cards.push({
      id: "streak",
      kicker: "Longest streak",
      big: fmtInt(w.bestStreakWeeks),
      unit: w.bestStreakWeeks === 1 ? "week" : "weeks in a row",
      line: `You trained in ${fmtInt(w.activeWeeks)} of ${fmtInt(w.weeksSoFar)} weeks this year.`,
      sub: w.bestWeek ? `Your biggest week started on ${engine.fmtDate(w.bestWeek.week)}: ${w.bestWeek.sessions} sessions, ${hoursText(w.bestWeek.minutes)} hours.` : null,
      tone: "accent",
    });
  }

  if (w.topWeekday && w.sessions >= 5) {
    cards.push({
      id: "when",
      kicker: "Your day",
      big: w.topWeekday.name,
      line: `You trained ${fmtInt(w.topWeekday.count)} times on a ${w.topWeekday.name}.`,
      sub: w.topMonth ? `Your busiest month was ${w.topMonth.name}, with ${fmtInt(w.topMonth.count)} sessions.` : null,
      tone: "ok",
      small: true,
      bars: w.byMonth,
    });
  }

  if (w.clock) {
    cards.push({ id: "clock", kicker: "Your training clock", big: w.clock.title, line: w.clock.line, tone: "trend", small: true });
  }

  const p = w.plan;
  if (p.plannedRuns + p.plannedLifts >= 4) {
    const planned = p.plannedRuns + p.plannedLifts;
    const done = p.doneRuns + p.doneLifts;
    cards.push({
      id: "plan",
      kicker: "You and the plan",
      big: `${Math.round((done / planned) * 100)}%`,
      line: `You did ${fmtInt(done)} of ${fmtInt(planned)} planned sessions in your current plan.`,
      sub: "A missed day is normal. The plan changes when life does.",
      tone: "ok",
    });
  }

  const persona = personaFor(w);
  cards.push({ id: "persona", kicker: "Your training type", big: persona.title, line: persona.line, tone: "accent", small: true });

  cards.push({ id: "end", kicker: `That was ${w.year} so far`, big: "See you out there", line: "All of these numbers stay on your phone.", sub: "Share the summary if you want to.", tone: "accent", small: true, share: true });
  return cards;
}

/* Plain text for the share sheet. It has only totals, no dates or routes. */
export function wrappedShareText(w, { runUnits = "km", liftUnit = "kg" } = {}) {
  const lines = [`My Skid Marks Wrapped ${w.year}`];
  lines.push(`${w.activeDays} days active, ${w.sessions} sessions, ${hoursText(w.totalMinutes)} hours`);
  if (w.runs.count) {
    const d = runUnits === "mi" ? `${fmtOne(w.runs.km / engine.KM_PER_MI)} miles` : `${fmtOne(w.runs.km)} km`;
    lines.push(`Ran ${d} in ${w.runs.count} runs`);
  }
  if (w.lifts.count) {
    lines.push(`Lifted ${fmtInt(w.lifts.tonnage)} ${liftUnit} in ${w.lifts.count} gym sessions`);
  }
  if (w.lifts.count >= 4) lines.push(`Leg day attendance: ${Math.round(w.lifts.legShare * 100)}%`);
  lines.push(`Training type: ${personaFor(w).title}`);
  lines.push("Made with Skid Marks. Free, no account, data stays on the phone.");
  return lines.join("\n");
}
