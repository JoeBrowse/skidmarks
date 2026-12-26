import { useState } from "react";
import { ChevronRight, Plus, RotateCcw, Trash2, Pencil, ChevronUp, ChevronDown } from "lucide-react";
import { EXERCISES } from "../data/exercises.js";
import { registerCustomExercise, HIDDEN_EXERCISE_IDS, setExerciseHidden, visibleExercises, markMuscleManuallyOrdered, saveMuscleOrder, editableForm, saveExerciseEdit, revertExerciseEdit, isEdited, deleteCustomExercise, addedExercises, stockDifferences, restoreStockDatabase } from "../lib/exerciseLibrary.js";
import { exerciseMatchesQuery, methodsFor } from "../lib/exercises.js";
import { safeGet, safeSet } from "../lib/storage.js";
import { COLORS } from "../theme.js";
import { NewExerciseForm } from "../components/NewExerciseForm.jsx";
import { TopBar } from "../components/TopBar.jsx";

/* ---------------------------------------------------------------
   EXERCISE DATABASE
   Two levels, drilled into from Home: muscle groups, then the movements
   in that group. Inside a group the user can reorder (which genuinely
   re-ranks what the app auto-picks first — EXERCISES[muscle] order is the
   priority list pickSmartForMuscle walks), remove, restore, and add their
   own.
--------------------------------------------------------------- */

function ExerciseRowControls({ onUp, onDown, canUp, canDown, onEdit, onRemove, removed, onRestore }) {
  const box = (enabled) => ({
    width: 30,
    height: 30,
    borderRadius: 8,
    background: COLORS.surfaceRaised,
    border: `1px solid ${COLORS.line}`,
    color: enabled ? COLORS.text : COLORS.line,
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  });
  if (removed) {
    return (
      <button onClick={onRestore} style={{ ...box(true), width: "auto", padding: "0 10px", color: COLORS.accent, fontSize: 11, fontFamily: "'Oswald', sans-serif", textTransform: "uppercase", gap: 5 }}>
        <RotateCcw size={12} /> Restore
      </button>
    );
  }
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 6, flexShrink: 0 }}>
      <button onClick={canUp ? onUp : undefined} disabled={!canUp} style={box(canUp)} title="Move up"><ChevronUp size={15} /></button>
      <button onClick={canDown ? onDown : undefined} disabled={!canDown} style={box(canDown)} title="Move down"><ChevronDown size={15} /></button>
      <button onClick={onEdit} style={box(true)} title="Edit"><Pencil size={14} /></button>
      <button onClick={onRemove} style={{ ...box(true), color: COLORS.bad }} title="Remove"><Trash2 size={14} /></button>
    </div>
  );
}

export function ExerciseDatabaseScreen({ onBack }) {
  const [muscle, setMuscle] = useState(null);
  const [query, setQuery] = useState("");
  const [showRemoved, setShowRemoved] = useState(false);
  const [adding, setAdding] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [, forceRefresh] = useState(0);
  const [restoreArmed, setRestoreArmed] = useState(false);
  const [restoreDone, setRestoreDone] = useState(null);
  const refresh = () => forceRefresh((n) => n + 1);

  const muscles = Object.keys(EXERCISES).filter((m) => m !== "Mobility");

  // Moves an exercise one place up or down the muscle's priority ranking.
  // The step is measured against the rows currently on screen rather than
  // the raw array, so a removed exercise sitting between two visible ones
  // doesn't swallow a press of the button — the exercise is lifted out and
  // reinserted where its visible neighbour sits.
  async function moveExercise(m, shownIds, id, direction) {
    const all = EXERCISES[m] || [];
    const shownAt = shownIds.indexOf(id);
    const neighbourId = shownIds[shownAt + direction];
    if (shownAt < 0 || neighbourId === undefined) return;
    const next = all.filter((e) => e.id !== id);
    const target = next.findIndex((e) => e.id === neighbourId);
    if (target < 0) return;
    next.splice(direction < 0 ? target : target + 1, 0, all.find((e) => e.id === id));
    EXERCISES[m] = next;
    await saveMuscleOrder(m);
    await markMuscleManuallyOrdered(m);
    refresh();
  }

  async function remove(ex, m) {
    if (ex.custom) await deleteCustomExercise(ex.id, m);
    else await setExerciseHidden(ex.id, true);
    refresh();
  }
  async function restore(ex) {
    await setExerciseHidden(ex.id, false);
    refresh();
  }

  // Version 2.11: put the stock database back, and keep the added exercises.
  async function handleRestore() {
    if (!restoreArmed) {
      setRestoreArmed(true);
      return;
    }
    const before = stockDifferences();
    await restoreStockDatabase();
    setRestoreArmed(false);
    setRestoreDone(before);
    refresh();
  }

  async function handleSaveCustom(ex) {
    registerCustomExercise({ ...ex, custom: true });
    const prev = (await safeGet("custom-exercises")) || [];
    await safeSet("custom-exercises", [...prev, { ...ex, custom: true }]);
    await saveMuscleOrder(ex.muscle);
    setAdding(false);
    refresh();
  }

  async function handleSaveEdit(ex) {
    // The muscle can be changed in the form, so the row may be leaving the
    // list that is currently on screen. Follow it rather than dropping the
    // user on a list their exercise just left.
    const movedTo = ex.muscle;
    await saveExerciseEdit(ex.id, ex);
    setEditingId(null);
    if (movedTo !== muscle) setMuscle(movedTo);
    refresh();
  }

  async function handleRevert(id) {
    await revertExerciseEdit(id);
    setEditingId(null);
    refresh();
  }

  const rowStyle = {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
    background: COLORS.surface,
    border: `1px solid ${COLORS.line}`,
    borderRadius: 12,
    padding: "11px 12px",
  };

  /* ---- Level 1: muscle groups, or search results across all of them ---- */
  if (!muscle) {
    // Browsing by body part only works if you already know which body part
    // the app filed something under, and it silently fails for anyone whose
    // word for a movement is not the one on the entry — a press-up is a
    // Push-Up here. Search matches aliases as well as names.
    const q = query.trim();
    const results = q
      ? muscles
          .map((m) => ({ muscle: m, matches: visibleExercises(m).filter((e) => exerciseMatchesQuery(e, q)) }))
          .filter((g) => g.matches.length)
      : null;

    return (
      <div style={{ paddingBottom: 40 }}>
        <TopBar title="Exercise Database" onBack={onBack} />
        <div style={{ padding: "0 20px 16px", color: COLORS.textDim, fontSize: 13, lineHeight: 1.5 }}>
          This list shows all the exercises in Skid Marks, by body part. Change the order to change which exercises the app suggests first. You can edit any exercise. You can remove exercises that you cannot do or do not want to do. You can also add your own exercises.
        </div>
        <div style={{ padding: "0 20px 12px" }}>
          <input
            type="text"
            placeholder="Search exercises…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            style={{ width: "100%", boxSizing: "border-box", background: COLORS.surfaceRaised, border: `1px solid ${COLORS.line}`, borderRadius: 10, padding: "10px 12px", color: COLORS.text, fontSize: 13.5 }}
          />
        </div>

        {results && (
          <div style={{ padding: "0 20px", display: "flex", flexDirection: "column", gap: 8 }}>
            {results.length === 0 && (
              <div style={{ color: COLORS.textDim, fontSize: 13, padding: "8px 2px" }}>
                No exercise matches “{q}”. To add it, open a body part below.
              </div>
            )}
            {results.map((g) => (
              <div key={g.muscle}>
                <div style={{ color: COLORS.textDim, fontSize: 10.5, fontFamily: "'Oswald', sans-serif", letterSpacing: 1.2, textTransform: "uppercase", margin: "6px 2px 6px" }}>
                  {g.muscle}
                </div>
                <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                  {g.matches.map((e) => (
                    <button key={e.id} onClick={() => { setQuery(""); setMuscle(g.muscle); setShowRemoved(false); }} style={{ ...rowStyle, textAlign: "left" }}>
                      <span style={{ color: COLORS.text, fontSize: 13.5 }}>{e.name}</span>
                      <ChevronRight size={15} color={COLORS.accent} />
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}

        {!results && (() => {
          const added = addedExercises();
          const diff = stockDifferences();
          const changes = diff.edited.length + diff.removed.length + diff.reordered.length;
          return (
            <div style={{ padding: "0 20px 14px" }}>
              <div style={{ color: COLORS.textDim, fontSize: 10.5, fontFamily: "'Oswald', sans-serif", letterSpacing: 1.2, textTransform: "uppercase", margin: "4px 2px 6px" }}>
                Added exercises ({added.length})
              </div>
              <div data-testid="added-exercises" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                {added.length === 0 && (
                  <div style={{ color: COLORS.textDim, fontSize: 12.5, padding: "2px 2px 4px" }}>You did not add exercises yet. Open a body part and tap "Add Exercise".</div>
                )}
                {added.map((e) => (
                  <button key={e.id} data-testid="added-exercise" onClick={() => { setMuscle(e.muscle); setShowRemoved(false); }} style={{ ...rowStyle, textAlign: "left" }}>
                    <span style={{ minWidth: 0 }}>
                      <span style={{ display: "block", color: COLORS.text, fontSize: 13.5 }}>{e.name}</span>
                      <span style={{ display: "block", color: COLORS.textDim, fontSize: 11.5 }}>{e.muscle}</span>
                    </span>
                    <ChevronRight size={15} color={COLORS.accent} />
                  </button>
                ))}
              </div>
              <div style={{ marginTop: 12, background: COLORS.surface, border: `1px solid ${restoreArmed ? COLORS.bad : COLORS.line}`, borderRadius: 12, padding: 12 }}>
                <div style={{ color: COLORS.text, fontSize: 13, fontFamily: "'Oswald', sans-serif", textTransform: "uppercase", letterSpacing: 0.5 }}>Restore the stock database</div>
                <div style={{ color: COLORS.textDim, fontSize: 12, lineHeight: 1.45, margin: "4px 0 10px" }}>
                  {changes === 0
                    ? "Your database is the same as the stock database. Your added exercises stay."
                    : `This puts back the stock names, muscles and order. It undoes ${diff.edited.length} edited, ${diff.removed.length} removed and ${diff.reordered.length} reordered body parts. Your added exercises and all your logged sets stay.`}
                </div>
                <button data-testid="restore-stock" disabled={changes === 0} onClick={handleRestore} style={{ width: "100%", minHeight: 44, borderRadius: 10, border: `1px solid ${restoreArmed ? COLORS.bad : COLORS.line}`, background: restoreArmed ? COLORS.bad : COLORS.surfaceRaised, color: restoreArmed ? COLORS.onAccent : changes === 0 ? COLORS.textDim : COLORS.text, fontFamily: "'Oswald', sans-serif", fontSize: 13, textTransform: "uppercase", display: "flex", alignItems: "center", justifyContent: "center", gap: 6, opacity: changes === 0 ? 0.6 : 1 }}>
                  <RotateCcw size={14} /> {restoreArmed ? "Tap again to restore" : "Restore"}
                </button>
                {restoreArmed && (
                  <button onClick={() => setRestoreArmed(false)} style={{ width: "100%", minHeight: 40, color: COLORS.textDim, fontSize: 12 }}>Cancel</button>
                )}
                {restoreDone && (
                  <div data-testid="restore-done" style={{ color: COLORS.ok, fontSize: 12, marginTop: 8 }}>
                    Done. The stock database is back. Your {added.length} added exercise{added.length === 1 ? "" : "s"} stayed.
                  </div>
                )}
              </div>
            </div>
          );
        })()}

        <div style={{ padding: "0 20px", display: "flex", flexDirection: "column", gap: 8, ...(results ? { display: "none" } : {}) }}>
          {muscles.map((m, mi) => {
            const visible = visibleExercises(m).length;
            const hidden = (EXERCISES[m] || []).length - visible;
            return (
              <button key={m} data-tour={mi === 0 ? "exercise-db-list" : undefined} onClick={() => { setMuscle(m); setShowRemoved(false); }} style={{ ...rowStyle, textAlign: "left" }}>
                <span style={{ color: COLORS.text, fontFamily: "'Oswald', sans-serif", fontSize: 15, textTransform: "uppercase" }}>{m}</span>
                <span style={{ display: "flex", alignItems: "center", gap: 8, color: COLORS.textDim, fontSize: 11.5, fontFamily: "'JetBrains Mono', monospace", flexShrink: 0 }}>
                  {visible}{hidden > 0 ? ` (+${hidden} removed)` : ""}
                  <ChevronRight size={15} color={COLORS.accent} />
                </span>
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  /* ---- Level 2: every exercise in this muscle group, one flat ranking ---- */
  const all = EXERCISES[muscle] || [];
  const shown = showRemoved ? all : all.filter((e) => !HIDDEN_EXERCISE_IDS.has(e.id));
  const shownIds = shown.map((e) => e.id);
  return (
    <div style={{ paddingBottom: 40 }}>
      <TopBar title={muscle} onBack={() => setMuscle(null)} />
      <div style={{ padding: "0 20px 14px", color: COLORS.textDim, fontSize: 12.5 }}>
        This list shows all the variations in one ranking. The app suggests the top exercise first. To change the name, muscles or cue of an exercise, tap the pencil. Your logged sets stay with the exercise.
      </div>

      {adding && (
        <div style={{ padding: "0 20px 12px" }}>
          <NewExerciseForm
            muscles={muscles}
            defaultMuscle={muscle}
            onSave={handleSaveCustom}
            onCancel={() => setAdding(false)}
          />
        </div>
      )}

      <div style={{ padding: "0 20px", display: "flex", flexDirection: "column", gap: 8 }}>
        {shown.map((ex, i) => {
          const removed = HIDDEN_EXERCISE_IDS.has(ex.id);
          if (editingId === ex.id) {
            return (
              <div key={ex.id}>
                <NewExerciseForm
                  muscles={muscles}
                  initial={editableForm(ex)}
                  onSave={handleSaveEdit}
                  onCancel={() => setEditingId(null)}
                />
                {!ex.custom && isEdited(ex.id) && (
                  <button
                    onClick={() => handleRevert(ex.id)}
                    style={{ display: "block", margin: "-4px 0 12px", background: "transparent", border: "none", color: COLORS.textDim, fontSize: 12, fontFamily: "'Oswald', sans-serif", textTransform: "uppercase", letterSpacing: 0.5 }}
                  >
                    <RotateCcw size={12} style={{ verticalAlign: "-2px", marginRight: 5 }} />
                    Revert to the built-in version
                  </button>
                )}
              </div>
            );
          }
          const edited = !ex.custom && isEdited(ex.id);
          return (
            <div key={ex.id} style={{ ...rowStyle, opacity: removed ? 0.5 : 1 }}>
              <span style={{ display: "flex", alignItems: "baseline", gap: 8, minWidth: 0 }}>
                <span style={{ color: COLORS.textDim, fontSize: 11, fontFamily: "'JetBrains Mono', monospace", flexShrink: 0 }}>{i + 1}</span>
                <span style={{ minWidth: 0 }}>
                  <span style={{ display: "block", color: COLORS.text, fontSize: 13 }}>{ex.name}</span>
                  {methodsFor(ex.id).length > 1 && (
                    <span style={{ display: "block", color: COLORS.textDim, fontSize: 11 }}>{methodsFor(ex.id).join(" · ")}</span>
                  )}
                </span>
                {(ex.custom || edited) && (
                  <span style={{ color: COLORS.textDim, fontSize: 9.5, fontFamily: "'Oswald', sans-serif", letterSpacing: 1, textTransform: "uppercase", flexShrink: 0 }}>
                    {ex.custom ? "Yours" : "Edited"}
                  </span>
                )}
              </span>
              <ExerciseRowControls
                canUp={i > 0}
                canDown={i < shown.length - 1}
                onUp={() => moveExercise(muscle, shownIds, ex.id, -1)}
                onDown={() => moveExercise(muscle, shownIds, ex.id, 1)}
                onEdit={() => { setAdding(false); setEditingId(ex.id); }}
                onRemove={() => remove(ex, muscle)}
                removed={removed}
                onRestore={() => restore(ex)}
              />
            </div>
          );
        })}
      </div>

      <div style={{ padding: "16px 20px 0", display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10 }}>
        <button onClick={() => setShowRemoved((v) => !v)} style={{ color: COLORS.textDim, background: "transparent", border: "none", fontSize: 12, fontFamily: "'Oswald', sans-serif", textTransform: "uppercase", letterSpacing: 0.5 }}>
          {showRemoved ? "Hide removed" : "Show removed"}
        </button>
        {!adding && (
          <button onClick={() => { setEditingId(null); setAdding(true); }} style={{ display: "flex", alignItems: "center", gap: 5, color: COLORS.accent, background: "transparent", border: "none", fontSize: 12, fontFamily: "'Oswald', sans-serif", textTransform: "uppercase", letterSpacing: 0.5 }}>
            <Plus size={13} /> Add Exercise
          </button>
        )}
      </div>
    </div>
  );
}
