import { useEffect, useState } from "react";
import {
  Activity, BarChart3, CalendarDays, ChevronDown, ChevronRight, ChevronUp, CloudSun, Database, Dumbbell, Flag, Footprints, Gauge, HeartPulse, ListChecks, Map as MapIcon, MessageCircle, Soup, Wrench,
} from "lucide-react";
import * as engine from "../run/engine.js";
import { COLORS, hexToRgba } from "../theme.js";
import { ModeHeader } from "../modes/ModeHeader.jsx";
import { listActivities, getReadinessLog } from "../shared/store.js";
import { getCachedWeather, getWeatherSettings } from "../shared/weather.js";
import { todayInfo, gymLabel } from "../plan/planState.js";
import { targetMinutesNote } from "../plan/planText.js";
import { getProfile, getRunPrefs, isRunActivity, jargonOn, paceOn, stepLines, unitsOf } from "./runData.js";
import { Btn, Loading, MONO, Note, OSWALD, Ribbon, S } from "./ui.jsx";
import { QuickRunLog, BodyCard, WeekCard, useRecoveryMap } from "../plan/QuickLog.jsx";

/* ---------------------------------------------------------------
   RUN HOME (version 2.9)

   A big "Log a run" button (sliders for distance, time and effort),
   record with GPS or import a file, the fatigue map, this week, and
   the optional running guide.
--------------------------------------------------------------- */

/* Version 2.4 keeps Run simple: the plan, progress, and data (import and
   the watch). The other run screens stay in the code (src/runui/screens.js)
   but have no link here while Run is in beta. */
const LINKS = [
  { id: "run:plan", label: "Guide weeks", Icon: CalendarDays },
  { id: "run:progress", label: "Progress", Icon: BarChart3 },
  { id: "shared:data", label: "Watch and data", Icon: Database },
];

export const BETA_ISSUES_URL = "https://github.com/JoeBrowse/skidmarks/issues";

/* Run is in beta (version 2.4). */
export function BetaBanner({ testId = "run-beta" }) {
  return (
    <div data-testid={testId} style={{ ...S.card(), borderColor: COLORS.accent, display: "flex", gap: 10, alignItems: "flex-start" }}>
      <span style={{ background: COLORS.accent, color: COLORS.onAccent, fontFamily: OSWALD, fontSize: 11, letterSpacing: 1, borderRadius: 6, padding: "2px 6px", flexShrink: 0 }}>BETA</span>
      <span style={{ ...S.body(), color: COLORS.text }}>
        Run is in beta. Tell us what does not work on{" "}
        <a href={BETA_ISSUES_URL} target="_blank" rel="noreferrer" style={{ color: COLORS.accent }}>
          GitHub
        </a>
        .
      </span>
    </div>
  );
}

export async function loadTempC() {
  try {
    const cfg = await getWeatherSettings();
    if (!cfg.enabled) return null;
    const w = await getCachedWeather();
    const t = w && w.current ? w.current.tempC : null;
    return Number.isFinite(t) ? t : null;
  } catch (e) {
    return null;
  }
}

export function warmupContext(plan, profile, tempC) {
  return { experience: (plan && plan.settings && plan.settings.experience) || (profile && profile.experience) || "some", tempC, goal: plan ? plan.goal : undefined };
}

export function WarmupRow({ warmup, testId = "warmup-row" }) {
  const [open, setOpen] = useState(false);
  if (!warmup) return null;
  const easy = warmup.kind === "easy";
  const head = easy ? "Warm-up: start slowly" : `Warm-up: ${warmup.minutes} min`;
  return (
    <div data-testid={testId} style={{ borderTop: `1px solid ${COLORS.line}`, marginTop: 12 }}>
      <button onClick={() => setOpen(!open)} aria-expanded={open} style={{ width: "100%", minHeight: 44, display: "flex", alignItems: "center", justifyContent: "space-between", color: COLORS.text }}>
        <span style={{ fontFamily: OSWALD, fontSize: 13, textTransform: "uppercase", letterSpacing: 0.6 }}>{head}</span>
        {open ? <ChevronUp size={18} color={COLORS.textDim} /> : <ChevronDown size={18} color={COLORS.textDim} />}
      </button>
      {open && (
        <div data-testid={`${testId}-detail`} style={{ paddingBottom: 4 }}>
          {warmup.phases.map((p) => (
            <div key={p.id} style={{ marginBottom: 10 }}>
              <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
                <span style={{ ...S.label(), color: COLORS.accent }}>{p.title}</span>
                {p.min > 0 && <span style={{ fontFamily: MONO, fontSize: 11.5, color: COLORS.textDim }}>{p.min} min</span>}
              </div>
              {p.items.map((m) => (
                <div key={m.id} style={{ marginTop: 6 }}>
                  <div style={{ color: COLORS.text, fontSize: 13 }}>
                    {m.name} <span style={{ color: COLORS.textDim, fontFamily: MONO, fontSize: 11.5 }}>· {m.dose}</span>
                  </div>
                  <div style={{ ...S.body(), fontSize: 12 }}>{m.how}</div>
                </div>
              ))}
              {p.note && <div style={{ ...S.body(), marginTop: 4 }}>{p.note}</div>}
            </div>
          ))}
          {warmup.notes.map((n, i) => (
            <div key={i} style={{ ...S.body(), marginTop: 4 }}>
              {n}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function GoButton({ onClick }) {
  return (
    <div style={{ display: "flex", justifyContent: "center", marginTop: 16 }}>
      <button
        data-testid="go-button"
        onClick={onClick}
        aria-label="Go. Start the run"
        style={{
          width: 132,
          height: 132,
          borderRadius: "50%",
          background: COLORS.accent,
          color: COLORS.onAccent,
          fontFamily: OSWALD,
          fontSize: 40,
          letterSpacing: 3,
          boxShadow: `0 0 0 8px ${hexToRgba(COLORS.accent, 0.16)}, 0 0 0 16px ${hexToRgba(COLORS.accent, 0.07)}`,
        }}
      >
        GO
      </button>
    </div>
  );
}

function WorkoutBody({ w, units, showPace, testId }) {
  const lines = stepLines(w, units, showPace && w.showPace !== false);
  return (
    <div data-testid={testId}>
      <div style={{ marginTop: 10 }}>
        <Ribbon workout={w} />
      </div>
      <div style={{ display: "flex", gap: 14, flexWrap: "wrap", marginTop: 8 }}>
        {w.km > 0 && <span style={{ fontFamily: MONO, fontSize: 13, color: COLORS.text }}>{engine.fmtKm(w.km, units)}</span>}
        {w.min > 0 && <span style={{ fontFamily: MONO, fontSize: 13, color: COLORS.text }}>about {w.min} min</span>}
      </div>
      {showPace && w.showPace !== false ? (
        <div style={{ marginTop: 8 }}>
          {lines.map((l, i) => (
            <div key={i} style={{ fontFamily: MONO, fontSize: 12, color: COLORS.textDim, lineHeight: 1.6 }}>
              {l}
            </div>
          ))}
        </div>
      ) : (
        <div style={{ ...S.text(), marginTop: 8 }}>{w.effortText}</div>
      )}
    </div>
  );
}

/* Version 2.9: one big "Log a run" button with sliders, the fatigue map,
   this week (quiet), and the optional running guide. The guide does not
   give daily orders here: it is in "Guide weeks" for the user who wants it. */
export function RunHome({ nav }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [tick, setTick] = useState(0);
  const dates = useRecoveryMap(`${nav.reloadKey}|${tick}`);

  useEffect(() => {
    let live = true;
    (async () => {
      try {
        const [info, profile] = await Promise.all([todayInfo(), getProfile()]);
        if (!live) return;
        setData({ info, profile });
      } catch (e) {
        if (live) setError("The app cannot read your data. Try again.");
      }
    })();
    return () => {
      live = false;
    };
  }, [nav.reloadKey, nav.settings, tick]);

  const header = <ModeHeader mode={nav.mode} onModeChange={nav.setMode} onViewSettings={nav.openSettings} />;
  if (!data) {
    return (
      <div data-testid="run-home" style={{ padding: "28px 24px 40px" }}>
        {header}
        {error ? <Note tone="warn">{error}</Note> : <Loading />}
      </div>
    );
  }

  const { info, profile } = data;
  const plan = info.plan;
  const units = unitsOf(profile);
  const showMap = !(nav.settings && nav.settings.showBodyMap === false);
  const reload = `${nav.reloadKey}|${tick}`;

  return (
    <div data-testid="run-home" style={{ paddingBottom: 40, overflowX: "hidden" }}>
      <div style={{ padding: "28px 24px 0" }}>{header}</div>
      <BetaBanner />
      <div style={{ padding: "0 20px 14px" }}>
        <QuickRunLog units={units} nav={nav} onSaved={() => setTick((n) => n + 1)} />
        <div style={{ display: "flex", justifyContent: "center", flexWrap: "wrap", gap: "0 18px", marginTop: 8 }}>
          <button data-testid="free-run" onClick={() => nav.go("run:record", { mode: "free" })} style={{ minHeight: 44, color: COLORS.accent, fontFamily: OSWALD, fontSize: 13, textTransform: "uppercase", letterSpacing: 0.6 }}>
            Record with GPS
          </button>
          <button data-testid="log-run-free" onClick={() => nav.go("run:log", {})} style={{ minHeight: 44, color: COLORS.accent, fontFamily: OSWALD, fontSize: 13, textTransform: "uppercase", letterSpacing: 0.6 }}>
            Import a file
          </button>
        </div>
      </div>
      <div style={{ padding: "0 20px" }}>
        {showMap && <BodyCard dates={dates} nav={nav} />}
        <WeekCard reloadKey={reload} settings={nav.settings} units={units} nav={nav} />
        {plan && (
          <div data-testid="guide-line" style={{ ...S.body(), fontSize: 12.5, marginBottom: 12 }}>
            Your guide: {plan.goalName}.{" "}
            <button data-testid="guide-weeks" onClick={() => nav.go("run:plan", {})} style={{ color: COLORS.accent, fontSize: 12.5, minHeight: 32 }}>
              See the weeks
            </button>
            {" · "}
            <button data-testid="guide-change" onClick={() => nav.go("plan:setup", {})} style={{ color: COLORS.accent, fontSize: 12.5, minHeight: 32 }}>
              Change
            </button>
          </div>
        )}
      </div>
      <div style={S.section()}>More</div>
      <div data-testid="quick-links" style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 8, padding: "0 20px" }}>
        {LINKS.map(({ id, label, Icon }) => (
          <button
            key={id}
            data-testid={`link-${id}`}
            onClick={() => nav.go(id)}
            style={{ background: COLORS.surface, border: `1px solid ${COLORS.line}`, borderRadius: 12, minHeight: 78, padding: "10px 6px", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 6, color: COLORS.text, minWidth: 0 }}
          >
            <Icon size={20} color={COLORS.accent} />
            <span style={{ fontFamily: OSWALD, fontSize: 11, textTransform: "uppercase", letterSpacing: 0.5, textAlign: "center", lineHeight: 1.25 }}>{label}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
