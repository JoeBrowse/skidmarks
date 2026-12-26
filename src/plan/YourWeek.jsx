import { useEffect, useMemo, useState } from "react";
import { COLORS } from "../theme.js";
import { KEYS, getKey, setKey } from "../shared/store.js";
import { saveMasterAndRebuild, loadPlanState } from "./planState.js";
import { RemindersCard } from "./Reminders.jsx";
import { Screen, Btn, Chip, Label, Notice, Loading, st } from "./ui.jsx";
import { toMasterRecord, toProfilePatch, usesRun, usesLift, normaliseUse, ROLLING, defaultFreq, weekFromFreq, freqToAnswers } from "./weekSetup.js";

/* ---------------------------------------------------------------
   YOUR WEEK (version 2.9; spec v1.1 section 13)

   Two questions, no fixed days:
     - "How many days will you lift per week?" 1 to 7, or Rolling
       (1 on 1 off, 2 on 1 off, 3 on 1 off).
     - "How many days do you run per week?" 1 to 7.
   The user sets the lift programme in Lift (their own, or a preset).
   There is no week of 7 rows and no long-run day: the user trains on
   any day and logs it. Save writes the master week (weekFromFreq).

   <YourWeek use prevMaster profile onSave={(answers, week) => ...} />
   The first-open flow and the "plan:your-week" screen use it.
--------------------------------------------------------------- */

const COUNTS = [1, 2, 3, 4, 5, 6, 7];

function CountPicker({ value, onChange, testId, extra }) {
  return (
    <div data-testid={testId} style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
      {COUNTS.map((n) => (
        <Chip key={n} testId={`${testId}-${n}`} active={value === n} onClick={() => onChange(n)} style={{ minWidth: 44, justifyContent: "center" }}>
          {n}
        </Chip>
      ))}
      {extra}
    </div>
  );
}

export function YourWeek({ use, prevMaster, profile, onSave, saveLabel = "Save my week", busy }) {
  const [freq, setFreq] = useState(() => defaultFreq(use, prevMaster));
  const u = freq.use;
  const week = useMemo(() => weekFromFreq(freq), [freq]);
  const answers = useMemo(() => freqToAnswers(freq, profile || {}), [freq, profile]);
  const set = (patch) => setFreq((f) => ({ ...f, ...patch }));
  const sessions = week.runDays.length + week.liftPerWeek;
  const rollingOn = !!freq.rolling;

  return (
    <div data-testid="your-week">
      {usesLift(u) && (
        <>
          <Label style={{ marginTop: 0 }}>How many days will you lift per week?</Label>
          <CountPicker
            testId="week-lift-count"
            value={rollingOn ? null : freq.liftPerWeek}
            onChange={(n) => set({ liftPerWeek: n, rolling: null })}
            extra={
              <Chip testId="week-lift-rolling" active={rollingOn} onClick={() => set({ rolling: freq.rolling || "2-1" })}>
                Rolling
              </Chip>
            }
          />
          {rollingOn && (
            <div data-testid="week-rolling" style={{ display: "grid", gap: 6, marginTop: 8 }}>
              {ROLLING.map((r) => (
                <Chip key={r.id} testId={`week-rolling-${r.id}`} active={freq.rolling === r.id} onClick={() => set({ rolling: r.id })} style={{ textAlign: "left", borderRadius: 12, padding: "10px 14px" }}>
                  <span style={{ display: "block", fontSize: 14 }}>{r.label}</span>
                  <span style={{ display: "block", ...st.body(), fontSize: 12 }}>{r.detail}</span>
                </Chip>
              ))}
            </div>
          )}
          <div style={{ ...st.body(), fontSize: 12, marginTop: 6 }}>
            {rollingOn ? "Rolling: your cycle repeats, whatever the weekday. " : ""}Set your programme in Lift. Enter your own, or pick a preset.
          </div>
        </>
      )}

      {usesRun(u) && (
        <>
          <Label style={usesLift(u) ? undefined : { marginTop: 0 }}>How many days do you run per week?</Label>
          <CountPicker testId="week-run-count" value={freq.runPerWeek} onChange={(n) => set({ runPerWeek: n })} />
          <div style={{ ...st.body(), fontSize: 12, marginTop: 6 }}>Run on any days that suit you. One run each week can be a little longer.</div>
        </>
      )}

      {week.warnings.map((w, i) => (
        <Notice key={i} testId="week-warning">
          {w}
        </Notice>
      ))}

      <div style={{ marginTop: 16 }}>
        <Btn testId="week-save" disabled={busy || sessions === 0} onClick={() => onSave(answers, week)}>
          {busy ? "Saving…" : saveLabel}
        </Btn>
      </div>
    </div>
  );
}

/* Saves the answers and the week. Returns the master record. */
export async function saveYourWeek(answers, week, { rebuild = false } = {}) {
  const [prevMaster, prevProfile] = await Promise.all([getKey(KEYS.masterPlan, null), getKey(KEYS.runProfile, null)]);
  const master = toMasterRecord(week, answers, prevMaster || {});
  const profile = { ...(prevProfile || {}), ...toProfilePatch(answers, prevProfile || {}) };
  await setKey(KEYS.runProfile, profile);
  if (rebuild && usesRun(answers.use) && profile.onboarded) {
    const state = await loadPlanState();
    if (state.plan) {
      await saveMasterAndRebuild(master, { message: "Your week changed. The plan was made again." });
      return master;
    }
  }
  await setKey(KEYS.masterPlan, master);
  return master;
}

/* plan:your-week. params: { use } (from Settings). */
export function YourWeekScreen({ nav }) {
  const params = nav.params || {};
  const [ctx, setCtx] = useState(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    Promise.all([getKey(KEYS.masterPlan, null), getKey(KEYS.runProfile, null)]).then(([master, profile]) => setCtx({ master, profile }));
  }, []);
  const use = normaliseUse(params.use) || (ctx && ((ctx.master && ctx.master.use) || (ctx.profile && ctx.profile.use))) || "both";
  if (!ctx) return <Screen title="Your week" onBack={nav.back}><Loading /></Screen>;

  async function save(answers, week) {
    setBusy(true);
    await saveYourWeek(answers, week, { rebuild: true });
    setBusy(false);
    nav.reload();
    nav.back();
  }

  return (
    <Screen title="Your week" onBack={nav.back} testId="your-week-screen">
      <div style={{ ...st.body(), marginBottom: 14 }}>
        You use Skid Marks for {use === "both" ? "running and lifting" : use === "run" ? "running" : "lifting"}. Say how often you train. Train on any day that suits you.
      </div>
      <YourWeek key={use} use={use} prevMaster={ctx.master} profile={ctx.profile} onSave={save} busy={busy} />
      <Label>Reminders</Label>
      <RemindersCard nav={nav} />
    </Screen>
  );
}
