import { useEffect, useRef, useState } from "react";
import { FileUp, PenLine, Radio } from "lucide-react";
import * as engine from "../run/engine.js";
import { COLORS } from "../theme.js";
import { TopBar } from "../components/TopBar.jsx";
import { readOneActivity } from "../shared/import/index.js";
import { isDuplicate, listActivities } from "../shared/store.js";
import { markDone } from "../plan/planState.js";
import { getProfile, unitsOf } from "./runData.js";
import { typedDraft, fileDraft } from "./logRun.js";
import { Btn, Loading, Note, NumField, OSWALD, S, parseTime } from "./ui.jsx";
import { DayChoice } from "../plan/DayChoice.jsx";
import { initialDay, dayIso } from "../plan/quickLog.js";
import { localToday } from "../plan/planState.js";

/* ---------------------------------------------------------------
   LOG A RUN (run:log, version 2.6)

   params: { iso, workout } for a planned run, or none for a run with no plan.
   "How do you want to log this run?"
   1. Record it in the app: the recorder, with voice cues.
   2. Import the file from your watch app or Strava (FIT, GPX or TCX).
   3. Type the time and the distance.
   Ways 2 and 3 open the run summary, where the user adds the effort,
   the feel, the shoes and a note. Save there marks the plan day as done.
--------------------------------------------------------------- */

const STRAVA_HELP =
  "Strava: open the run on strava.com in a browser, tap the three dots, then Export GPX. Your watch app: look for Export or Share as a file (FIT, GPX or TCX). Then choose the file here.";

function Choice({ icon, title, body, onClick, testId, primary }) {
  return (
    <button
      data-testid={testId}
      onClick={onClick}
      style={{ ...S.card(), display: "flex", gap: 12, alignItems: "flex-start", width: "calc(100% - 40px)", textAlign: "left", border: `1px solid ${primary ? COLORS.accent : COLORS.line}`, color: COLORS.text }}
    >
      <span style={{ marginTop: 2, flexShrink: 0 }}>{icon}</span>
      <span style={{ display: "flex", flexDirection: "column", gap: 3, minWidth: 0 }}>
        <span style={{ fontFamily: OSWALD, fontSize: 16, textTransform: "uppercase", letterSpacing: 0.4 }}>{title}</span>
        <span style={S.body()}>{body}</span>
      </span>
    </button>
  );
}

export function LogRunScreen({ nav }) {
  const params = nav.params || {};
  const workout = params.workout || null;
  const planIso = params.iso || (workout && workout.iso) || null;
  const [profile, setProfile] = useState(null);
  const [way, setWay] = useState(null); // null | 'file' | 'typed'
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [dupe, setDupe] = useState(null); // { activity, existing }
  const [timeText, setTimeText] = useState("");
  const [distance, setDistance] = useState("");
  const [day, setDay] = useState(() => initialDay(localToday()));
  const fileRef = useRef(null);

  useEffect(() => {
    getProfile().then(setProfile).catch(() => setProfile({}));
  }, []);
  const units = unitsOf(profile);
  const title = workout ? `${workout.title}${planIso ? ` · ${engine.fmtDate(planIso)}` : ""}` : "A run with no plan";

  function openSummary(draft) {
    nav.go("run:summary", { run: draft, workout, iso: planIso });
  }

  async function onFile(e) {
    const file = e.target.files && e.target.files[0];
    e.target.value = "";
    if (!file) return;
    setBusy(true);
    setError("");
    setDupe(null);
    try {
      const activity = await readOneActivity(file);
      const r = fileDraft(activity, { workout, planIso });
      if (r.error) {
        setError(r.error);
      } else {
        const list = await listActivities();
        const existing = list.find((x) => x.source !== "lift" && isDuplicate(activity, [x]));
        if (existing) setDupe({ draft: r.draft, existing });
        else openSummary(r.draft);
      }
    } catch (err) {
      setError((err && err.message) || "The app cannot read this file.");
    }
    setBusy(false);
  }

  async function useExisting() {
    if (planIso && dupe && dupe.existing) {
      try {
        await markDone(planIso, dupe.existing.id);
      } catch (e) {
        /* the run is already saved; the mark is not important enough to fail */
      }
    }
    nav.reload();
    nav.home();
  }

  function onTyped() {
    // A planned run keeps its plan day. A run with no plan uses the chosen day (2.11.1).
    let iso = planIso;
    if (!planIso) {
      const when = dayIso(day, localToday());
      if (when.error) return setError(when.error);
      iso = when.iso;
    }
    const r = typedDraft({ iso, durationSec: parseTime(timeText), distance, units, workout, planIso });
    if (r.error) return setError(r.error);
    setError("");
    openSummary(r.draft);
  }

  if (!profile) {
    return (
      <div data-testid="log-run-screen" style={S.page()}>
        <TopBar title="Log a run" onBack={nav.back} />
        <Loading />
      </div>
    );
  }

  return (
    <div data-testid="log-run-screen" style={S.page()}>
      <TopBar title="Log a run" onBack={way ? () => { setWay(null); setError(""); setDupe(null); } : nav.back} />
      <div style={{ padding: "0 20px 12px" }}>
        <div style={S.label()}>{title}</div>
        <div style={{ ...S.title(), fontSize: 20, marginTop: 4 }}>{way === "typed" ? "Type the stats" : way === "file" ? "Import the file" : "How do you want to log this run?"}</div>
      </div>

      {!way && (
        <>
          <Choice
            testId="log-record"
            primary
            icon={<Radio size={20} color={COLORS.accent} />}
            title="Record it in the app"
            body="GPS, the warm-up and voice cues that tell you to speed up or slow down. On a Wear OS watch, use the Skid Marks watch app."
            onClick={() => nav.go("run:record", { iso: planIso, mode: workout ? "plan" : "free", workout: workout || undefined })}
          />
          <Choice
            testId="log-file"
            icon={<FileUp size={20} color={COLORS.accent} />}
            title="Import from your watch or Strava"
            body="Record the run with your watch app. Then import its file (FIT, GPX or TCX). The app fills in the time, distance, splits and heart rate."
            onClick={() => { setWay("file"); setError(""); }}
          />
          <Choice
            testId="log-typed"
            icon={<PenLine size={20} color={COLORS.accent} />}
            title="Type the stats"
            body="Type the time and the distance. On the next screen, add how hard it was and a note."
            onClick={() => { setWay("typed"); setError(""); }}
          />
        </>
      )}

      {way === "file" && (
        <div style={S.card()}>
          <div style={{ ...S.text(), marginBottom: 10 }}>{STRAVA_HELP}</div>
          <input ref={fileRef} data-testid="log-file-input" type="file" accept=".fit,.gpx,.tcx,.gz,.zip,application/gpx+xml,application/octet-stream" onChange={onFile} style={{ display: "none" }} />
          <Btn kind="primary" testId="log-file-pick" disabled={busy} onClick={() => fileRef.current && fileRef.current.click()}>
            <FileUp size={16} /> {busy ? "Reading the file…" : "Choose the file"}
          </Btn>
          {dupe && (
            <div data-testid="log-file-dupe" style={{ marginTop: 12 }}>
              <Note tone="warn">
                This run is already in the app: {engine.fmtKm(Number(dupe.existing.km) || 0, units)} on {engine.fmtDate(dupe.existing.date)}.
              </Note>
              <div style={{ display: "grid", gap: 8, marginTop: 8 }}>
                {planIso && (
                  <Btn kind="primary" testId="log-file-use-existing" onClick={useExisting}>
                    Use it for this planned run
                  </Btn>
                )}
                <Btn testId="log-file-cancel" onClick={() => setDupe(null)}>
                  Choose another file
                </Btn>
              </div>
            </div>
          )}
        </div>
      )}

      {way === "typed" && (
        <div style={S.card()}>
          <label style={{ display: "block", marginBottom: 12 }}>
            <div style={{ ...S.label(), marginBottom: 4 }}>Time (minutes:seconds or hours:minutes:seconds)</div>
            <input data-testid="log-typed-time" value={timeText} onChange={(e) => setTimeText(e.target.value)} placeholder="For example 32:30" inputMode="numeric" style={S.field()} />
          </label>
          <NumField label={`Distance (${units})`} value={distance} onChange={setDistance} testId="log-typed-distance" placeholder={units === "mi" ? "For example 3.1" : "For example 5"} />
          <div style={{ height: 12 }} />
          {!planIso && <DayChoice value={day} onChange={(v) => { setDay(v); setError(""); }} testId="log-typed-day" />}
          <Btn kind="primary" testId="log-typed-next" onClick={onTyped}>
            Next: effort and notes
          </Btn>
        </div>
      )}

      {error && (
        <div style={{ padding: "0 20px" }}>
          <Note tone="warn" testId="log-error">
            {error}
          </Note>
        </div>
      )}
    </div>
  );
}
