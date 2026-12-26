import { useEffect, useRef, useState } from "react";
import { COLORS } from "../theme.js";
import { parseTyped, stepValue, stepperText, holdStep } from "./quickLog.js";
import { st } from "./ui.jsx";

/* ---------------------------------------------------------------
   STEPPER (version 2.11.2)

   A number box with − on the left and + on the right. No slider.
   - Type a value in the box. Enter or a tap outside the box saves it.
     A bad value shows in red with a hint, and the old value stays.
   - A tap on − or + moves one step (for example 0.1 km or 1 second).
   - Hold − or + to repeat. The step gets bigger the longer you hold
     (quickLog.holdStep).
   kind: "dist", "time" (seconds) or "int".
--------------------------------------------------------------- */

const HINT = {
  time: "Type minutes, min:sec or h:min:sec",
  int: "Type a whole number",
  dist: "Type a number",
};

export function Stepper({ label, value, min, max, step, onChange, testId, kind, unit, note }) {
  const [text, setText] = useState(stepperText(kind, value));
  const [focus, setFocus] = useState(false);
  const [bad, setBad] = useState(false);
  const valueRef = useRef(value);
  const hold = useRef(null);
  valueRef.current = value;
  const tid = (s) => (testId ? `${testId}-${s}` : undefined);
  const clamp = (v) => Math.min(max, Math.max(min, v));

  useEffect(() => {
    if (!focus) setText(stepperText(kind, value));
  }, [value, focus, kind]);
  useEffect(() => () => stopHold(), []);

  function commit() {
    const v = parseTyped(kind, text);
    if (v === null || v < min || v > max) {
      setBad(true);
      return false;
    }
    setBad(false);
    onChange(clamp(v));
    return true;
  }

  function move(dir, size) {
    const next = stepValue(valueRef.current, size, dir, min, max);
    valueRef.current = next;
    setBad(false);
    onChange(next);
  }

  function startHold(dir) {
    stopHold();
    move(dir, step);
    const t0 = Date.now();
    const h = { timer: null };
    h.timer = setTimeout(function tick() {
      move(dir, holdStep(kind, step, Date.now() - t0));
      h.timer = setTimeout(tick, 70);
    }, 450);
    hold.current = h;
  }
  function stopHold() {
    if (hold.current) clearTimeout(hold.current.timer);
    hold.current = null;
  }

  const btn = { width: 52, height: 52, flexShrink: 0, borderRadius: 12, border: `1px solid ${COLORS.line}`, background: COLORS.surfaceRaised, color: COLORS.text, fontSize: 24, lineHeight: 1, touchAction: "manipulation", userSelect: "none" };
  const side = (dir, sign, word) => (
    <button
      data-testid={tid(dir < 0 ? "minus" : "plus")}
      aria-label={`${label}: ${word}`}
      onPointerDown={(e) => { e.preventDefault(); startHold(dir); }}
      onPointerUp={stopHold}
      onPointerLeave={stopHold}
      onPointerCancel={stopHold}
      onContextMenu={(e) => e.preventDefault()}
      // A keyboard press gives a click with no pointer (detail 0).
      onClick={(e) => { if (e.detail === 0) move(dir, step); }}
      style={btn}
    >
      {sign}
    </button>
  );

  return (
    <div style={{ marginBottom: 14 }}>
      <div style={{ ...st.label(), marginBottom: 6 }}>{label}</div>
      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
        {side(-1, "−", "less")}
        <div style={{ flex: 1, minWidth: 0, display: "flex", alignItems: "center", height: 52, background: COLORS.surface, border: `1px solid ${bad ? COLORS.bad : focus ? COLORS.accent : COLORS.line}`, borderRadius: 12, padding: "0 12px" }}>
          <input
            data-testid={tid("value")}
            aria-label={`${label}. ${HINT[kind] || HINT.dist}.`}
            inputMode={kind === "time" ? "text" : kind === "int" ? "numeric" : "decimal"}
            value={text}
            onFocus={(e) => { setFocus(true); e.target.select(); }}
            onChange={(e) => { setText(e.target.value); setBad(false); }}
            onKeyDown={(e) => {
              if (e.key === "Enter") { if (commit()) e.target.blur(); }
              if (e.key === "Escape") { setText(stepperText(kind, value)); setBad(false); e.target.blur(); }
            }}
            onBlur={() => { if (!commit()) { /* keep the text so the user can fix it */ } setFocus(false); }}
            style={{ ...st.mono(22), flex: 1, minWidth: 0, width: "100%", textAlign: "center", background: "transparent", border: "none", outline: "none", color: COLORS.text, padding: 0 }}
          />
          {unit && <span style={{ ...st.mono(14), color: COLORS.textDim, flexShrink: 0, marginLeft: 6 }}>{unit}</span>}
        </div>
        {side(1, "+", "more")}
      </div>
      {bad ? (
        <div data-testid={tid("bad")} style={{ ...st.body(), fontSize: 11.5, color: COLORS.bad, marginTop: 4 }}>Not a value. {HINT[kind] || HINT.dist}.</div>
      ) : note ? (
        <div style={{ ...st.body(), fontSize: 12, marginTop: 4 }}>{note}</div>
      ) : null}
    </div>
  );
}
