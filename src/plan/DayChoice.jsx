import { COLORS } from "../theme.js";
import { localToday } from "./planState.js";
import { DAY_CHOICES, initialDay } from "./quickLog.js";
import { st, Chip } from "./ui.jsx";

/* ---------------------------------------------------------------
   DAY OF A LOGGED RUN (version 2.11.1)

   Three chips: Today, Yesterday and Choose date. "Choose date" opens a
   date box. The date cannot be in the future.
   value: { day: "today" | "yesterday" | "pick", pickIso }.
   The pure rules (initialDay, dayIso) are in quickLog.js.
--------------------------------------------------------------- */

export function DayChoice({ value, onChange, testId = "day" }) {
  const v = value || initialDay(localToday());
  return (
    <div data-testid={testId} style={{ marginBottom: 12 }}>
      <div style={{ ...st.body(), fontSize: 12, color: COLORS.textDim, marginBottom: 6 }}>Day of the run</div>
      <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
        {DAY_CHOICES.map((d) => (
          <Chip key={d.id} testId={`${testId}-${d.id}`} active={v.day === d.id} onClick={() => onChange({ ...v, day: d.id })}>
            {d.label}
          </Chip>
        ))}
      </div>
      {v.day === "pick" && (
        <input
          data-testid={`${testId}-date`}
          type="date"
          aria-label="Date of the run"
          value={v.pickIso || ""}
          max={localToday()}
          onChange={(e) => onChange({ ...v, pickIso: e.target.value })}
          style={{ ...st.field(), marginTop: 8 }}
        />
      )}
    </div>
  );
}
