import { useEffect, useState } from "react";
import { COLORS } from "../theme.js";
import * as engine from "../run/engine.js";
import { KEYS, getKey, setKey, getRaces } from "../shared/store.js";
import { previewPlan, rebuildPlan, localToday } from "./planState.js";
import { Screen, Card, Btn, Chip, Label, Segmented, TickBox, Notice, Loading, st, niceDates } from "./ui.jsx";
import { DISCLAIMER } from "./PlanSetup.jsx";
import { START_GOALS, effortWord, estimateWeeklyKm, readRecentRun, runStartProfile, buildUpSummary, HARD_EFFORT_RPE } from "./runStart.js";
import { runPattern } from "./weekSetup.js";
import { parseTyped, stepValue } from "./quickLog.js";

/* ---------------------------------------------------------------
   RUN START (version 2.9; spec v1.1 section 13). Screen "plan:setup".

   Step 1 "You now": a recent run (distance, time and effort, with
   sliders) or "I do not run yet", and the distance a week now.
   Step 2 "Your goal": what you train for (optional race date).
   Step 3 "Your build-up": the rough weekly build-up and a suggested
   week, shown once. The medical note, then Save.

   The full wizard (goal time, units, heart rate) stays on
   "plan:setup-advanced".
--------------------------------------------------------------- */

const fmtMin = (sec) => engine.fmtTime(Math.round(sec));

/* A slider with fine control (version 2.10): − and + move one step, and a
   tap on the value opens a box to type it. `kind` says how to read typed
   text (quickLog.js parseTyped): "dist", "time" or "int". With no kind,
   the value cannot be typed. */
export function Slider({ label, value, min, max, step, onChange, testId, text, kind }) {
  const [typing, setTyping] = useState(null); // null, or the text in the box
  const [bad, setBad] = useState(false);
  const tid = (s) => (testId ? `${testId}-${s}` : undefined);
  const set = (v) => onChange(Math.min(max, Math.max(min, v)));
  function commit() {
    const v = parseTyped(kind, typing);
    if (v === null) {
      setBad(true);
      return;
    }
    setBad(false);
    setTyping(null);
    set(v);
  }
  const small = { width: 44, height: 44, flexShrink: 0, borderRadius: 10, border: `1px solid ${COLORS.line}`, background: COLORS.surfaceRaised, color: COLORS.text, fontSize: 20, lineHeight: 1 };
  const hint = kind === "time" ? "Type minutes, or min:sec, or h:min:sec" : kind === "int" ? "Type a whole number" : "Type a number";
  return (
    <div style={{ marginBottom: 14 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
        <span style={st.label()}>{label}</span>
        {typing === null ? (
          kind ? (
            <button data-testid={tid("value")} aria-label={`${label}: ${text}. Tap to type a value.`} onClick={() => setTyping("")} style={{ ...st.mono(18), color: COLORS.text, minHeight: 44, padding: "0 4px", borderBottom: `1px dashed ${COLORS.textDim}` }}>
              {text}
            </button>
          ) : (
            <span data-testid={tid("value")} style={{ ...st.mono(18), color: COLORS.text }}>{text}</span>
          )
        ) : (
          <input
            data-testid={tid("type")}
            aria-label={`${label}. ${hint}.`}
            autoFocus
            inputMode={kind === "time" ? "text" : "decimal"}
            placeholder={kind === "time" ? "45 or 25:30" : String(value)}
            value={typing}
            onChange={(e) => setTyping(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") commit();
              if (e.key === "Escape") setTyping(null);
            }}
            onBlur={() => (typing ? commit() : setTyping(null))}
            style={{ ...st.mono(16), width: 130, minHeight: 40, textAlign: "right", background: COLORS.surface, color: COLORS.text, border: `1px solid ${bad ? COLORS.bad : COLORS.accent}`, borderRadius: 8, padding: "0 8px" }}
          />
        )}
      </div>
      {typing !== null && <div style={{ ...st.body(), fontSize: 11.5, textAlign: "right", color: bad ? COLORS.bad : COLORS.textDim }}>{bad ? `Not a value. ${hint}.` : hint}</div>}
      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
        <button data-testid={tid("minus")} aria-label={`${label}: less`} onClick={() => set(stepValue(value, step, -1, min, max))} style={small}>
          −
        </button>
        <input data-testid={testId} aria-label={label} type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} style={{ flex: 1, minWidth: 0, height: 36, accentColor: COLORS.accent }} />
        <button data-testid={tid("plus")} aria-label={`${label}: more`} onClick={() => set(stepValue(value, step, 1, min, max))} style={small}>
          +
        </button>
      </div>
    </div>
  );
}

export function BuildUpCard({ sum, units = "km", testId = "build-up" }) {
  if (!sum) return null;
  const maxBar = Math.max(...sum.bars, 1);
  const k = (n) => engine.fmtKm(n, units);
  return (
    <Card accent testId={testId}>
      <div style={st.title(17)}>{sum.goalName}</div>
      <div style={{ ...st.body(), marginTop: 4 }}>
        A rough guide. Run when it suits you. Log your runs, and the app checks how your body copes.
      </div>
      <div aria-hidden="true" style={{ display: "flex", alignItems: "flex-end", gap: 2, height: 54, margin: "12px 0 6px" }}>
        {sum.bars.map((b, i) => (
          <div key={i} style={{ flex: 1, height: `${Math.max(6, (b / maxBar) * 100)}%`, borderRadius: 2, background: i + 1 === sum.peakWeek ? COLORS.accent : i === sum.raceBar ? COLORS.textDim : COLORS.surfaceRaised }} />
        ))}
      </div>
      <div data-testid={`${testId}-text`} style={{ ...st.text(), fontSize: 13.5, lineHeight: 1.5 }}>
        <div>Week 1: about {k(sum.startKm)} in total. Longest run about {k(sum.startLongKm)}.</div>
        {sum.perWeekKm > 0 && <div>Then add about {k(sum.perWeekKm)} a week, on average.</div>}
        {sum.cutbacks > 0 && <div>About every 4th week is easier, so that your body can adapt.</div>}
        <div>Biggest week: about {k(sum.peakKm)} (week {sum.peakWeek}). Longest run about {k(sum.peakLongKm)}.</div>
        {sum.raceIso && <div>{sum.raceLabel}: {engine.fmtDate(sum.raceIso)}. The last weeks are easier, so that you are fresh.</div>}
      </div>
      {sum.layout.length > 0 && (
        <>
          <div style={{ ...st.label(), marginTop: 12 }}>A week can look like this</div>
          <div data-testid={`${testId}-layout`} style={{ ...st.text(), fontSize: 13.5, lineHeight: 1.5, marginTop: 4 }}>
            {sum.layout.map((l) => (
              <div key={l.kind}>· {l.text}</div>
            ))}
            <div style={{ ...st.body(), fontSize: 12, marginTop: 4 }}>Put a rest day or an easy day between the harder runs.</div>
          </div>
        </>
      )}
    </Card>
  );
}

export function RunStart({ nav }) {
  const [ctx, setCtx] = useState(null);
  const [step, setStep] = useState(0);
  const [f, setF] = useState(null);
  const [preview, setPreview] = useState(null);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    (async () => {
      const [profile, master, races] = await Promise.all([getKey(KEYS.runProfile, null), getKey(KEYS.masterPlan, null), getRaces()]);
      const p = profile || {};
      const m = master || {};
      const runs = m.runPerWeek || (Array.isArray(m.runDays) ? m.runDays.length : 0) || 3;
      const rr = p.recentRun || {};
      const distKm = rr.km || p.resultKm || 5;
      const timeSec = rr.sec || p.resultSec || 1800;
      setCtx({ profile: p, master: { ...m, ...(Array.isArray(m.runDays) && m.runDays.length ? {} : runPattern(runs)) }, races: races || [], runs });
      setF({
        runsNow: p.fitnessSource === "new" ? false : true,
        distKm,
        timeSec,
        rpe: rr.rpe || 6,
        weeklyKm: Number.isFinite(Number(p.currentWeeklyKm)) && p.currentWeeklyKm > 0 ? Math.round(p.currentWeeklyKm) : estimateWeeklyKm(distKm, runs),
        weeklyTouched: Number(p.currentWeeklyKm) > 0,
        goal: START_GOALS.some((g) => g.id === p.goal) ? p.goal : "keepfit",
        raceDate: p.raceDate || "",
        units: p.units === "mi" ? "mi" : "km",
        consent: !!p.consentAt,
      });
    })();
  }, []);

  useEffect(() => {
    if (!f || !ctx || step !== 2) return;
    setPreview(null);
    setError("");
    const profile = runStartProfile(f, ctx.profile, ctx.master);
    previewPlan(profile, ctx.master, ctx.races, { seed: null })
      .then((r) => setPreview(r.plan))
      .catch((e) => setError(e.message || String(e)));
  }, [step]);

  if (!f || !ctx) return <Screen title="Running guide" onBack={nav.back}><Loading /></Screen>;

  const set = (patch) => setF((x) => {
    const n = { ...x, ...patch };
    // The weekly distance follows the recent run until the user moves it.
    if (!n.weeklyTouched && ("distKm" in patch)) n.weeklyKm = estimateWeeklyKm(n.distKm, ctx.runs);
    return n;
  });
  const recent = f.runsNow ? readRecentRun(f) : { ok: true };
  const G = engine.GOALS[f.goal];
  const sum = preview ? buildUpSummary(preview) : null;
  const units = f.units;
  const kmText = (km) => engine.fmtKm(km, units);
  const STEPS = ["You now", "Your goal", "Your build-up"];
  const canNext = step === 0 ? recent.ok : step === 1 ? !f.raceDate || f.raceDate > localToday() : !!preview && f.consent && !saving;

  async function save() {
    setSaving(true);
    const profile = runStartProfile(f, ctx.profile, ctx.master);
    const master = { ...ctx.master, use: profile.use };
    await setKey(KEYS.runProfile, profile);
    await setKey(KEYS.masterPlan, master);
    await rebuildPlan(profile, master, ctx.races, { seed: null, message: `New running guide: ${preview.goalName}.` });
    setSaving(false);
    nav.reload();
    nav.home();
  }

  return (
    <Screen title="Running guide" onBack={step ? () => setStep(step - 1) : nav.back} testId="run-start">
      <div style={{ display: "flex", gap: 4, marginBottom: 14 }}>
        {STEPS.map((s, i) => (
          <div key={s} style={{ flex: 1, height: 4, borderRadius: 2, background: i <= step ? COLORS.accent : COLORS.surfaceRaised }} />
        ))}
      </div>
      <div style={{ ...st.label(), marginBottom: 10 }}>
        Step {step + 1} of {STEPS.length} · {STEPS[step]}
      </div>

      {step === 0 && (
        <>
          <Segmented testId="start-runs-now" value={f.runsNow ? "yes" : "no"} onChange={(v) => set({ runsNow: v === "yes" })} options={[{ value: "yes", label: "I run now" }, { value: "no", label: "I do not run yet" }]} />
          <div style={{ height: 14 }} />
          {!f.runsNow ? (
            <div style={st.text()}>The guide starts with run/walk sessions and effort words. That is OK. Everyone starts somewhere.</div>
          ) : (
            <>
              <Label style={{ marginTop: 0 }}>A recent run</Label>
              <Card>
                <Slider label="Distance" testId="start-dist" min={0.5} max={42} step={0.5} value={f.distKm} onChange={(v) => set({ distKm: v })} text={kmText(f.distKm)} kind="dist" />
                <Slider label="Time" testId="start-time" min={300} max={6 * 3600} step={30} value={f.timeSec} onChange={(v) => set({ timeSec: v })} text={fmtMin(f.timeSec)} kind="time" />
                <div style={{ ...st.body(), fontSize: 12, marginTop: -6, marginBottom: 12 }}>
                  Pace: {engine.fmtPace(f.timeSec / Math.max(0.1, f.distKm), units)}
                </div>
                <Slider label="Effort (RPE)" testId="start-rpe" min={1} max={10} step={1} value={f.rpe} onChange={(v) => set({ rpe: v })} text={`${f.rpe} · ${effortWord(f.rpe)}`} kind="int" />
                {!recent.ok && <div style={{ ...st.body(), color: COLORS.bad }}>{recent.error}</div>}
                {recent.ok && f.rpe < HARD_EFFORT_RPE && <div style={{ ...st.body(), fontSize: 12 }}>An easy run does not show your race pace. The guide uses effort words.</div>}
              </Card>
              <Label>About how far do you run in a week now?</Label>
              <Card>
                <Slider label="Distance a week" testId="start-weekly" min={0} max={120} step={1} value={f.weeklyKm} onChange={(v) => set({ weeklyKm: v, weeklyTouched: true })} text={kmText(f.weeklyKm)} kind="dist" />
                <div style={{ ...st.body(), fontSize: 12 }}>Not sure? Keep the suggested value: your recent run × {ctx.runs} runs a week.</div>
              </Card>
            </>
          )}
          <div style={{ marginTop: 12 }}>
            <Segmented testId="start-units" value={f.units} onChange={(v) => set({ units: v })} options={[{ value: "km", label: "Kilometres" }, { value: "mi", label: "Miles" }]} />
          </div>
        </>
      )}

      {step === 1 && (
        <>
          <div style={{ ...st.body(), marginBottom: 10 }}>What do you train for? You can change this at any time.</div>
          <div style={{ display: "grid", gap: 6 }}>
            {START_GOALS.map((g) => (
              <Chip key={g.id} testId={`start-goal-${g.id}`} active={f.goal === g.id} onClick={() => set({ goal: g.id })} style={{ textAlign: "left", borderRadius: 12, padding: "10px 14px" }}>
                <span style={{ display: "block", fontSize: 14 }}>{g.label}</span>
                {g.detail && <span style={{ display: "block", ...st.body(), fontSize: 12 }}>{g.detail}</span>}
              </Chip>
            ))}
          </div>
          {G && !G.noDate && (
            <>
              <Label>Race date (optional)</Label>
              <input data-testid="start-race-date" type="date" value={f.raceDate} min={localToday()} onChange={(e) => set({ raceDate: e.target.value })} style={st.field()} />
              <div style={{ ...st.body(), fontSize: 12, marginTop: 4 }}>With no date, the guide takes about {G.defaultWeeks} weeks.</div>
            </>
          )}
        </>
      )}

      {step === 2 && (
        <>
          {error && <Notice tone="bad" title="The guide could not be made">{error}</Notice>}
          {!preview && !error && <Loading />}
          {sum && <BuildUpCard sum={sum} units={units} />}
          {preview && preview.warnings.filter((w) => !/^No recent result\. Paces are estimates/.test(w)).map((w, i) => (
            <Notice key={i} testId="start-warning">{niceDates(w)}</Notice>
          ))}
          <Label>Medical note</Label>
          <Card>
            <div style={{ ...st.text(), fontSize: 13, marginBottom: 8 }}>{DISCLAIMER}</div>
            <TickBox testId="start-consent" on={f.consent} onChange={(v) => set({ consent: v })}>
              I read this. I train at my own risk.
            </TickBox>
          </Card>
          <button data-testid="start-advanced" onClick={() => nav.go("plan:setup-advanced", {})} style={{ ...st.label(), color: COLORS.accent, minHeight: 44, padding: "0 2px", marginTop: 4 }}>
            More options (goal time, heart rate)
          </button>
        </>
      )}

      <div style={{ marginTop: 16 }}>
        {step < 2 ? (
          <Btn testId="start-next" disabled={!canNext} onClick={() => { setStep(step + 1); if (typeof window !== "undefined" && window.scrollTo) window.scrollTo(0, 0); }}>
            Next
          </Btn>
        ) : (
          <Btn testId="start-save" disabled={!canNext} onClick={save}>
            {saving ? "Saving…" : "Save my guide"}
          </Btn>
        )}
      </div>
    </Screen>
  );
}
