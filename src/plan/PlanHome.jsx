import { useEffect, useState } from "react";
import { Play, Dumbbell, Check, CalendarDays, Trophy, ClipboardList, History, ChevronRight, Activity, Sparkles } from "lucide-react";
import { hexToRgba, COLORS } from "../theme.js";
import { ModeHeader } from "../modes/ModeHeader.jsx";
import * as engine from "../run/engine.js";
import { KEYS, getKey, setKey, getRunSettings, setRunSettings, listActivities } from "../shared/store.js";
import { todayInfoFor, gymLabel, GYM_TYPE_LABEL, saveMasterAndRebuild, ranWithinHours } from "./planState.js";
import { st, oswald, Card, Label, Btn, Chip, Row, WorkoutShape, StepsList, Notice, LinkRow, WarmupBlock, dayLine, usePlanData, Loading, WEEK_ORDER, DAY_SHORT, DAY_LONG } from "./ui.jsx";
import { targetMinutesNote } from "./planText.js";
import { loadTempC, warmupContext } from "../runui/RunHome.jsx";
import { loadRecoveryMap } from "../lib/recovery.js";
import { BodySide } from "../components/BodyMap.jsx";
import { STAGE_COLORS } from "../theme.js";
import { readinessGroups, readinessLines, coachMessage, upcoming } from "./coach.js";
import { MissedBanner, TodaySessions, BigActions, WeekRow, DaySheet } from "./HomeToday.jsx";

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
      <div style={{ width: 112, flexShrink: 0, display: "flex", gap: 4 }} aria-hidden="true">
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

/* Skid Marks Wrapped: a big card in December, a small link the rest of the year. */
function WrappedTeaser({ today, nav }) {
  const year = String(today).slice(0, 4);
  const december = String(today).slice(5, 7) === "12";
  if (!december) {
    return (
      <LinkRow testId="link-wrapped" onClick={() => nav.go("plan:wrapped", {})} icon={<Sparkles size={17} color={COLORS.accent} />}>
        Your {year} so far: Wrapped
      </LinkRow>
    );
  }
  return (
    <button
      data-testid="link-wrapped"
      onClick={() => nav.go("plan:wrapped", {})}
      style={{ display: "flex", alignItems: "center", gap: 12, width: "100%", textAlign: "left", padding: "14px 16px", marginBottom: 12, borderRadius: 14, border: `1px solid ${COLORS.accent}`, background: `linear-gradient(120deg, ${hexToRgba(COLORS.accent, 0.28)}, ${hexToRgba(COLORS.trend, 0.12)})`, color: COLORS.text }}
    >
      <Sparkles size={26} color={COLORS.accent} />
      <span style={{ flex: 1 }}>
        <span style={{ display: "block", fontFamily: oswald, textTransform: "uppercase", letterSpacing: 1, fontSize: 18 }}>Your {year} Wrapped</span>
        <span style={{ display: "block", fontSize: 13, color: COLORS.textDim, marginTop: 2 }}>Your year in runs, lifts and leg days. Tap to see it.</span>
      </span>
      <ChevronRight size={18} color={COLORS.accent} />
    </button>
  );
}

/* Version 2.7: today first, big actions, the week, then the body map. */
function CoachHome({ data, nav, afterRun, tempC, refresh }) {
  const [dates, setDates] = useState(null);
  const [sheetDay, setSheetDay] = useState(null);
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
  const { plan, master, today } = data;
  const hasWeek = !!(plan || (master && master.use));
  const groups = readinessGroups(dates || {});
  const info = todayInfoFor(plan, today, master);
  const items = upcoming(plan, master, today, 1);
  const ended = plan && !info.day && today >= plan.startIso;
  const msg = ended
    ? { headline: "Plan finished", lines: ["Your plan has ended. Choose a new goal in Your goal."] }
    : coachMessage({ info, plan, today, groups, next: items[0], label: (g) => g.name || GYM_TYPE_LABEL[g.type] || "Gym" });
  const showMap = !(nav.settings && nav.settings.showBodyMap === false);
  return (
    <>
      {hasWeek && <CoachHeadline msg={{ ...msg, lines: msg.lines.slice(0, 2) }} today={today} />}
      {plan && <MissedBanner plan={plan} today={today} nav={nav} onChanged={refresh} />}
      {hasWeek && <TodaySessions info={info} data={data} tempC={tempC} onOpenDay={setSheetDay} />}
      {hasWeek && <BigActions info={info} nav={nav} today={today} onOpenDay={setSheetDay} />}
      <NiggleFollowUp data={data} nav={nav} />
      <ConflictNotice data={data} nav={nav} refresh={refresh} />
      {hasWeek && (
        <>
          <div style={{ ...st.label(), marginBottom: 6 }}>{plan && today < plan.startIso ? "First week · tap a day to change it" : "This week · tap a day to change it"}</div>
          <WeekRow data={data} onOpenDay={setSheetDay} />
        </>
      )}
      {showMap && dates && <BodyCard groups={groups} nav={nav} />}
      <WrappedTeaser today={today} nav={nav} />
      <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "center", gap: "4px 16px", margin: "4px 0 10px" }}>
        <button data-testid="link-your-week" onClick={() => nav.go("plan:your-week", {})} style={{ minHeight: 44, color: COLORS.accent, fontSize: 13 }}>
          Your week
        </button>
        <button data-testid="link-setup" onClick={() => nav.go("plan:setup", {})} style={{ minHeight: 44, color: COLORS.accent, fontSize: 13 }}>
          {plan ? `Goal: ${plan.goalName}` : "Your goal"}
        </button>
        {plan && (
          <button data-testid="link-week" onClick={() => nav.go("run:plan", {})} style={{ minHeight: 44, color: COLORS.accent, fontSize: 13 }}>
            All weeks
          </button>
        )}
        {plan && (
          <button data-testid="link-changes" onClick={() => nav.go("plan:changes", {})} style={{ minHeight: 44, color: COLORS.accent, fontSize: 13 }}>
            What changed
          </button>
        )}
      </div>
      {sheetDay && <DaySheet iso={sheetDay} data={data} nav={nav} onClose={() => setSheetDay(null)} onChanged={refresh} />}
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
          <div style={{ ...st.body(), fontSize: 11.5, marginTop: 16 }}>
            This app gives general training information. It is not medical advice. Stop and get help if you feel pain, chest pain, faintness or very short of breath.
          </div>
        </>
      )}
    </div>
  );
}


