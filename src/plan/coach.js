/* ---------------------------------------------------------------
   PLAN HOME: COACH SUMMARY (version 2.5, design 5)

   Pure functions for the Plan home:
   - readinessGroups(dates): the muscle readiness map grouped into body
     areas (legs, back, shoulders, chest, arms, core). Each area takes
     the worst stage of its muscles.
   - coachMessage(...): one headline and one or two plain sentences for
     today, from the plan and the readiness map.
   - upcoming(plan, master, today, n): the next sessions after today.

   The readiness values are information only. They cannot predict injury.
--------------------------------------------------------------- */

import * as engine from "../run/engine.js";
import { recoveryStage, hoursUntilReady } from "../lib/recovery.js";

export const AREAS = [
  { id: "legs", label: "Legs", muscles: ["Quads", "Hamstrings", "Glutes", "Calves", "Shins"] },
  { id: "back", label: "Back", muscles: ["Back", "Lower Back", "Traps"] },
  { id: "shoulders", label: "Shoulders", muscles: ["Front Delts", "Side Delts", "Rear Delts"] },
  { id: "chest", label: "Chest", muscles: ["Chest"] },
  { id: "arms", label: "Arms", muscles: ["Biceps", "Triceps", "Forearms"] },
  { id: "core", label: "Core", muscles: ["Core"] },
];
const RANK = { green: 0, amber: 1, red: 2 };
const LEG_GYM = new Set(["legs", "lower", "full"]);

/* dates: the lib/recovery.js map { muscle: entry }. Returns
   { stages: { muscle: stage }, areas: [{ id, label, stage, hours }], red: [label], amber: [label], green: [label] }. */
export function readinessGroups(dates = {}) {
  const stages = {};
  const areas = AREAS.map((a) => {
    let stage = "green";
    let hours = 0;
    for (const m of a.muscles) {
      const s = recoveryStage(dates[m], m);
      stages[m] = s;
      if (RANK[s] > RANK[stage]) stage = s;
      hours = Math.max(hours, hoursUntilReady(dates[m], m));
    }
    return { id: a.id, label: a.label, stage, hours };
  });
  const by = (s) => areas.filter((a) => a.stage === s).map((a) => a.label);
  return { stages, areas, red: by("red"), amber: by("amber"), green: by("green") };
}

/* "Back and arms", "Legs, back and arms". */
export function listWords(words) {
  if (!words.length) return "";
  if (words.length === 1) return words[0];
  return `${words.slice(0, -1).join(", ")} and ${words[words.length - 1]}`;
}

/* The status lines under the map: up to three rows, worst first. */
export function readinessLines(groups) {
  const out = [];
  if (groups.red.length) out.push({ stage: "red", label: listWords(groups.red), text: "24h+ to go" });
  if (groups.amber.length) out.push({ stage: "amber", label: listWords(groups.amber), text: "under 24h" });
  if (groups.green.length) out.push({ stage: "green", label: groups.red.length || groups.amber.length ? "The rest" : "Everything", text: "ready" });
  return out;
}

function legsStage(groups) {
  const legs = groups.areas.find((a) => a.id === "legs");
  return legs ? legs.stage : "green";
}

function sessionName(gym, label) {
  return label ? label(gym) : gym.name || gym.type;
}

/* The next sessions after today: [{ iso, kind: 'run'|'gym', run?, gym? }].
   One entry for each session; a day with a run and a lift gives two. */
export function upcoming(plan, master, today, n = 2) {
  const out = [];
  if (plan) {
    for (const d of engine.allDays(plan)) {
      if (d.iso <= today) continue;
      if (engine.isRun(d) && !d.done) out.push({ iso: d.iso, kind: "run", run: d });
      if (d.gym && d.gym.advice !== "rest" && !d.gymDone) out.push({ iso: d.iso, kind: "gym", gym: d.gym });
      if (out.length >= n) break;
    }
    return out.slice(0, n);
  }
  const gyms = (master && master.gymDays) || [];
  for (let k = 1; k <= 7 && out.length < n; k++) {
    const iso = engine.addDays(today, k);
    const g = gyms.find((x) => Number(x.day) === engine.weekdayOf(iso));
    if (g) out.push({ iso, kind: "gym", gym: g });
  }
  return out.slice(0, n);
}

/* The headline and the sentences for today.
   info: planState.todayInfoFor(); groups: readinessGroups(); label: gymLabel-like (optional). */
export function coachMessage({ info, plan, today, groups, next, label }) {
  const legs = legsStage(groups);
  const run = info && info.run;
  const gym = info && info.gym;
  const lines = [];
  if (run && !run.done) {
    const title = run.title || "Run";
    lines.push(`${title}. ${run.effortText || ""}`.trim());
    if (legs !== "green") lines.push("Your legs are not fully recovered. Keep the easy parts easy, and stop if something hurts.");
    return { headline: run.type === "race" ? "Race day" : "Run today", lines, kind: "run" };
  }
  if (gym && !gym.done) {
    const name = sessionName(gym, label);
    const usesLegs = LEG_GYM.has(gym.type);
    if (usesLegs && legs !== "green") lines.push("Your legs are not fully recovered. Make the leg work lighter, or do upper body today.");
    else lines.push("The muscles for this session are ready.");
    if (run && run.done) lines.unshift("Run done. Lift 6 hours or more after it.");
    return { headline: `Gym today: ${name}`, lines, kind: "gym" };
  }
  if ((run && run.done) || (gym && gym.done)) {
    lines.push("Today's training is done. Rest well and eat well.");
    if (next) lines.push(nextLine(next, label));
    return { headline: "Done for today", lines, kind: "done" };
  }
  if (plan && today < plan.startIso) lines.push(`Your plan starts on ${engine.fmtDate(plan.startIso)}.`);
  if (legs === "red") lines.push("Your legs are still recovering.");
  else if (legs === "amber") lines.push("Your legs are almost ready.");
  if (next) lines.push(nextLine(next, label));
  if (!lines.length) lines.push("Rest is part of the plan.");
  return { headline: "Rest today", lines, kind: "rest" };
}

function nextLine(next, label) {
  const day = engine.DAY_NAMES_LONG ? engine.DAY_NAMES_LONG[engine.weekdayOf(next.iso)] : engine.fmtDate(next.iso);
  if (next.kind === "run") return `Next: ${String(next.run.title || "run").toLowerCase()} on ${day}.`;
  return `Next: ${sessionName(next.gym, label)} on ${day}.`;
}

/* Version 2.9: the week has no fixed days, so the headline comes from
   the muscle map only. Information only: it cannot predict injury. */
export function readyMessage(groups) {
  const legs = legsStage(groups);
  const upperRed = groups.red.filter((l) => l !== "Legs");
  if (legs === "red") return { headline: "Easy day for the legs", lines: ["Your legs are still recovering. An easy run or an upper-body session is a good choice."], kind: "legs-red" };
  if (legs === "amber") return { headline: "Legs almost ready", lines: ["Keep any run easy today. Upper body is ready for work."], kind: "legs-amber" };
  if (upperRed.length) return { headline: "Legs are ready", lines: [`${listWords(upperRed)} still ${upperRed.length === 1 ? "recovers" : "recover"}. A run or a leg session is a good choice.`], kind: "upper-red" };
  return { headline: "Ready to train", lines: ["Every muscle is ready. Train on any day that suits you."], kind: "ready" };
}
