import { useEffect, useState } from "react";
import { Play, Dumbbell, Check, CalendarDays, Trophy, ClipboardList, History, ChevronRight, Activity } from "lucide-react";
import { hexToRgba, COLORS } from "../theme.js";
import { ModeHeader } from "../modes/ModeHeader.jsx";
import * as engine from "../run/engine.js";
import { KEYS, getKey, setKey, getRunSettings, setRunSettings, listActivities } from "../shared/store.js";
import { todayInfoFor, gymLabel, saveMasterAndRebuild, ranWithinHours } from "./planState.js";
import { st, oswald, Card, Label, Btn, Chip, Row, WorkoutShape, StepsList, Notice, LinkRow, WarmupBlock, dayLine, usePlanData, Loading, WEEK_ORDER, DAY_SHORT, DAY_LONG } from "./ui.jsx";
import { RemindersCard } from "./Reminders.jsx";
import { targetMinutesNote } from "./planText.js";
import { loadTempC, warmupContext } from "../runui/RunHome.jsx";
import { loadRecoveryMap } from "../lib/recovery.js";
import { BodySide } from "../components/BodyMap.jsx";
import { STAGE_COLORS } from "../theme.js";
import { readinessGroups, readinessLines, coachMessage, upcoming } from "./coach.js";

/* ---------------------------------------------------------------
   PLAN HOME

   Today first (prototype A): today's run and gym session from the
   master week, "Something changed?", this week as a strip, the Sunday
   review prompt, the goal gap (Advanced), niggle follow-up and gym
   conflicts.
--------------------------------------------------------------- */

export const LIFE_CHIPS = [
  { kind: "missed", label: "I missed a run" },
  { kind: "illness", label: "I am ill" },
  { kind: "injury", label: "Something hurts" },
  { kind: "holiday", label: "Holiday" },
  { kind: "break", label: "Back after a break" },
  { kind: "legs", label: "Legs feel heavy" },
  { kind: "tired", label: "I feel really tired" },
  { kind: "feedback", label: "Too hard / too easy" },
];

const PHASE_WORD = { base: "Base", build: "Build", peak: "Peak", taper: "Taper", race: "Race week", recovery: "Recovery" };

export function phaseName(week) {
  if (!week) return "";
  if (week.cutback) return "Cutback week";
  return PHASE_WORD[week.phase] || PHASE_WORD[week.kind] || "";
}

function RunBlock({ run, units, jargon, pace, plan, nav, testId, compact, profile, tempC }) {
  const showPace = (pace != null ? pace : jargon) && run.showPace;
  const warm = engine.warmupFor(run, warmupContext(plan, profile, tempC));
  const target = targetMinutesNote(run, profile);
  const done = !!run.done;
  return (
    <div data-testid={testId}>
      <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 10 }}>
        <div style={st.title(compact ? 16 : 20)}>{run.title}</div>
        {done && (
          <span data-testid="today-run-done" style={{ display: "flex", alignItems: "center", gap: 4, color: COLORS.ok, fontFamily: oswald, fontSize: 12, textTransform: "uppercase" }}>
            <Check size={14} /> Done
          </span>
        )}
      </div>
      <div style={{ ...st.mono(13), color: COLORS.textDim, margin: "4px 0 10px" }}>
        {[run.km ? engine.fmtKm(run.km, units) : null, run.min ? `about ${run.min} min` : null].filter(Boolean).join(" · ")}
      </div>
      <WorkoutShape workout={run} paces={plan.paces} testId={`${testId}-shape`} />
      <div style={{ ...st.text(), marginTop: 10 }}>{run.effortText}</div>
      {target && !done && (
        <div data-testid={`${testId}-target`} style={{ ...st.body(), marginTop: 6, color: COLORS.text }}>
          {target}
        </div>
      )}
      {showPace && (
        <div style={{ marginTop: 8 }}>
          <StepsList workout={run} units={units} showPace />
        </div>
      )}
      {!compact && <div style={{ ...st.body(), marginTop: 8 }}>{run.why}</div>}
      {run.adjusted && (
        <div style={{ ...st.body(), marginTop: 6, color: COLORS.accent, fontSize: 12.5 }}>Changed: {run.adjusted}</div>
      )}
      {!compact && <WarmupBlock warmup={warm} testId={`${testId}-warmup`} />}
      {!compact && !done && run.type !== "race" && (
        <div style={{ marginTop: 12 }}>
          <Btn testId="start-run" onClick={() => nav.go("run:log", { iso: run.iso, workout: run })}>
            <Play size={18} /> Start or log this run
          </Btn>
        </div>
      )}
      {!compact && !done && run.type === "race" && (
        <div style={{ marginTop: 12, display: "grid", gap: 8 }}>
          <Btn testId="start-race" onClick={() => nav.go("run:record", { iso: run.iso, mode: "plan" })}>
            <Play size={18} /> Start race
          </Btn>
          <Btn kind="secondary" small testId="race-done" onClick={() => nav.go("plan:races", {})}>
            Race done? Add the result
          </Btn>
        </div>
      )}
    </div>
  );
}

function GymBlock({ gym, nav, afterRun, testId }) {
  const done = !!gym.done;
  const warm = engine.liftWarmup({ afterRun, heavy: gym.intensity === "heavy" && gym.advice === "normal" });
  return (
    <div data-testid={testId}>
      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
        <Dumbbell size={17} color={COLORS.accent} />
        <div style={{ ...st.title(17), flex: 1 }}>Gym: {gymLabel(gym)}</div>
        {done && (
          <span data-testid="today-gym-done" style={{ display: "flex", alignItems: "center", gap: 4, color: COLORS.ok, fontFamily: oswald, fontSize: 12, textTransform: "uppercase" }}>
            <Check size={14} /> Done
          </span>
        )}
      </div>
      {gym.note && <div style={{ ...st.text(), marginTop: 4 }}>{gym.note}</div>}
      {gym.advice && gym.advice !== "normal" && <div style={{ ...st.body(), color: COLORS.accent, marginTop: 4 }}>{gym.reason}</div>}
      <WarmupBlock warmup={warm} testId={`${testId}-warmup`} />
      {!done && (
        <div style={{ marginTop: 12 }}>
          <Btn testId="start-gym" kind="secondary" onClick={() => nav.openLiftScreen("startChoice")}>
            <Dumbbell size={17} /> Start gym session
          </Btn>
        </div>
      )}
    </div>
  );
}

function ConflictNotice({ data, nav, refresh }) {
  const { plan, master } = data;
  const [busy, setBusy] = useState(false);
  const [dismissed, setDismissed] = useState([]);
  useEffect(() => {
    getRunSettings().then((s) => setDismissed((s && s.dismissedConflicts) || []));
  }, [plan && plan.id]);
  if (!plan || !plan.conflicts || !plan.conflicts.length || !master) return null;
  const keyOf = (c) => `${plan.id}|${c.kind}|${c.day}`;
  // "Fewer quality runs" is information only while the plan still has a hard run each week (version 2.4: less noise).
  const hasQuality = !!(plan.settings && plan.settings.qualityDays && plan.settings.qualityDays.length);
  const list = plan.conflicts.filter((c) => !dismissed.includes(keyOf(c)) && !(c.kind === "fewer-quality" && hasQuality));
  if (!list.length) return null;

  function fixFor(c) {
    const gymDays = master.gymDays || [];
    if (c.kind === "gym-light") {
      return { label: `Make ${DAY_LONG[c.day]} light`, next: { ...master, gymDays: gymDays.map((g) => (Number(g.day) === c.day ? { ...g, intensity: "light" } : g)) } };
    }
    if (c.kind === "long-run-moved" && plan.settings && Number.isInteger(plan.settings.effectiveLongRunDay)) {
      const L = plan.settings.effectiveLongRunDay;
      return { label: `Keep the long run on ${DAY_LONG[L]}`, next: { ...master, longRunDay: L, runDays: [...new Set([...(master.runDays || []), L])] } };
    }
    if (c.kind === "fewer-quality") {
      const m = /Move heavy legs to (\w+)\./.exec(c.suggestion || "");
      const to = m ? DAY_LONG.indexOf(m[1]) : -1;
      if (to >= 0 && !gymDays.some((g) => Number(g.day) === to)) {
        return { label: `Move legs to ${DAY_LONG[to]}`, next: { ...master, gymDays: gymDays.map((g) => (Number(g.day) === c.day ? { ...g, day: to } : g)) } };
      }
    }
    return null;
  }

  async function apply(c, fix) {
    setBusy(true);
    await saveMasterAndRebuild(fix.next, { message: `Gym conflict fixed: ${fix.label}.`, changes: [{ iso: data.today, before: c.reason, after: fix.label, reason: c.suggestion }] });
    setBusy(false);
    nav.reload();
    refresh();
  }
  async function dismiss(c) {
    const s = (await getRunSettings()) || {};
    const next = [...((s && s.dismissedConflicts) || []), keyOf(c)].slice(-50);
    await setRunSettings({ ...s, dismissedConflicts: next });
    setDismissed(next);
  }

  return (
    <div data-testid="conflicts">
      {list.map((c, i) => {
        const fix = fixFor(c);
        return (
          <Notice key={i} title="Gym and run clash">
            <div>{c.reason}</div>
            <div style={{ ...st.body(), marginTop: 6 }}>Suggestion: {c.suggestion}</div>
            <Row gap={8} style={{ marginTop: 10 }}>
              {fix && (
                <Btn small testId={`conflict-apply-${i}`} disabled={busy} onClick={() => apply(c, fix)}>
                  {fix.label}
                </Btn>
              )}
              <Btn small kind="secondary" testId={`conflict-keep-${i}`} onClick={() => dismiss(c)}>
                Keep as it is
              </Btn>
            </Row>
          </Notice>
        );
      })}
    </div>
  );
}

/* Asks about a niggle once a day for 7 days after an injury report. */
function NiggleFollowUp({ data, nav }) {
  const [niggle, setNiggle] = useState(null);
  const [answer, setAnswer] = useState(null);
  useEffect(() => {
    getRunSettings().then((s) => setNiggle((s && s.niggle) || null));
  }, [data.state]);
  if (!niggle || !niggle.area || !niggle.startIso) return null;
  const k = engine.daysBetween(niggle.startIso, data.today);
  if (k < 1 || k > 7) return null;
  const answered = (niggle.answers || []).find((a) => a.iso === data.today);
  const pain = answer != null ? answer : answered ? answered.pain : null;

  async function save(p) {
    setAnswer(p);
    const s = (await getRunSettings()) || {};
    const n = { ...(s.niggle || niggle) };
    n.answers = [...(n.answers || []).filter((a) => a.iso !== data.today), { iso: data.today, pain: p }];
    await setRunSettings({ ...s, niggle: n });
  }

  const area = String(niggle.area).trim();
  return (
    <Card testId="niggle-card">
      <div style={st.title(15)}>{area.charAt(0).toUpperCase() + area.slice(1)} today?</div>
      <div style={{ ...st.body(), margin: "4px 0 10px" }}>Day {k} of 7. Pain from 0 to 10 when you walk or run?</div>
      {pain == null ? (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(6, 1fr)", gap: 5 }}>
          {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((p) => (
            <button key={p} data-testid={`niggle-${p}`} onClick={() => save(p)} style={{ minHeight: 44, borderRadius: 10, background: COLORS.surfaceRaised, border: `1px solid ${COLORS.line}`, color: COLORS.text, fontFamily: "'JetBrains Mono', monospace" }}>
              {p}
            </button>
          ))}
        </div>
      ) : pain <= 3 ? (
        <div data-testid="niggle-ok" style={st.text()}>Pain {pain}/10. Good. Keep to the plan. Stop a run if the pain is more than 3/10 or you limp.</div>
      ) : (
        <div data-testid="niggle-bad">
          <div style={{ ...st.text(), marginBottom: 10 }}>Pain {pain}/10. Do not run on it today. Please see a physio or doctor if it does not get better.</div>
          <Btn small onClick={() => nav.go("plan:life", { kind: "injury", area })}>Change my plan</Btn>
        </div>
      )}
    </Card>
  );
}

/* ---------- design 5: the coach summary ---------- */

function CoachHeadline({ msg, today }) {
  return (
    <div data-testid="coach-headline" style={{ padding: "6px 2px 4px" }}>
      <div style={st.label()}>{engine.fmtDate(today)}</div>
      <h1 data-testid="coach-title" style={{ margin: "4px 0 6px", fontFamily: oswald, fontWeight: 500, fontSize: 36, lineHeight: 1.05, textTransform: "uppercase", letterSpacing: 0.5, color: COLORS.text }}>
        {msg.headline}
      </h1>
      {msg.lines.map((l, i) => (
        <p key={i} data-testid="coach-line" style={{ margin: "0 0 4px", fontSize: 15.5, lineHeight: 1.45, color: COLORS.text }}>
          {l}
        </p>
      ))}
    </div>
  );
}

/* The muscle readiness map, small, with one line for each stage. Tap it for the Body screen. */
function BodyCard({ groups, nav }) {
  const lines = readinessLines(groups);
  return (
    <button
      data-testid="body-card"
      onClick={() => nav.go("plan:body", {})}
      aria-label="Muscle readiness. Open the body map."
      style={{ display: "flex", gap: 12, alignItems: "center", width: "100%", textAlign: "left", background: COLORS.surface, border: `1px solid ${COLORS.line}`, borderRadius: 16, padding: 12, marginBottom: 12, color: COLORS.text }}
    >
      <div style={{ width: 170, flexShrink: 0, display: "flex", gap: 4 }} aria-hidden="true">
        <BodySide label="Front" view="front" stages={groups.stages} selected={null} onSelect={() => {}} compact />
        <BodySide label="Back" view="back" stages={groups.stages} selected={null} onSelect={() => {}} compact />
      </div>
      <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 10, minWidth: 0 }}>
        {lines.map((l) => (
          <div key={l.stage} data-testid={`body-line-${l.stage}`}>
            <div style={{ display: "flex", alignItems: "center", gap: 6, fontFamily: oswald, fontSize: 13, textTransform: "uppercase", letterSpacing: 0.3 }}>
              <span style={{ width: 9, height: 9, borderRadius: 2.5, background: STAGE_COLORS[l.stage], flexShrink: 0 }} />
              {l.label}
            </div>
            <div style={{ ...st.body(), fontSize: 12 }}>{l.text}</div>
          </div>
        ))}
        <span style={{ ...st.label(), color: COLORS.accent, display: "flex", alignItems: "center", gap: 2 }}>
          Body map <ChevronRight size={13} />
        </span>
      </div>
    </button>
  );
}

/* The next sessions after today. A run shows its warm-up. */
function ComingUp({ items, data, nav, tempC }) {
  const { plan, units, profile } = data;
  if (!items.length) return null;
  return (
    <div data-testid="coming-up" style={{ marginBottom: 12 }}>
      <Label style={{ marginTop: 4 }}>Coming up</Label>
      {items.map((it) => {
        const dow = engine.weekdayOf(it.iso);
        let title, detail, warmText = null, accent = false;
        if (it.kind === "run") {
          const r = it.run;
          title = r.title;
          accent = true;
          detail = [r.km ? engine.fmtKm(r.km, units) : null, r.min ? `about ${r.min} min` : null].filter(Boolean).join(" · ");
          const w = engine.warmupFor(r, warmupContext(plan, profile, tempC));
          if (w) warmText = w.kind === "easy" ? "Warm-up: start slowly, then the run" : `Warm-up: ${w.minutes} min before the main part`;
        } else {
          title = gymLabel(it.gym);
          detail = it.gym.note || "Gym session";
        }
        return (
          <button
            key={`${it.iso}-${it.kind}`}
            data-testid={`coming-${it.kind}-${it.iso}`}
            onClick={() => nav.go("plan:week", { iso: it.iso })}
            style={{ display: "flex", alignItems: "center", gap: 12, width: "100%", textAlign: "left", padding: 14, marginBottom: 8, background: COLORS.surface, border: `1px solid ${COLORS.line}`, borderRadius: 14, color: COLORS.text }}
          >
            <span style={{ width: 44, display: "flex", flexDirection: "column", alignItems: "center", flexShrink: 0 }}>
              <span style={{ ...st.label(), fontSize: 11 }}>{DAY_SHORT[dow]}</span>
              <span style={{ ...st.mono(17), color: COLORS.text }}>{Number(it.iso.slice(8))}</span>
            </span>
            <span style={{ flex: 1, display: "flex", flexDirection: "column", gap: 2, minWidth: 0 }}>
              <span style={{ ...st.title(16), color: accent ? COLORS.accent : COLORS.text }}>{title}</span>
              {detail && <span style={{ ...st.body(), fontSize: 12.5 }}>{detail}</span>}
              {warmText && <span data-testid="coming-warmup" style={{ ...st.body(), fontSize: 12.5, color: COLORS.text }}>{warmText}</span>}
            </span>
            <ChevronRight size={18} color={COLORS.textDim} />
          </button>
        );
      })}
    </div>
  );
}

/* This week as 7 dots. Filled: hard or long run. Ring: easy run. Grey: gym. */
function WeekDots({ data, nav }) {
  const { plan, today, master } = data;
  let week = plan ? engine.weekOf(plan, today) : null;
  if (plan && !week && today < plan.startIso) week = plan.weeks[0];
  const monday = week ? week.startIso : engine.mondayOf(today);
  return (
    <div data-testid="week-dots" style={{ display: "flex", justifyContent: "space-between", padding: "4px 6px 14px" }}>
      {WEEK_ORDER.map((dow, i) => {
        const iso = engine.addDays(monday, i);
        const d = week ? week.days[i] : null;
        const gym = d ? d.gym : master && (master.gymDays || []).find((g) => Number(g.day) === dow);
        const run = d && engine.isRun(d);
        const hard = run && (d.intensity === "hard" || d.intensity === "race" || d.intensity === "long");
        const isToday = iso === today;
        const fill = run ? (hard ? COLORS.accent : "transparent") : gym ? COLORS.textDim : "transparent";
        const ring = run ? COLORS.accent : gym ? COLORS.textDim : COLORS.line;
        return (
          <button key={iso} data-testid={`dot-${iso}`} onClick={() => nav.go("plan:week", { iso })} aria-label={`${DAY_LONG[dow]}${run ? `: ${d.title}` : ""}${gym ? ", gym" : ""}`} style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 6, minWidth: 40, minHeight: 44, padding: 0 }}>
            <span style={{ ...st.label(), fontSize: 11, color: isToday ? COLORS.accent : COLORS.textDim }}>{DAY_SHORT[dow]}</span>
            {(run && d.done) || (gym && d && d.gymDone && !run) ? <Check size={13} color={COLORS.ok} /> : <span style={{ width: 12, height: 12, borderRadius: 6, background: fill, border: `2px solid ${ring}`, boxSizing: "border-box" }} />}
          </button>
        );
      })}
    </div>
  );
}

/* The two setup steps, in order: your week (days and programme), then your
   running goal. Each shows until it is done. */
function SetupSteps({ data, nav }) {
  const hasWeek = !!(data.master && data.master.use);
  const runs = !data.master || data.master.use !== "lift";
  const hasGoal = !!(data.plan && data.profile && data.profile.onboarded);
  if (!hasWeek) {
    return (
      <Card testId="setup-week" accent>
        <div style={st.title(18)}>Set up your week</div>
        <div style={{ ...st.body(), margin: "6px 0 12px" }}>Pick the days that you lift, your programme, and the days that you run.</div>
        <Btn testId="setup-week-go" onClick={() => nav.go("plan:your-week", {})}>
          Set up my week
        </Btn>
      </Card>
    );
  }
  if (runs && !hasGoal) {
    return (
      <Card testId="setup-running" accent>
        <div style={st.title(18)}>Set your running goal</div>
        <div style={{ ...st.body(), margin: "6px 0 12px" }}>For example a half marathon. The plan builds up slowly around your gym days.</div>
        <Btn testId="setup-running-go" onClick={() => nav.go("plan:setup", {})}>
          Set my goal
        </Btn>
      </Card>
    );
  }
  return null;
}

/* Design 5: the coach summary, the body map, what comes next and the week. */
function CoachHome({ data, nav, afterRun, tempC, refresh }) {
  const [dates, setDates] = useState(null);
  useEffect(() => {
    let off = false;
    loadRecoveryMap().then((m) => !off && setDates(m)).catch(() => !off && setDates({}));
    // The bands are in hours: move the map on by itself, as Lift did.
    const id = setInterval(() => loadRecoveryMap().then((m) => !off && setDates(m)).catch(() => {}), 60000);
    return () => {
      off = true;
      clearInterval(id);
    };
  }, [nav.reloadKey]);
  const { plan, master, today, units, jargon, pace, profile } = data;
  const hasWeek = !!(plan || (master && master.use));
  const groups = readinessGroups(dates || {});
  const info = todayInfoFor(plan, today, master);
  const items = upcoming(plan, master, today, 2);
  const ended = plan && !info.day && today >= plan.startIso;
  const msg = ended
    ? { headline: "Plan finished", lines: ["Your plan has ended. Choose a new goal in Your goal."] }
    : coachMessage({ info, plan, today, groups, next: items[0], label: gymLabel });
  const showMap = !(nav.settings && nav.settings.showBodyMap === false);
  const todaySession = (info.run && !info.run.done) || (info.gym && !info.gym.done);
  return (
    <>
      {hasWeek && <CoachHeadline msg={msg} today={today} />}
      {hasWeek && todaySession && (
        <Card testId="today-card" accent>
          {info.run && !info.run.done && <RunBlock run={info.run} units={units} jargon={jargon} pace={pace} plan={plan} nav={nav} testId="today-run" profile={profile} tempC={tempC} />}
          {info.run && !info.run.done && info.gym && !info.gym.done && <div style={{ height: 1, background: COLORS.line, margin: "14px 0" }} />}
          {info.gym && !info.gym.done && <GymBlock gym={info.gym} nav={nav} afterRun={afterRun} testId="today-gym" />}
        </Card>
      )}
      <NiggleFollowUp data={data} nav={nav} />
      <ConflictNotice data={data} nav={nav} refresh={refresh} />
      {showMap && dates && <BodyCard groups={groups} nav={nav} />}
      {hasWeek && <ComingUp items={items} data={data} nav={nav} tempC={tempC} />}
      {hasWeek && <WeekDots data={data} nav={nav} />}
      {plan && (
        <Btn kind="secondary" testId="something-changed" onClick={() => nav.go("plan:life", {})}>
          <Activity size={16} /> Something changed?
        </Btn>
      )}
      <div style={{ display: "flex", gap: 8, margin: "10px 0 6px" }}>
        <Btn kind="secondary" small testId="link-your-week" onClick={() => nav.go("plan:your-week", {})} style={{ flex: 1 }}>
          <CalendarDays size={15} /> Your week
        </Btn>
        <Btn kind="secondary" small testId="link-setup" onClick={() => nav.go("plan:setup", {})} style={{ flex: 1 }}>
          <Trophy size={15} /> {plan ? plan.goalName : "Your goal"}
        </Btn>
      </div>
      {plan && (
        <div style={{ display: "flex", justifyContent: "center", gap: 18, margin: "4px 0 10px" }}>
          <button data-testid="link-week" onClick={() => nav.go("run:plan", {})} style={{ minHeight: 44, color: COLORS.accent, fontSize: 13 }}>
            All weeks
          </button>
          <button data-testid="link-changes" onClick={() => nav.go("plan:changes", {})} style={{ minHeight: 44, color: COLORS.accent, fontSize: 13 }}>
            What changed and why
          </button>
        </div>
      )}
    </>
  );
}

export function PlanHome({ nav }) {
  const [data, refresh] = usePlanData(nav);
  const [afterRun, setAfterRun] = useState(false);
  // The warm-up changes in the cold, so read the weather cache as Run home does.
  const [tempC, setTempC] = useState(null);
  useEffect(() => {
    loadTempC().then(setTempC).catch(() => setTempC(null));
  }, [nav.reloadKey]);
  useEffect(() => {
    listActivities()
      .then((l) => ranWithinHours(2, l))
      .then(setAfterRun)
      .catch(() => setAfterRun(false));
  }, [nav.reloadKey]);

  return (
    <div data-testid="plan-home" style={{ padding: "28px 20px 48px" }}>
      <ModeHeader mode={nav.mode} onModeChange={nav.setMode} onViewSettings={nav.openSettings} />
      {!data ? (
        <Loading />
      ) : (
        <>
          <SetupSteps data={data} nav={nav} />
          <CoachHome data={data} nav={nav} afterRun={afterRun} tempC={tempC} refresh={refresh} />
          <Label>Reminders</Label>
          <RemindersCard nav={nav} />
          <div style={{ ...st.body(), fontSize: 11.5, marginTop: 16 }}>
            This app gives general training information. It is not medical advice. Stop and get help if you feel pain, chest pain, faintness or very short of breath.
          </div>
        </>
      )}
    </div>
  );
}


