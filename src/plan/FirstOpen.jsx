import { useEffect, useState } from "react";
import { Check, ChevronLeft } from "lucide-react";
import { hexToRgba, COLORS } from "../theme.js";
import { KEYS, getKey } from "../shared/store.js";
import { Btn, Segmented, st, oswald } from "./ui.jsx";
import { YourWeek, saveYourWeek } from "./YourWeek.jsx";
import { WEB_LIMITS_SHORT, isWebApp } from "../lib/webApp.js";

/* ---------------------------------------------------------------
   FIRST OPEN (spec v1.1 section 1)

   When the app opens for the first time:
     1. "What do you want to use Skid Marks for?" Running, Lifting, Both.
     2. "Your week": the questions and the proposed week (YourWeek.jsx).
   Version 2.8.2 removed the tour cards. The owner will put a video here.
   In a browser, the week step shows the limits of the web version.
   Save writes the master week and run-profile.use. App.jsx then opens
   Plan (Both), Run (Running) or Lift (Lifting).

   Users who upgrade with old gym data never see this flow (App.jsx skips it).

   <FirstOpen onDone={({ use, appMode }) => ...} />
--------------------------------------------------------------- */

export const USE_CHOICES = [
  { id: "run", label: "Running", detail: "A running plan that fits your week. Record runs with voice cues. In beta." },
  { id: "lift", label: "Lifting", detail: "Log your sets, follow a programme and see your progress." },
  { id: "both", label: "Both", detail: "Runs and gym days in one week. Each side respects the other. Running is in beta." },
];

export const MODE_FOR_USE = { run: "plan", lift: "lift", both: "plan" };

const shell = {
  position: "fixed",
  inset: 0,
  zIndex: 220,
  overflowY: "auto",
  overflowX: "hidden",
  display: "flex",
  flexDirection: "column",
};

function Brand() {
  return <div style={{ color: COLORS.accent, fontFamily: oswald, fontSize: 12, letterSpacing: 2.4, textTransform: "uppercase", marginBottom: 8 }}>Skid Marks</div>;
}

function BigTitle({ children }) {
  return <div style={{ color: COLORS.text, fontFamily: oswald, fontSize: 30, textTransform: "uppercase", lineHeight: 1.1, letterSpacing: 0.5, marginBottom: 10 }}>{children}</div>;
}

function UseStep({ use, setUse, appMode, setAppMode, onNext }) {
  return (
    <>
      <div style={{ flex: 1, padding: "44px 20px 16px", maxWidth: 460, width: "100%", margin: "0 auto", boxSizing: "border-box" }}>
        <Brand />
        <BigTitle>What do you want to use Skid Marks for?</BigTitle>
        <div style={{ ...st.body(), fontSize: 14, marginBottom: 18 }}>All features are free, with no account and no ads. Your data stays on your phone.</div>
        <div style={{ display: "flex", flexDirection: "column", gap: 10, marginBottom: 10 }}>
          {USE_CHOICES.map((c) => {
            const active = use === c.id;
            return (
              <button
                key={c.id}
                data-testid={`use-${c.id}`}
                aria-pressed={active}
                onClick={() => setUse(c.id)}
                style={{ textAlign: "left", background: active ? hexToRgba(COLORS.accent, 0.1) : COLORS.surface, border: `1.5px solid ${active ? COLORS.accent : COLORS.line}`, borderRadius: 16, padding: "16px 16px", minHeight: 78 }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 4 }}>
                  <span style={{ width: 20, height: 20, borderRadius: "50%", flexShrink: 0, border: `1.5px solid ${active ? COLORS.accent : COLORS.line}`, background: active ? COLORS.accent : "transparent", display: "flex", alignItems: "center", justifyContent: "center" }}>
                    {active && <Check size={13} color={COLORS.onAccent} />}
                  </span>
                  <span style={{ color: COLORS.text, fontFamily: oswald, fontSize: 22, textTransform: "uppercase", letterSpacing: 0.6 }}>{c.label}</span>
                </div>
                <div style={{ ...st.body(), fontSize: 13, paddingLeft: 30 }}>{c.detail}</div>
              </button>
            );
          })}
        </div>
        <div data-testid="use-note" style={{ ...st.body(), fontSize: 13, marginBottom: 18 }}>You can change this later in Settings.</div>
        <div style={{ ...st.label(), marginBottom: 8 }}>How much do you want on screen?</div>
        <Segmented testId="first-appmode" value={appMode} onChange={setAppMode} options={[{ value: "simple", label: "Simple" }, { value: "advanced", label: "All features" }]} />
        <div style={{ ...st.body(), fontSize: 12, marginTop: 6 }}>{appMode === "simple" ? "Simple: effort words and the basic features. You can change this in Settings." : "All features: paces, zones, scores and every lift option."}</div>
      </div>
      <Footer>
        <Btn testId="use-continue" disabled={!use} onClick={onNext}>
          {use ? "Continue" : "Select one to continue"}
        </Btn>
      </Footer>
    </>
  );
}

function Footer({ children }) {
  return (
    <div style={{ position: "sticky", bottom: 0, padding: "14px 20px calc(18px + env(safe-area-inset-bottom, 0px))", background: `linear-gradient(to top, ${COLORS.bg} 70%, transparent)` }}>
      <div style={{ maxWidth: 460, margin: "0 auto" }}>{children}</div>
    </div>
  );
}

export function FirstOpen({ onDone, initialAppMode = "simple" }) {
  const [step, setStep] = useState("use");
  const [use, setUse] = useState(null);
  const [appMode, setAppMode] = useState(initialAppMode === "advanced" ? "advanced" : "simple");
  const [ctx, setCtx] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    Promise.all([getKey(KEYS.masterPlan, null), getKey(KEYS.runProfile, null)]).then(([master, profile]) => setCtx({ master, profile }));
  }, []);

  useEffect(() => {
    const el = document.querySelector("[data-testid='first-open']");
    if (el) el.scrollTop = 0;
  }, [step]);

  const web = isWebApp();

  async function save(answers, week) {
    setBusy(true);
    setError("");
    try {
      await saveYourWeek(answers, week);
      // Version 2.9: the running guide is optional. Ask once.
      if (answers.use === "run" || answers.use === "both") {
        setBusy(false);
        setStep("guide");
        return;
      }
      await onDone({ use: answers.use, appMode });
    } catch (e) {
      setError("The app cannot save your week. Try again.");
      setBusy(false);
    }
  }

  return (
    <div data-testid="first-open" style={{ ...shell, background: COLORS.bg }}>
      {step === "use" && (
        <UseStep
          use={use}
          setUse={setUse}
          appMode={appMode}
          setAppMode={setAppMode}
          onNext={() => setStep("week")}
        />
      )}
      {step === "week" && (
        <div data-testid="first-week" style={{ flex: 1, padding: "20px 20px 40px", maxWidth: 460, width: "100%", margin: "0 auto", boxSizing: "border-box" }}>
          <button aria-label="Back" data-testid="week-back" onClick={() => setStep("use")} style={{ width: 44, height: 44, display: "flex", alignItems: "center", color: COLORS.textDim, marginBottom: 4 }}>
            <ChevronLeft size={22} />
          </button>
          <Brand />
          <BigTitle>Your week</BigTitle>
          <div style={{ ...st.body(), fontSize: 14, marginBottom: 16 }}>Say how often you train. Train on the days that suit you, and log what you do.</div>
          {web && (
            <div data-testid="first-web-limits" style={{ ...st.body(), fontSize: 13, background: COLORS.surface, border: `1px solid ${COLORS.line}`, borderRadius: 12, padding: "10px 12px", marginBottom: 14 }}>
              {WEB_LIMITS_SHORT}
            </div>
          )}
          {error && <div style={{ ...st.text(), color: COLORS.bad, marginBottom: 10 }}>{error}</div>}
          {ctx ? <YourWeek key={use} use={use} prevMaster={ctx.master} profile={ctx.profile} onSave={save} busy={busy} /> : null}
        </div>
      )}
      {step === "guide" && (
        <div data-testid="first-guide" style={{ flex: 1, padding: "20px 20px 40px", maxWidth: 460, width: "100%", margin: "0 auto", boxSizing: "border-box" }}>
          <Brand />
          <BigTitle>A running guide?</BigTitle>
          <div style={{ ...st.body(), fontSize: 14, marginBottom: 16 }}>
            It is optional. Give a recent run and a goal. The app then shows how much to add each week, slowly and safely. It does not tell you what to do each day.
          </div>
          <div style={{ display: "grid", gap: 8 }}>
            <Btn testId="guide-yes" disabled={busy} onClick={async () => { setBusy(true); await onDone({ use, appMode, openGuide: true }); }}>
              Set up a guide
            </Btn>
            <Btn kind="secondary" testId="guide-no" disabled={busy} onClick={async () => { setBusy(true); await onDone({ use, appMode }); }}>
              Not now. Just log my runs
            </Btn>
          </div>
        </div>
      )}
    </div>
  );
}
