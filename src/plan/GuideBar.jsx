import { useState } from "react";
import { Check, ChevronRight } from "lucide-react";
import { COLORS, hexToRgba } from "../theme.js";
import * as engine from "../run/engine.js";
import { st, oswald } from "./ui.jsx";
import { guideBarRuns } from "./weekTally.js";

/* ---------------------------------------------------------------
   GUIDE BAR (version 2.11.4)

   One bar on Home with the runs of the running guide for this week:
   the name, the time and the distance of each run. A tap on a run
   shows how to run it, with "Record with GPS" and "Log it".
   "Log it" opens the quick log; one rule (logged.js) counts the run.
   The guide has no fixed weekdays, so the bar shows no dates.
--------------------------------------------------------------- */
export function GuideBar({ plan, today, units = "km", nav, onLog, testId = "guide-bar" }) {
  const [openId, setOpenId] = useState(null);
  const bar = guideBarRuns(plan, today);
  if (!bar) return null;
  const left = bar.runs.filter((r) => !r.done).length;
  const open = bar.runs.find((r) => r.id === openId && !r.done) || null;
  const chip = (r, i) => {
    const on = open && open.id === r.id;
    return (
      <button
        key={r.id || i}
        data-testid={`${testId}-run`}
        data-done={r.done ? "1" : "0"}
        disabled={r.done}
        onClick={() => setOpenId(on ? null : r.id)}
        style={{
          flex: "0 0 auto",
          minWidth: 104,
          minHeight: 64,
          padding: "8px 10px",
          borderRadius: 12,
          textAlign: "left",
          border: `1px solid ${on ? COLORS.accent : COLORS.line}`,
          background: on ? hexToRgba(COLORS.accent, 0.12) : r.done ? COLORS.surfaceRaised : COLORS.bg,
          opacity: r.done ? 0.7 : 1,
          display: "flex",
          flexDirection: "column",
          gap: 2,
        }}
      >
        <span style={{ display: "flex", alignItems: "center", gap: 4, fontFamily: oswald, fontSize: 12, textTransform: "uppercase", letterSpacing: 0.4, color: r.done ? COLORS.textDim : COLORS.text, whiteSpace: "nowrap" }}>
          {r.done && <Check size={13} color={COLORS.accent} />}
          {r.title}
        </span>
        <span style={{ ...st.mono(15), color: r.done ? COLORS.textDim : COLORS.text, whiteSpace: "nowrap" }}>{r.min ? `${r.min} min` : engine.fmtKm(r.km, units)}</span>
        {r.min > 0 && r.km > 0 && <span style={{ ...st.body(), fontSize: 11, whiteSpace: "nowrap" }}>about {engine.fmtKm(r.km, units)}</span>}
      </button>
    );
  };
  return (
    <div data-testid={testId} style={{ background: COLORS.surface, border: `1px solid ${COLORS.line}`, borderRadius: 16, padding: 12, marginBottom: 12 }}>
      <button
        data-testid={`${testId}-weeks`}
        onClick={() => nav.go("run:plan", {})}
        style={{ width: "100%", display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, minHeight: 32, marginBottom: 8, textAlign: "left" }}
      >
        <span style={st.label()}>
          Guide · week {bar.weekN} of {bar.weeks}
        </span>
        <span style={{ display: "flex", alignItems: "center", gap: 2, color: COLORS.accent, fontSize: 12.5, whiteSpace: "nowrap" }}>
          All weeks <ChevronRight size={14} />
        </span>
      </button>
      <div data-testid={`${testId}-row`} style={{ display: "flex", gap: 8, overflowX: "auto", paddingBottom: 2, WebkitOverflowScrolling: "touch" }}>
        {bar.runs.map(chip)}
      </div>
      <div data-testid={`${testId}-note`} style={{ ...st.body(), fontSize: 12, marginTop: 8 }}>
        {bar.startsIso
          ? `Your guide starts on ${engine.fmtDate(bar.startsIso)}.`
          : left === 0
            ? "You did every run of this week."
            : `${left} ${left === 1 ? "run" : "runs"} to do this week. Run on any days. Tap a run to start it.`}
      </div>
      {open && (
        <div data-testid={`${testId}-detail`} style={{ borderTop: `1px solid ${COLORS.line}`, marginTop: 10, paddingTop: 10 }}>
          <div style={{ ...st.title(16) }}>
            {open.title} · {open.min ? `${open.min} min` : ""}
            {open.min && open.km ? " · " : ""}
            {open.km ? `about ${engine.fmtKm(open.km, units)}` : ""}
          </div>
          {open.effortText && <div style={{ ...st.body(), fontSize: 13, marginTop: 4 }}>{open.effortText}</div>}
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginTop: 10 }}>
            <button
              data-testid={`${testId}-record`}
              onClick={() => {
                const day = ((plan.weeks || []).flatMap((w) => w.days || [])).find((d) => d.id === open.id);
                nav.go("run:record", { mode: "plan", workout: day || undefined });
              }}
              style={{ minHeight: 48, borderRadius: 12, background: COLORS.accent, color: COLORS.onAccent, fontFamily: oswald, fontSize: 13, textTransform: "uppercase", letterSpacing: 0.5 }}
            >
              Record with GPS
            </button>
            <button
              data-testid={`${testId}-log`}
              onClick={() => onLog && onLog(open)}
              style={{ minHeight: 48, borderRadius: 12, border: `1px solid ${COLORS.line}`, background: COLORS.surface, color: COLORS.text, fontFamily: oswald, fontSize: 13, textTransform: "uppercase", letterSpacing: 0.5 }}
            >
              Log it
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
