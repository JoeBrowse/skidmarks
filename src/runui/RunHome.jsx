import { useState } from "react";
import { ChevronDown, ChevronUp } from "lucide-react";
import { COLORS } from "../theme.js";
import { getCachedWeather, getWeatherSettings } from "../shared/weather.js";
import { MONO, OSWALD, S } from "./ui.jsx";

/* ---------------------------------------------------------------
   RUN HELPERS (version 2.10)

   Version 2.10 has no Run home: Home (src/plan/PlanHome.jsx) has the
   run log. This file keeps the helpers that other run screens use:
   the weather for warm-ups, the warm-up row and the beta note.
--------------------------------------------------------------- */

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
