import { useEffect, useState } from "react";
import { ChevronRight, Dumbbell, Clock, TrendingUp, User } from "lucide-react";
import { MUSCLE_GROUPS } from "../lib/recovery.js";
import { safeGet } from "../lib/storage.js";
import { COLORS } from "../theme.js";
import { weekStreak } from "../shared/load.js";
import { listActivities } from "../shared/store.js";

/* ---------------------------------------------------------------
   STATS (version 2.11.3)

   The four stat tiles (personal info, sets this week, week streak,
   1RM goals) and a link to the progress charts. Before 2.11.3 they
   were on the Lift home. Now they are on Home (mode "plan").
   open(id) opens a Lift screen: "pb", "volume", "streak", "onerm" or
   "progress".
--------------------------------------------------------------- */

export async function loadStats(settings) {
  const hist = (await safeGet("workout-history")) || [];
  const goals = (await safeGet("1rm-goals")) || {};
  const bodyweight = (await safeGet("bodyweight")) || null;
  const everything = await listActivities(settings);
  const cutoff = new Date();
  cutoff.setHours(0, 0, 0, 0);
  cutoff.setDate(cutoff.getDate() - 6);
  let sets = 0;
  hist.forEach((s) => {
    if (new Date(s.date) < cutoff) return;
    (s.exercises || []).forEach((ex) => {
      if (MUSCLE_GROUPS.includes(ex.muscle)) sets += (ex.sets || []).length;
    });
  });
  return { bodyweight, sets, streak: weekStreak(everything), goals: Object.keys(goals).length };
}

export function StatsPanel({ settings, reloadKey, open, testId = "stats" }) {
  const [s, setS] = useState(null);
  useEffect(() => {
    let off = false;
    loadStats(settings).then((v) => !off && setS(v)).catch(() => !off && setS({ bodyweight: null, sets: 0, streak: 0, goals: 0 }));
    return () => {
      off = true;
    };
  }, [reloadKey]);

  const tileStyle = { width: "calc(50% - 5px)", background: COLORS.surface, border: `1px solid ${COLORS.line}`, borderRadius: 14, padding: 14, textAlign: "left", boxSizing: "border-box" };
  const valStyle = { color: COLORS.text, fontFamily: "'Oswald', sans-serif", fontSize: 22, lineHeight: 1 };
  const labelStyle = { color: COLORS.textDim, fontSize: 10.5, fontFamily: "'Oswald', sans-serif", letterSpacing: 0.5, textTransform: "uppercase", marginTop: 6 };
  const bw = s && s.bodyweight;
  const tiles = [
    { key: "info", id: "pb", value: bw ? `${bw.value}${bw.unit}` : "—", label: "Personal Info", icon: <User size={13} color={COLORS.accent} /> },
    { key: "vol", id: "volume", value: s ? s.sets : "–", label: "Sets This Week", icon: <Dumbbell size={13} color={COLORS.accent} /> },
    { key: "streak", id: "streak", value: s ? s.streak : "–", label: "Week Streak", icon: <Clock size={13} color={COLORS.accent} /> },
    { key: "goals", id: "onerm", value: s ? s.goals : "–", label: "1RM Goals", icon: <TrendingUp size={13} color={COLORS.accent} /> },
  ];
  return (
    <div data-testid={testId} style={{ marginBottom: 16 }}>
      <div style={{ fontFamily: "'Oswald', sans-serif", fontSize: 16, textTransform: "uppercase", letterSpacing: 0.5, color: COLORS.text, marginBottom: 12 }}>Stats</div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
        {tiles.map((t) => (
          <button key={t.key} data-testid={`${testId}-${t.key}`} onClick={() => open(t.id)} style={tileStyle}>
            <div style={{ display: "flex", alignItems: "center", gap: 5, marginBottom: 8 }}>{t.icon}</div>
            <div style={valStyle}>{t.value}</div>
            <div style={labelStyle}>{t.label}</div>
          </button>
        ))}
        <button
          data-testid={`${testId}-progress`}
          onClick={() => open("progress")}
          style={{ width: "100%", background: COLORS.surface, border: `1px solid ${COLORS.line}`, borderRadius: 14, padding: "13px 14px", textAlign: "left", display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}
        >
          <span style={{ display: "flex", alignItems: "center", gap: 7, minWidth: 0 }}>
            <TrendingUp size={14} color={COLORS.accent} />
            <span style={{ color: COLORS.text, fontFamily: "'Oswald', sans-serif", fontSize: 13, textTransform: "uppercase", lineHeight: 1.2 }}>Progress Charts</span>
          </span>
          <ChevronRight size={15} color={COLORS.textDim} style={{ flexShrink: 0 }} />
        </button>
      </div>
    </div>
  );
}
