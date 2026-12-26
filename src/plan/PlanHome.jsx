import { useEffect, useState } from "react";
import { Footprints, Play, Dumbbell, Check, CalendarDays, Trophy, ClipboardList, History, ChevronRight, Activity } from "lucide-react";
import { hexToRgba, COLORS } from "../theme.js";
import { ModeHeader } from "../modes/ModeHeader.jsx";
import * as engine from "../run/engine.js";
import { KEYS, getKey, setKey, getRunSettings, setRunSettings, listActivities } from "../shared/store.js";
import { todayInfoFor, gymLabel, GYM_TYPE_LABEL, saveMasterAndRebuild, ranWithinHours } from "./planState.js";
import { st, oswald, Card, Label, Btn, Chip, Row, WorkoutShape, StepsList, Notice, LinkRow, WarmupBlock, dayLine, usePlanData, Loading, WEEK_ORDER, DAY_SHORT, DAY_LONG } from "./ui.jsx";
import { targetMinutesNote } from "./planText.js";
import { BETA_ISSUES_URL } from "../runui/RunHome.jsx";
import { readinessGroups, readyMessage } from "./coach.js";
import { StatsPanel } from "../components/StatsPanel.jsx";
import { ActivityPanel } from "../components/ActivityPanel.jsx";
import { QuickRunLog, WeekCard, useRecoveryMap } from "./QuickLog.jsx";
import { GuideBar } from "./GuideBar.jsx";

/* ---------------------------------------------------------------
   HOME (versions 2.9 and 2.10; the mode id stays "plan")

   How ready your body is (from the muscle map), two big buttons (Log a
   run, Log a lift), this week as counts, the body map, and links to
   Your week and the optional running guide. No fixed days.
   Version 2.10: Run home is gone. Its links (GPS, import, guide weeks,
   run progress, watch and data) are here.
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

/* One setup step: your week (how many days you lift and run). The
   running guide is optional (version 2.9). */
function SetupSteps({ data, nav }) {
  const hasWeek = !!(data.master && data.master.use);
  if (!hasWeek) {
    return (
      <Card testId="setup-week" accent>
        <div style={st.title(18)}>Set up your week</div>
        <div style={{ ...st.body(), margin: "6px 0 12px" }}>Say how many days a week you lift and run.</div>
        <Btn testId="setup-week-go" onClick={() => nav.go("plan:your-week", {})}>
          Set up my week
        </Btn>
      </Card>
    );
  }
  return null;
}

/* Version 2.9: how ready the body is, two big buttons, this week as
   counts, and the body map. No fixed days: the user trains when it suits. */
function CoachHome({ data, nav, refresh }) {
  const [tick, setTick] = useState(0);
  const [logging, setLogging] = useState(false);
  const dates = useRecoveryMap(`${nav.reloadKey}|${tick}`);
  const { plan, master, profile } = data;
  const hasWeek = !!(plan || (master && master.use));
  const units = profile && profile.units === "mi" ? "mi" : "km";
  const groups = readinessGroups(dates || {});
  const msg = readyMessage(groups);
  const runs = !master || master.use !== "lift";
  const lifts = !master || master.use !== "run";
  const reload = `${nav.reloadKey}|${tick}`;
  const big = { minHeight: 84, borderRadius: 16, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 6, fontFamily: oswald, fontSize: 15, textTransform: "uppercase", letterSpacing: 0.6, padding: "10px 6px", boxSizing: "border-box" };
  return (
    <>
      {hasWeek && dates && <CoachHeadline msg={msg} today={data.today} />}
      {logging ? (
        <div style={{ marginBottom: 14 }}>
          <QuickRunLog units={units} nav={nav} startOpen testId="plan-quick-log" onSaved={() => { setTick((n) => n + 1); refresh && refresh(); }} />
          <button data-testid="plan-quick-close" onClick={() => setLogging(false)} style={{ minHeight: 44, color: COLORS.textDim, fontSize: 13, width: "100%" }}>
            Close
          </button>
        </div>
      ) : (
        <div data-testid="big-actions" style={{ display: "grid", gridTemplateColumns: runs && lifts ? "1fr 1fr" : "1fr", gap: 8, marginBottom: 14 }}>
          {runs && (
            <button data-testid="act-log-run" onClick={() => setLogging(true)} style={{ ...big, background: COLORS.accent, color: COLORS.onAccent, border: "none" }}>
              <Footprints size={24} />
              Log a run
            </button>
          )}
          {lifts && (
            <button data-testid="act-log-lift" onClick={() => nav.openLiftScreen("startChoice")} style={{ ...big, background: runs ? COLORS.surface : COLORS.accent, color: runs ? COLORS.text : COLORS.onAccent, border: runs ? `1px solid ${COLORS.line}` : "none" }}>
              <Dumbbell size={24} color={runs ? COLORS.accent : COLORS.onAccent} />
              Log a lift
            </button>
          )}
        </div>
      )}
      {runs && !logging && (
        <div style={{ display: "flex", justifyContent: "center", flexWrap: "wrap", gap: "0 18px", marginTop: -6, marginBottom: 8 }}>
          <button data-testid="free-run" onClick={() => nav.go("run:record", { mode: "free" })} style={{ minHeight: 44, color: COLORS.accent, fontFamily: oswald, fontSize: 12.5, textTransform: "uppercase", letterSpacing: 0.6 }}>
            Record with GPS
          </button>
          <button data-testid="log-run-free" onClick={() => nav.go("run:log", {})} style={{ minHeight: 44, color: COLORS.accent, fontFamily: oswald, fontSize: 12.5, textTransform: "uppercase", letterSpacing: 0.6 }}>
            Import a file
          </button>
        </div>
      )}
      <NiggleFollowUp data={data} nav={nav} />
      {/* Version 2.11.4: the guide runs of this week are a bar near the top.
          The body map is no longer on Home. It stays on the Lift tab. */}
      {runs && plan && !logging && <GuideBar plan={plan} today={data.today} units={units} nav={nav} onLog={() => { setLogging(true); if (typeof window !== "undefined" && window.scrollTo) window.scrollTo(0, 0); }} />}
      {hasWeek && <WeekCard reloadKey={reload} settings={nav.settings} units={units} nav={nav} hideGuideStart={!!(runs && plan)} />}
      {/* Version 2.11.3: the stats and the cardio log moved here from the Lift home. */}
      {lifts && <StatsPanel settings={nav.settings} reloadKey={reload} open={(id) => nav.openLiftScreen(id)} />}
      <div data-testid="home-cardio" style={{ marginBottom: 8 }}>
        <ActivityPanel onChanged={() => { setTick((n) => n + 1); refresh && refresh(); }} />
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "center", gap: "4px 16px", margin: "4px 0 10px" }}>
        <button data-testid="link-your-week" onClick={() => nav.go("plan:your-week", {})} style={{ minHeight: 44, color: COLORS.accent, fontSize: 13 }}>
          Your week
        </button>
        {runs && (
          <button data-testid="link-setup" onClick={() => nav.go("plan:setup", {})} style={{ minHeight: 44, color: COLORS.accent, fontSize: 13 }}>
            {plan ? `Guide: ${plan.goalName}` : "Running guide (optional)"}
          </button>
        )}
        {plan && (
          <button data-testid="link-week" onClick={() => nav.go("run:plan", {})} style={{ minHeight: 44, color: COLORS.accent, fontSize: 13 }}>
            Guide weeks
          </button>
        )}
        {runs && (
          <button data-testid="link-run:progress" onClick={() => nav.go("run:progress", {})} style={{ minHeight: 44, color: COLORS.accent, fontSize: 13 }}>
            Run progress
          </button>
        )}
        <button data-testid="link-shared:data" onClick={() => nav.go("shared:data", {})} style={{ minHeight: 44, color: COLORS.accent, fontSize: 13 }}>
          Watch and data
        </button>
      </div>
      {runs && (
        <div data-testid="run-beta" style={{ ...st.body(), fontSize: 11.5, textAlign: "center", marginBottom: 6 }}>
          The run tools (GPS, the guide, the watch) are in beta. Tell us what does not work on{" "}
          <a href={BETA_ISSUES_URL} target="_blank" rel="noreferrer" style={{ color: COLORS.accent }}>GitHub</a>.
        </div>
      )}
    </>
  );
}

export function PlanHome({ nav }) {
  const [data, refresh] = usePlanData(nav);

  return (
    <div data-testid="plan-home" style={{ padding: "28px 20px 48px" }}>
      <ModeHeader mode={nav.mode} onModeChange={nav.setMode} onViewSettings={nav.openSettings} />
      {!data ? (
        <Loading />
      ) : (
        <>
          <SetupSteps data={data} nav={nav} />
          <CoachHome data={data} nav={nav} refresh={refresh} />
          <div style={{ ...st.body(), fontSize: 11.5, marginTop: 16 }}>
            This app gives general training information. It is not medical advice. Stop and get help if you feel pain, chest pain, faintness or very short of breath.
          </div>
        </>
      )}
    </div>
  );
}


