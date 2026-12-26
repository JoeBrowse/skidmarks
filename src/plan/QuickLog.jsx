import { useEffect, useState } from "react";
import { ChevronRight, Footprints, Check } from "lucide-react";
import { COLORS, STAGE_COLORS, hexToRgba } from "../theme.js";
import * as engine from "../run/engine.js";
import { saveRun, listActivities, getKey, KEYS } from "../shared/store.js";
import { loadRecoveryMap } from "../lib/recovery.js";
import { BodySide } from "../components/BodyMap.jsx";
import { loadPlanState, markDone, localToday } from "./planState.js";
import { readinessGroups, readinessLines } from "./coach.js";
import { guideRunFor, weekTally } from "./weekTally.js";
import { typedStart } from "../runui/logRun.js";
import { quickRunCheck, quickRunResult } from "./quickLog.js";
import { effortWord } from "./runStart.js";
import { Slider } from "./RunStart.jsx";
import { st, oswald, Btn, Chip, Notice } from "./ui.jsx";

/* ---------------------------------------------------------------
   QUICK LOG AND THE BODY CARD (version 2.9; spec v1.1 section 13)

   - <QuickRunLog>: one big "Log a run" button. It opens three sliders
     (distance, time, effort) and a day (today, yesterday, 2 days ago).
     Save writes one run with store.saveRun. When a running guide is
     on, the run counts as one of this week's guide runs, on any day.
   - <BodyCard>: the muscle map (fatigue), small, with one line for
     each stage. It updates from logged lifts and runs. A run that is
     very hard (RPE 9+) or long (RPE × minutes 450+) counts as hard.
   - <WeekCard>: this week's runs, lifts and distance, quietly.

   The values are information only. They cannot predict injury.
--------------------------------------------------------------- */

const MI = 1.609344;
const DAY_CHIPS = [
  { off: 0, label: "Today" },
  { off: -1, label: "Yesterday" },
  { off: -2, label: "2 days ago" },
];

export function useRecoveryMap(reloadKey) {
  const [dates, setDates] = useState(null);
  useEffect(() => {
    let off = false;
    const load = () => loadRecoveryMap().then((m) => !off && setDates(m)).catch(() => !off && setDates({}));
    load();
    // The stages are in hours: move the map on by itself.
    const id = setInterval(load, 60000);
    return () => {
      off = true;
      clearInterval(id);
    };
  }, [reloadKey]);
  return dates;
}

export function BodyCard({ dates, nav, testId = "body-card" }) {
  if (!dates) return null;
  const groups = readinessGroups(dates);
  const lines = readinessLines(groups);
  return (
    <button
      data-testid={testId}
      onClick={() => nav.go("plan:body", {})}
      aria-label="Muscle readiness. Open the body map."
      style={{ display: "flex", gap: 12, alignItems: "center", width: "100%", textAlign: "left", background: COLORS.surface, border: `1px solid ${COLORS.line}`, borderRadius: 16, padding: 12, marginBottom: 12, color: COLORS.text, boxSizing: "border-box" }}
    >
      <div style={{ width: 112, flexShrink: 0, display: "flex", gap: 4 }} aria-hidden="true">
        <BodySide label="Front" view="front" stages={groups.stages} selected={null} onSelect={() => {}} compact />
        <BodySide label="Back" view="back" stages={groups.stages} selected={null} onSelect={() => {}} compact />
      </div>
      <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 10, minWidth: 0 }}>
        <div style={{ ...st.label() }}>How tired are you?</div>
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

export function QuickRunLog({ units = "km", nav, onSaved, startOpen = false, testId = "quick-log" }) {
  const [open, setOpen] = useState(startOpen);
  const [dist, setDist] = useState(units === "mi" ? 3 : 5);
  const [sec, setSec] = useState(30 * 60);
  const [rpe, setRpe] = useState(5);
  const [dayOff, setDayOff] = useState(0);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(null);
  const [error, setError] = useState("");
  const check = quickRunCheck({ dist, sec, units });

  async function save() {
    if (!check.ok) return setError(check.error);
    setBusy(true);
    setError("");
    try {
      const iso = engine.addDays(localToday(), dayOff);
      const record = await saveRun({ type: "run", startedAt: typedStart(iso), durationSec: check.sec, km: check.km, rpe, origin: "quick", recordedWith: "quick" });
      // A guide is optional. When there is one, any run this week counts.
      try {
        const state = await loadPlanState();
        const g = guideRunFor(state.plan, record.date);
        if (g) await markDone(g.iso, record.id);
      } catch (e) {
        /* the run is saved; the guide mark is extra */
      }
      setDone({ record, ...quickRunResult(record) });
      setOpen(false);
      if (onSaved) onSaved(record);
    } catch (e) {
      setError("The app cannot save the run. Try again.");
    }
    setBusy(false);
  }

  if (!open) {
    return (
      <div data-testid={testId}>
        <button
          data-testid={`${testId}-open`}
          onClick={() => { setDone(null); setOpen(true); }}
          style={{ width: "100%", minHeight: 96, borderRadius: 20, background: COLORS.accent, color: COLORS.onAccent, border: "none", display: "flex", alignItems: "center", justifyContent: "center", gap: 12, fontFamily: oswald, fontSize: 26, letterSpacing: 1.5, textTransform: "uppercase", boxShadow: `0 0 0 6px ${hexToRgba(COLORS.accent, 0.14)}` }}
        >
          <Footprints size={30} /> Log a run
        </button>
        {done && (
          <div data-testid={`${testId}-done`} style={{ marginTop: 12 }}>
            <Notice tone="ok" title="Run saved">
              {engine.fmtKm(done.record.distance, units)} in {engine.fmtTime(done.record.minutes * 60 + done.record.seconds)}. {done.text}
            </Notice>
          </div>
        )}
      </div>
    );
  }

  const shownKm = units === "mi" ? dist * MI : dist;
  return (
    <div data-testid={testId} style={{ background: COLORS.surface, border: `1px solid ${COLORS.accent}`, borderRadius: 20, padding: 16 }}>
      <div style={{ ...st.title(18), marginBottom: 12 }}>Log a run</div>
      <Slider label="Distance" testId={`${testId}-dist`} min={0.5} max={units === "mi" ? 26 : 42} step={0.1} value={dist} onChange={setDist} text={engine.fmtKm(shownKm, units)} />
      <Slider label="Time" testId={`${testId}-time`} min={60} max={5 * 3600} step={15} value={sec} onChange={setSec} text={engine.fmtTime(sec)} />
      <div style={{ ...st.body(), fontSize: 12, marginTop: -8, marginBottom: 12 }}>Pace: {check.ok ? engine.fmtPace(check.sec / check.km, units) : "—"}</div>
      <Slider label="Effort (RPE)" testId={`${testId}-rpe`} min={1} max={10} step={1} value={rpe} onChange={setRpe} text={`${rpe} · ${effortWord(rpe)}`} />
      <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 12 }}>
        {DAY_CHIPS.map((d) => (
          <Chip key={d.off} testId={`${testId}-day-${-d.off}`} active={dayOff === d.off} onClick={() => setDayOff(d.off)}>
            {d.label}
          </Chip>
        ))}
      </div>
      {error && <div style={{ ...st.body(), color: COLORS.bad, marginBottom: 8 }}>{error}</div>}
      {!check.ok && !error && <div style={{ ...st.body(), color: COLORS.bad, marginBottom: 8 }}>{check.error}</div>}
      <Btn testId={`${testId}-save`} disabled={busy || !check.ok} onClick={save}>
        <Check size={18} /> {busy ? "Saving…" : "Save the run"}
      </Btn>
      <div style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: 4, marginTop: 8 }}>
        <button data-testid={`${testId}-cancel`} onClick={() => setOpen(false)} style={{ minHeight: 44, color: COLORS.textDim, fontSize: 13 }}>
          Cancel
        </button>
        {nav && (
          <button data-testid={`${testId}-more`} onClick={() => nav.go("run:log", {})} style={{ minHeight: 44, color: COLORS.accent, fontSize: 13 }}>
            Record with GPS or import a file
          </button>
        )}
      </div>
    </div>
  );
}

/* This week, quietly: runs, lifts, distance. The guide distance is a rough aim. */
export function WeekCard({ reloadKey, settings, units = "km", nav, testId = "week-card" }) {
  const [t, setT] = useState(null);
  useEffect(() => {
    let off = false;
    (async () => {
      const [acts, master, state] = await Promise.all([listActivities(settings), getKey(KEYS.masterPlan, null), loadPlanState()]);
      const today = localToday();
      if (!off) setT(weekTally({ acts, today, master: master || {}, plan: state.plan }));
    })().catch(() => !off && setT(null));
    return () => {
      off = true;
    };
  }, [reloadKey]);
  if (!t) return null;
  const cell = (label, value, sub, id) => (
    <div data-testid={`${testId}-${id}`} style={{ flex: 1, minWidth: 0 }}>
      <div style={st.label()}>{label}</div>
      <div style={{ ...st.mono(20), color: COLORS.text }}>{value}</div>
      {sub && <div style={{ ...st.body(), fontSize: 11.5 }}>{sub}</div>}
    </div>
  );
  return (
    <div data-testid={testId} style={{ background: COLORS.surface, border: `1px solid ${COLORS.line}`, borderRadius: 16, padding: 12, marginBottom: 12 }}>
      <div style={{ ...st.label(), marginBottom: 8 }}>This week</div>
      <div style={{ display: "flex", gap: 10 }}>
        {t.runTarget > 0 && cell("Runs", `${t.runs}/${t.runTarget}`, null, "runs")}
        {t.liftTarget > 0 && cell("Lifts", `${t.lifts}/${t.liftTarget}`, null, "lifts")}
        {cell("Distance", engine.fmtKm(t.km, units), t.guideKm ? `Guide: about ${engine.fmtKm(t.guideKm, units)}` : null, "km")}
      </div>
      {t.guideStartIso && (
        <div data-testid={`${testId}-guide-start`} style={{ ...st.body(), fontSize: 12, marginTop: 6 }}>
          Your guide starts on {engine.fmtDate(t.guideStartIso)}.
        </div>
      )}
      {!t.hasGuide && t.runTarget > 0 && nav && (
        <button data-testid={`${testId}-guide`} onClick={() => nav.go("plan:setup", {})} style={{ minHeight: 44, color: COLORS.accent, fontSize: 13, marginTop: 4 }}>
          Want a running guide? It is optional
        </button>
      )}
    </div>
  );
}
