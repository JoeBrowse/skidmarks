import { useState } from "react";
import { Footprints, Dumbbell, Shuffle, Check, X } from "lucide-react";
import { hexToRgba, COLORS } from "../theme.js";
import * as engine from "../run/engine.js";
import { applyEvent, gymLabel } from "./planState.js";
import { missedRunBefore } from "./unplanned.js";
import { st, oswald, Btn, Chip, Notice, WEEK_ORDER, DAY_SHORT, DAY_LONG } from "./ui.jsx";
import { warmupContext } from "../runui/RunHome.jsx";

/* ---------------------------------------------------------------
   PLAN HOME: TODAY (version 2.7)

   - MissedBanner: a planned run from the last 3 days that is not done.
     "Do it today" moves it to today (engine event catchUp); "Skip it"
     drops it.
   - TodaySessions: today's run and gym session, each with Move and Skip.
   - BigActions: three large buttons: Log a run, Log a lift, Move or skip.
   - DaySheet: a bottom sheet for one day: move or skip each session, and
     for today "I feel really tired", "I am ill", "Something hurts".
   - WeekRow: the week; tap a day to open its sheet.
--------------------------------------------------------------- */

const big = { minHeight: 76, borderRadius: 16, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 6, fontFamily: oswald, fontSize: 13.5, textTransform: "uppercase", letterSpacing: 0.5, padding: "10px 6px", boxSizing: "border-box" };
const linkBtn = { minHeight: 44, padding: "0 12px", borderRadius: 10, background: "transparent", border: `1px solid ${COLORS.line}`, color: COLORS.text, fontSize: 13 };

export function MissedBanner({ plan, today, nav, onChanged }) {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const miss = missedRunBefore(plan, today);
  const todayDay = plan ? engine.allDays(plan).find((d) => d.iso === today) : null;
  if (!miss) return null;
  const todayHasRun = todayDay && engine.isRun(todayDay) && !todayDay.done;
  const dayName = DAY_LONG[engine.weekdayOf(miss.iso)];
  async function act(event) {
    setBusy(true);
    const { result } = await applyEvent(event, { today });
    setBusy(false);
    if (result.refused) return setMsg(result.reason);
    nav.reload();
    onChanged();
  }
  return (
    <div data-testid="missed-banner" style={{ background: hexToRgba(COLORS.accent, 0.1), border: `1px solid ${COLORS.accent}`, borderRadius: 16, padding: 14, marginBottom: 12 }}>
      <div style={{ ...st.title(15), marginBottom: 4 }}>You missed {dayName}'s run</div>
      <div style={{ ...st.body(), marginBottom: 10 }}>
        {miss.title}{miss.km ? `, ${engine.fmtKm(miss.km)}` : ""}. {todayHasRun ? "Today already has a run, so you can skip the missed one." : "Do it today, or let it go. Missing one run is fine."}
      </div>
      <div style={{ display: "flex", gap: 8 }}>
        {!todayHasRun && (
          <Btn testId="missed-today" disabled={busy} onClick={() => act({ type: "catchUp", fromIso: miss.iso, toIso: today })} style={{ flex: 1 }}>
            Do it today
          </Btn>
        )}
        <Btn kind="secondary" testId="missed-skip" disabled={busy} onClick={() => act({ type: "drop", iso: miss.iso })} style={{ flex: 1 }}>
          Skip it
        </Btn>
      </div>
      {msg && <div style={{ ...st.body(), color: COLORS.bad, marginTop: 8 }}>{msg}</div>}
    </div>
  );
}

/* Today's run and gym session. Each shows Move and Skip. */
export function TodaySessions({ info, data, tempC, onOpenDay }) {
  const { plan, profile, units, today } = data;
  const run = info.run;
  const gym = info.gym && info.gym.advice !== "rest" ? info.gym : null;
  if (!run && !gym) return null;
  const warm = run && !run.done ? engine.warmupFor(run, warmupContext(plan, profile, tempC)) : null;
  const ranToday = run && run.done;
  const row = (kind, title, detail, done, extra) => (
    <div data-testid={`today-${kind}`} style={{ display: "flex", alignItems: "center", gap: 12, padding: "12px 14px", borderTop: kind === "gym" && run ? `1px solid ${COLORS.line}` : "none" }}>
      <span style={{ width: 36, height: 36, borderRadius: 10, display: "flex", alignItems: "center", justifyContent: "center", background: done ? hexToRgba(COLORS.ok, 0.15) : COLORS.surfaceRaised, flexShrink: 0 }}>
        {done ? <Check size={18} color={COLORS.ok} /> : kind === "run" ? <Footprints size={18} color={COLORS.accent} /> : <Dumbbell size={18} color={COLORS.text} />}
      </span>
      <span style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 2 }}>
        <span style={{ ...st.title(16), textDecoration: done ? "line-through" : "none", opacity: done ? 0.7 : 1 }}>{title}</span>
        {detail && <span style={{ ...st.body(), fontSize: 12.5 }}>{detail}</span>}
        {extra && <span style={{ ...st.body(), fontSize: 12.5, color: COLORS.text }}>{extra}</span>}
      </span>
      {!done && (
        <button data-testid={`today-${kind}-change`} onClick={() => onOpenDay(today)} style={{ ...linkBtn, flexShrink: 0 }}>
          Move or skip
        </button>
      )}
    </div>
  );
  return (
    <div data-testid="today-sessions" style={{ background: COLORS.surface, border: `1px solid ${COLORS.line}`, borderRadius: 16, marginBottom: 12, overflow: "hidden" }}>
      {run && row("run", run.title, [run.km ? engine.fmtKm(run.km, units) : null, run.min ? `about ${run.min} min` : null].filter(Boolean).join(" · "), !!run.done, warm ? (warm.kind === "easy" ? "Warm-up: start slowly" : `Warm-up: ${warm.minutes} min`) : run.moved ? run.adjusted : null)}
      {gym && row("gym", gymLabel(gym), gym.advice && gym.advice !== "normal" ? gym.reason : gym.note || null, !!info.gym.done, ranToday && !info.gym.done ? "You ran today. Keep this session, move it or skip it." : null)}
    </div>
  );
}

/* Three large buttons. */
export function BigActions({ info, nav, onOpenDay, today }) {
  const run = info.run && !info.run.done ? info.run : null;
  return (
    <div data-testid="big-actions" style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 8, marginBottom: 14 }}>
      <button data-testid="act-log-run" onClick={() => nav.go("run:log", run ? { iso: run.iso, workout: run } : {})} style={{ ...big, background: COLORS.accent, color: COLORS.onAccent, border: "none" }}>
        <Footprints size={22} />
        Log a run
      </button>
      <button data-testid="act-log-lift" onClick={() => nav.openLiftScreen("startChoice")} style={{ ...big, background: COLORS.surface, color: COLORS.text, border: `1px solid ${COLORS.line}` }}>
        <Dumbbell size={22} color={COLORS.accent} />
        Log a lift
      </button>
      <button data-testid="act-change" onClick={() => onOpenDay(today)} style={{ ...big, background: COLORS.surface, color: COLORS.text, border: `1px solid ${COLORS.line}` }}>
        <Shuffle size={22} color={COLORS.accent} />
        Move or skip
      </button>
    </div>
  );
}

/* The week: tap a day to move or skip its sessions. */
export function WeekRow({ data, onOpenDay }) {
  const { plan, today, master } = data;
  let week = plan ? engine.weekOf(plan, today) : null;
  if (plan && !week && today < plan.startIso) week = plan.weeks[0];
  const monday = week ? week.startIso : engine.mondayOf(today);
  return (
    <div data-testid="week-row" style={{ display: "grid", gridTemplateColumns: "repeat(7, minmax(0, 1fr))", gap: 4, marginBottom: 14 }}>
      {WEEK_ORDER.map((dow, i) => {
        const iso = engine.addDays(monday, i);
        const d = week ? week.days[i] : null;
        const gym = d ? (d.gym && d.gym.advice !== "rest" ? d.gym : null) : master && (master.gymDays || []).find((g) => Number(g.day) === dow);
        const run = d && engine.isRun(d);
        const hard = run && (d.intensity === "hard" || d.intensity === "race" || d.intensity === "long");
        const isToday = iso === today;
        const past = iso < today;
        const label = run ? (d.intensity === "long" ? "Long" : hard ? "Hard" : "Easy") : gym ? (gym.name || ({ upper: "Upper", lower: "Lower", full: "Full", legs: "Legs" })[gym.type] || "Gym") : "Rest";
        const done = (run && d.done) || (!run && gym && d && d.gymDone);
        return (
          <button
            key={iso}
            data-testid={`week-${iso}`}
            onClick={() => onOpenDay(iso)}
            aria-label={`${DAY_LONG[dow]}: ${label}${done ? ", done" : ""}`}
            style={{ minHeight: 64, borderRadius: 12, padding: "6px 0", display: "flex", flexDirection: "column", alignItems: "center", gap: 4, minWidth: 0, background: isToday ? hexToRgba(COLORS.accent, 0.12) : COLORS.surface, border: `1px solid ${isToday ? COLORS.accent : COLORS.line}`, opacity: past && !isToday ? 0.6 : 1 }}
          >
            <span style={{ ...st.label(), fontSize: 10.5, color: isToday ? COLORS.accent : COLORS.textDim }}>{DAY_SHORT[dow]}</span>
            {done ? <Check size={15} color={COLORS.ok} /> : <span style={{ width: 10, height: 10, borderRadius: 5, background: run ? (hard ? COLORS.accent : "transparent") : gym ? COLORS.textDim : "transparent", border: `2px solid ${run ? COLORS.accent : gym ? COLORS.textDim : COLORS.line}`, boxSizing: "border-box" }} />}
            <span style={{ fontSize: 10, color: COLORS.textDim, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", maxWidth: "100%", padding: "0 2px" }}>{label}</span>
          </button>
        );
      })}
    </div>
  );
}

/* A bottom sheet for one day. */
export function DaySheet({ iso, data, nav, onClose, onChanged }) {
  const { plan, today } = data;
  const [picking, setPicking] = useState(null); // 'run' | 'gym'
  const [msg, setMsg] = useState(null); // { text, offers }
  const [busy, setBusy] = useState(false);
  const day = plan ? engine.allDays(plan).find((d) => d.iso === iso) : null;
  const run = day && engine.isRun(day) && !day.done ? day : null;
  const gym = day && day.gym && !day.gymDone && day.gym.advice !== "rest" ? day.gym : null;
  const isToday = iso === today;
  const past = iso < today;

  async function act(event, after) {
    setBusy(true);
    const { result } = await applyEvent(event, { today });
    setBusy(false);
    setPicking(null);
    if (result.refused) return setMsg({ text: result.reason, bad: true });
    nav.reload();
    onChanged();
    setMsg({ text: result.message || "Done.", offers: result.offers || [] });
    if (after) after(result);
  }

  // The days a session can move to: the next 7 days from today.
  const targets = [];
  for (let k = 0; k <= 7; k++) {
    const t = engine.addDays(today, k);
    if (t === iso) continue;
    const td = plan && engine.allDays(plan).find((d) => d.iso === t);
    if (!td) continue;
    targets.push({ iso: t, td });
  }
  const runOk = (t) => (past ? false : engine.checkMove(plan, iso, t, today).ok);
  const gymOk = (td) => !(td.gym && !td.gymDone && td.gym.advice !== "rest");

  return (
    <div data-testid="day-sheet" onClick={onClose} style={{ position: "fixed", inset: 0, zIndex: 160, background: "rgba(0,0,0,0.55)", display: "flex", alignItems: "flex-end", justifyContent: "center" }}>
      <div onClick={(e) => e.stopPropagation()} style={{ width: "100%", maxWidth: 480, maxHeight: "85vh", overflowY: "auto", background: COLORS.bg, borderRadius: "18px 18px 0 0", padding: "18px 18px calc(22px + env(safe-area-inset-bottom, 0px))", boxSizing: "border-box" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
          <span style={st.title(18)}>{isToday ? "Today" : engine.fmtDate(iso)}</span>
          <button aria-label="Close" onClick={onClose} style={{ width: 44, height: 44, display: "flex", alignItems: "center", justifyContent: "center", color: COLORS.textDim }}>
            <X size={20} />
          </button>
        </div>

        {msg && (
          <Notice tone={msg.bad ? "bad" : "ok"} testId="day-sheet-msg">
            {msg.text}
            {msg.offers && msg.offers.includes("skip-today") && (run || gym) && (
              <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
                {run && <Btn small testId="offer-skip-run" onClick={() => act({ type: "drop", iso })}>Skip today's run</Btn>}
                {gym && <Btn small kind="secondary" testId="offer-skip-gym" onClick={() => act({ type: "skipGym", iso })}>Skip the gym</Btn>}
              </div>
            )}
          </Notice>
        )}

        {!run && !gym && <div style={{ ...st.body(), marginBottom: 12 }}>{day && day.done ? "The run on this day is done." : "Nothing to move or skip on this day."}</div>}

        {run && (
          <div style={{ marginBottom: 14 }}>
            <div style={{ ...st.label(), marginBottom: 6 }}>Run</div>
            <div style={{ ...st.title(16), marginBottom: 8 }}>{run.title}</div>
            {past ? (
              <div style={{ display: "flex", gap: 8 }}>
                <Btn small testId="sheet-run-today" disabled={busy} onClick={() => act({ type: "catchUp", fromIso: iso, toIso: today })} style={{ flex: 1 }}>Do it today</Btn>
                <Btn small kind="secondary" testId="sheet-run-skip" disabled={busy} onClick={() => act({ type: "drop", iso })} style={{ flex: 1 }}>Skip it</Btn>
              </div>
            ) : (
              <div style={{ display: "flex", gap: 8 }}>
                <Btn small kind="secondary" testId="sheet-run-move" disabled={busy} onClick={() => setPicking(picking === "run" ? null : "run")} style={{ flex: 1 }}>Move to another day</Btn>
                <Btn small kind="secondary" testId="sheet-run-skip" disabled={busy} onClick={() => act({ type: "drop", iso })} style={{ flex: 1 }}>Skip it</Btn>
              </div>
            )}
            {picking === "run" && (
              <div data-testid="sheet-run-days" style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 8 }}>
                {targets.map(({ iso: t }) => {
                  const ok = runOk(t);
                  return (
                    <Chip key={t} testId={`move-run-${t}`} onClick={ok ? () => act({ type: "move", fromIso: iso, toIso: t }) : undefined} style={{ opacity: ok ? 1 : 0.4 }}>
                      {DAY_SHORT[engine.weekdayOf(t)]} {Number(t.slice(8))}
                    </Chip>
                  );
                })}
                <div style={{ ...st.body(), fontSize: 11.5, width: "100%" }}>Grey days break a safety rule. The run then swaps with that day's session.</div>
              </div>
            )}
          </div>
        )}

        {gym && (
          <div style={{ marginBottom: 14 }}>
            <div style={{ ...st.label(), marginBottom: 6 }}>Gym</div>
            <div style={{ ...st.title(16), marginBottom: 8 }}>{gymLabel(gym)}</div>
            <div style={{ display: "flex", gap: 8 }}>
              <Btn small kind="secondary" testId="sheet-gym-move" disabled={busy} onClick={() => setPicking(picking === "gym" ? null : "gym")} style={{ flex: 1 }}>Move to another day</Btn>
              <Btn small kind="secondary" testId="sheet-gym-skip" disabled={busy} onClick={() => act({ type: "skipGym", iso })} style={{ flex: 1 }}>Skip it</Btn>
            </div>
            {picking === "gym" && (
              <div data-testid="sheet-gym-days" style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 8 }}>
                {targets.map(({ iso: t, td }) => {
                  const ok = gymOk(td);
                  return (
                    <Chip key={t} testId={`move-gym-${t}`} onClick={ok ? () => act({ type: "moveGym", fromIso: iso, toIso: t }) : undefined} style={{ opacity: ok ? 1 : 0.4 }}>
                      {DAY_SHORT[engine.weekdayOf(t)]} {Number(t.slice(8))}
                    </Chip>
                  );
                })}
                <div style={{ ...st.body(), fontSize: 11.5, width: "100%" }}>Grey days already have a gym session.</div>
              </div>
            )}
          </div>
        )}

        {isToday && (
          <div>
            <div style={{ ...st.label(), marginBottom: 6 }}>How do you feel?</div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 7 }}>
              <Chip testId="feel-tired" onClick={() => act({ type: "tired" })}>I feel really tired</Chip>
              <Chip testId="feel-ill" onClick={() => { onClose(); nav.go("plan:life", { kind: "illness" }); }}>I am ill</Chip>
              <Chip testId="feel-hurt" onClick={() => { onClose(); nav.go("plan:life", { kind: "injury" }); }}>Something hurts</Chip>
              <Chip testId="feel-more" onClick={() => { onClose(); nav.go("plan:life", {}); }}>Something else</Chip>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
