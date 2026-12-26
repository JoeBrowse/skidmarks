import { useEffect, useState } from "react";
import { Footprints, X } from "lucide-react";
import { COLORS, hexToRgba } from "../theme.js";
import { safeGet } from "../lib/storage.js";
import { getKey, KEYS } from "../shared/store.js";
import { legDayCheck } from "../plan/legCheck.js";

/* The leg-day check (plan/legCheck.js) at the top of a Lift workout.
   It shows only for a user who runs, when the workout has leg work. */
export function LegCheckCard({ exercises }) {
  const [ctx, setCtx] = useState(null);
  const [answer, setAnswer] = useState(null); // null | 'yes' | 'no'
  const [hidden, setHidden] = useState(false);

  useEffect(() => {
    let live = true;
    Promise.all([safeGet("activity-history"), getKey(KEYS.masterPlan, null)])
      .then(([acts, master]) => live && setCtx({ acts: acts || [], usesRun: !!(master && master.use && master.use !== "lift") }))
      .catch(() => live && setCtx(null));
    return () => {
      live = false;
    };
  }, []);

  if (!ctx || hidden) return null;
  const check = legDayCheck({ exercises, activities: ctx.acts, usesRun: ctx.usesRun });
  if (!check || (answer === "no" && !check.recent)) return null;
  const text = { color: COLORS.text, fontSize: 13.5, lineHeight: 1.45 };
  const btn = (active) => ({ minHeight: 44, flex: 1, borderRadius: 10, border: `1px solid ${active ? COLORS.accent : COLORS.line}`, background: active ? hexToRgba(COLORS.accent, 0.12) : COLORS.surfaceRaised, color: COLORS.text, fontSize: 13.5 });
  return (
    <div data-testid="leg-check" style={{ margin: "0 20px 12px", background: COLORS.surface, border: `1px solid ${COLORS.accent}`, borderRadius: 14, padding: 12 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 6 }}>
        <Footprints size={16} color={COLORS.accent} />
        <span style={{ flex: 1, fontFamily: "'Oswald', sans-serif", fontSize: 13, textTransform: "uppercase", letterSpacing: 0.6, color: COLORS.text }}>Legs and running</span>
        <button aria-label="Hide" data-testid="leg-check-hide" onClick={() => setHidden(true)} style={{ width: 44, height: 44, display: "flex", alignItems: "center", justifyContent: "center", color: COLORS.textDim, margin: -10 }}>
          <X size={16} />
        </button>
      </div>
      {check.recentText && (
        <div data-testid="leg-check-recent" style={{ ...text, marginBottom: 8 }}>
          {check.recentText}
        </div>
      )}
      {answer !== "no" && (
        <>
          <div style={{ ...text, marginBottom: 8 }}>{check.question}</div>
          <div style={{ display: "flex", gap: 8 }}>
            <button data-testid="leg-check-yes" onClick={() => setAnswer("yes")} style={btn(answer === "yes")}>Yes</button>
            <button data-testid="leg-check-no" onClick={() => setAnswer("no")} style={btn(false)}>No</button>
          </div>
        </>
      )}
      {answer === "yes" && (
        <div data-testid="leg-check-advice" style={{ ...text, marginTop: 8 }}>
          {check.yesText}
        </div>
      )}
      <div style={{ color: COLORS.textDim, fontSize: 11.5, marginTop: 8 }}>Information only. It cannot predict injury.</div>
    </div>
  );
}
