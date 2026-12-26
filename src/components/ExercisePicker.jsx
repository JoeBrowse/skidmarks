import { useState } from "react";
import { ChevronRight, Plus, ChevronDown } from "lucide-react";
import { EXERCISES } from "../data/exercises.js";
import { visibleExercises } from "../lib/exerciseLibrary.js";
import { exerciseMatchesQuery, matchingMethods, methodsFor, variantName } from "../lib/exercises.js";
import { COLORS, hexToRgba } from "../theme.js";

// A single row in an "add exercise" list. An exercise with one way to do
// it adds at once. An exercise with methods (version 2.11) opens bubbles
// with the full name of each method, for example "Incline Dumbbell Press".
// A tap on a bubble adds that method.
function ExercisePickerRow({ exercise, onAdd, addIcon, buttonStyle, query }) {
  const methods = methodsFor(exercise.id);
  const matched = matchingMethods(exercise, query);
  const [open, setOpen] = useState(false);
  const show = open || (query && matched.length > 0 && matched.length < methods.length);
  if (methods.length < 2) {
    return (
      <button data-testid={`pick-${exercise.id}`} onClick={() => onAdd(exercise, null)} style={buttonStyle}>
        <span style={{ color: COLORS.text, fontSize: 13 }}>{exercise.name}</span>
        {addIcon}
      </button>
    );
  }
  return (
    <div>
      <button data-testid={`pick-${exercise.id}`} aria-expanded={!!show} onClick={() => setOpen(!show)} style={buttonStyle}>
        <span style={{ color: COLORS.text, fontSize: 13, minWidth: 0 }}>{exercise.name}</span>
        <span style={{ display: "flex", alignItems: "center", gap: 6, color: COLORS.textDim, fontSize: 11, flexShrink: 0, whiteSpace: "nowrap" }}>
          {methods.length} ways {show ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
        </span>
      </button>
      {show && (
        <div data-testid={`pick-${exercise.id}-ways`} style={{ display: "flex", flexWrap: "wrap", gap: 6, padding: "8px 2px 4px" }}>
          {methods.map((m) => {
            const hit = query && matched.includes(m);
            return (
              <button
                key={m}
                data-testid={`pick-${exercise.id}-way`}
                onClick={() => onAdd(exercise, m)}
                style={{ minHeight: 40, padding: "6px 12px", borderRadius: 999, border: `1px solid ${hit ? COLORS.accent : COLORS.line}`, background: hit ? hexToRgba(COLORS.accent, 0.14) : COLORS.surface, color: COLORS.text, fontSize: 12.5, textAlign: "left" }}
              >
                {variantName(exercise, m)}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

// Collapsed-by-default body-part section used by every "add exercise"
// picker — keeps a long exercise database from turning into one giant
// scrolling list. isOpen is driven by the parent (collapsed unless the
// user has tapped it open, or a search query is active and this muscle
// has matches).
export function MuscleAccordion({ muscle, count, isOpen, onToggle, children }) {
  return (
    <div style={{ marginBottom: 8, border: `1px solid ${COLORS.line}`, borderRadius: 10, overflow: "hidden" }}>
      <button
        onClick={onToggle}
        style={{ width: "100%", display: "flex", justifyContent: "space-between", alignItems: "center", background: COLORS.surfaceRaised, border: "none", padding: "11px 12px" }}
      >
        <span style={{ color: COLORS.text, fontSize: 12.5, fontFamily: "'Oswald', sans-serif", letterSpacing: 1, textTransform: "uppercase" }}>
          {muscle}
        </span>
        <span style={{ display: "flex", alignItems: "center", gap: 7, color: COLORS.textDim, fontSize: 11, fontFamily: "'JetBrains Mono', monospace" }}>
          {count}
          {isOpen ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
        </span>
      </button>
      {isOpen && (
        <div style={{ padding: 8, display: "flex", flexDirection: "column", gap: 6 }}>
          {children}
        </div>
      )}
    </div>
  );
}

// The "search the database and add one exercise" panel, shared by the
// programme day editor, the mid-workout add button and the history editor.
// All three had their own copy of this — same search box, same body-part
// accordions, same grouped rows — differing only in surface colour and what
// they did with the pick.
//
// Search text and which accordions are open live in here rather than in the
// callers: every site renders this conditionally, so unmounting the panel
// resets both, which is the behaviour each caller was hand-rolling anyway.
// Picking a variant family is delegated upward, since the callers own the
// sheet and need their own context (which day, which draft) to add to it.
export function ExerciseSearchPicker({ excludeIds, onAdd, surface, autoFocus, maxHeight }) {
  const [query, setQuery] = useState("");
  const [openMuscles, setOpenMuscles] = useState(new Set());
  const bg = surface || COLORS.surfaceRaised;
  const q = query.trim().toLowerCase();
  const rowStyle = {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    background: bg,
    border: `1px solid ${COLORS.line}`,
    borderRadius: 8,
    padding: "9px 12px",
    textAlign: "left",
    // Version 2.11.4: full width and a gap, so that a row with "N ways"
    // is as wide as the other rows and the name does not touch the count.
    width: "100%",
    boxSizing: "border-box",
    gap: 10,
  };
  const toggle = (m) =>
    setOpenMuscles((prev) => {
      const next = new Set(prev);
      if (next.has(m)) next.delete(m);
      else next.add(m);
      return next;
    });

  const sections = Object.keys(EXERCISES)
    .map((m) => ({ muscle: m, options: visibleExercises(m).filter((e) => !excludeIds.has(e.id) && exerciseMatchesQuery(e, q)) }))
    .filter((sec) => sec.options.length > 0);

  return (
    <>
      <input
        type="text"
        autoFocus={autoFocus}
        placeholder="Search exercises…"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        style={{ width: "100%", boxSizing: "border-box", background: bg, border: `1px solid ${COLORS.line}`, borderRadius: 8, padding: "9px 12px", color: COLORS.text, fontSize: 13, marginBottom: 12 }}
      />
      <div style={maxHeight ? { maxHeight, overflowY: "auto" } : undefined}>
        {sections.length === 0 ? (
          <div style={{ color: COLORS.textDim, fontSize: 12.5, padding: "6px 2px" }}>No matches.</div>
        ) : (
          sections.map(({ muscle, options }) => (
            <div key={muscle} style={{ marginBottom: 8 }}>
              <MuscleAccordion muscle={muscle} count={options.length} isOpen={q ? true : openMuscles.has(muscle)} onToggle={() => toggle(muscle)}>
                {options.map((ex) => (
                  <ExercisePickerRow
                    key={ex.id}
                    exercise={ex}
                    buttonStyle={rowStyle}
                    query={q}
                    addIcon={<Plus size={14} color={COLORS.accent} />}
                    onAdd={(picked, method) => onAdd(picked, muscle, method)}
                  />
                ))}
              </MuscleAccordion>
            </div>
          ))
        )}
      </div>
    </>
  );
}
