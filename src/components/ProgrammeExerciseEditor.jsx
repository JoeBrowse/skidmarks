import { useState } from "react";
import { ChevronDown, ChevronRight } from "lucide-react";
import { ALL_EXERCISES_BY_ID } from "../data/exercises.js";
import { exerciseDisplayName, methodsFor } from "../lib/exercises.js";
import { rangeOfEntry, rangeText } from "../lib/repRange.js";
import { COLORS } from "../theme.js";
import { RangeEditor } from "./ExerciseCard.jsx";

/* ---------------------------------------------------------------
   PROGRAMME EXERCISE EDITOR (version 2.11)

   One row of a programme day: the full name of the chosen way (for
   example "Incline Dumbbell Press"), the muscle, and a line with the
   target ("3 sets · 8–12 reps"). A tap opens the bubbles for the way,
   the number of sets and the rep range.
--------------------------------------------------------------- */

/* The name of a programme exercise, with its way. */
export function programmeExerciseName(e) {
  const full = ALL_EXERCISES_BY_ID[e.id];
  return full ? exerciseDisplayName(full, e.method || null) : e.name;
}

export function targetLine(e) {
  const r = rangeOfEntry(e);
  const parts = [];
  if (e.sets) parts.push(`${e.sets} sets`);
  if (r) parts.push(rangeText(r));
  return parts.join(" · ");
}

export function ProgrammeExerciseInfo({ ex, onPatch }) {
  const [open, setOpen] = useState(false);
  const methods = methodsFor(ex.id);
  const line = targetLine(ex);
  const sets = ex.sets || null;
  const box = { width: 36, height: 36, borderRadius: 8, border: `1px solid ${COLORS.line}`, background: COLORS.surface, color: COLORS.text, fontSize: 17 };
  return (
    <div style={{ flex: 1, minWidth: 0 }}>
      <div data-testid="programme-exercise-name" style={{ color: COLORS.text, fontSize: 13, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{programmeExerciseName(ex)}</div>
      <button data-testid="programme-exercise-edit" onClick={() => setOpen((v) => !v)} style={{ display: "flex", alignItems: "center", gap: 4, color: line ? COLORS.accent : COLORS.textDim, fontSize: 11, minHeight: 28, padding: 0, textAlign: "left" }}>
        {ex.muscle}
        {line ? ` · ${line}` : " · set the way, sets and reps"}
        {open ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
      </button>
      {open && (
        <div data-testid="programme-exercise-editor" style={{ marginTop: 6 }}>
          {methods.length > 1 && (
            <>
              <div style={{ color: COLORS.textDim, fontSize: 10.5, fontFamily: "'Oswald', sans-serif", letterSpacing: 1, textTransform: "uppercase", marginBottom: 6 }}>Way</div>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginBottom: 10 }}>
                {methods.map((m) => {
                  const active = (ex.method || methods[0]) === m;
                  return (
                    <button key={m} data-testid="programme-way" onClick={() => onPatch({ method: m })} style={{ minHeight: 36, padding: "4px 10px", borderRadius: 999, border: `1px solid ${active ? COLORS.accent : COLORS.line}`, background: active ? COLORS.accent : COLORS.surface, color: active ? COLORS.onAccent : COLORS.text, fontSize: 12 }}>
                      {m}
                    </button>
                  );
                })}
              </div>
            </>
          )}
          <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 6 }}>
            <span style={{ color: COLORS.textDim, fontSize: 10.5, fontFamily: "'Oswald', sans-serif", letterSpacing: 1, textTransform: "uppercase", flex: 1 }}>Sets</span>
            <button aria-label="Fewer sets" onClick={() => onPatch({ sets: sets && sets > 1 ? sets - 1 : null })} style={box}>−</button>
            <span data-testid="programme-sets" style={{ minWidth: 28, textAlign: "center", color: COLORS.text, fontFamily: "'JetBrains Mono', monospace" }}>{sets || "–"}</span>
            <button aria-label="More sets" onClick={() => onPatch({ sets: Math.min(10, (sets || 2) + 1) })} style={box}>+</button>
          </div>
          <div style={{ color: COLORS.textDim, fontSize: 10.5, fontFamily: "'Oswald', sans-serif", letterSpacing: 1, textTransform: "uppercase" }}>Rep range</div>
          <RangeEditor
            range={rangeOfEntry(ex)}
            onChange={(r) => onPatch(r ? { repLow: r.low, repHigh: r.high, reps: null } : { repLow: null, repHigh: null, reps: null })}
            onDone={() => setOpen(false)}
          />
        </div>
      )}
    </div>
  );
}
