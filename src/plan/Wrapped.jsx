import { useEffect, useRef, useState } from "react";
import { X, Share2 } from "lucide-react";
import { COLORS, hexToRgba } from "../theme.js";
import { KEYS, getKey } from "../shared/store.js";
import { shareText } from "../lib/share.js";
import { loadPlanState, localToday } from "./planState.js";
import { computeWrapped, wrappedCards, wrappedShareText } from "./wrapped.js";
import { oswald, monoFont } from "./ui.jsx";

/* ---------------------------------------------------------------
   SKID MARKS WRAPPED (screen)

   Full-screen story cards. Tap the right side to go on, the left side
   to go back. Swipe also works. The numbers come from wrapped.js.
--------------------------------------------------------------- */

const SWIPE_PX = 40;

function toneColor(tone) {
  if (tone === "ok") return COLORS.ok;
  if (tone === "trend") return COLORS.trend;
  if (tone === "plain") return COLORS.text;
  return COLORS.accent;
}

export function Wrapped({ nav }) {
  const [data, setData] = useState(null);
  const [i, setI] = useState(0);
  const [note, setNote] = useState("");
  const touch = useRef(null);

  useEffect(() => {
    let off = false;
    (async () => {
      const [lifts, activities, state, profile] = await Promise.all([
        getKey(KEYS.workoutHistory, []),
        getKey(KEYS.activityHistory, []),
        loadPlanState().catch(() => ({})),
        getKey(KEYS.runProfile, null),
      ]);
      if (off) return;
      const settings = nav.settings || {};
      const liftUnit = settings.weightUnit === "lb" ? "lb" : "kg";
      const runUnits = (profile && profile.units) || "km";
      const w = computeWrapped({ lifts: lifts || [], activities: activities || [], plan: state && state.plan, today: localToday(), liftUnit, settings });
      setData({ w, liftUnit, runUnits, cards: wrappedCards(w, { liftUnit, runUnits }) });
    })();
    return () => {
      off = true;
    };
  }, []);

  if (!data) {
    return <div data-testid="wrapped-screen" style={{ position: "fixed", inset: 0, background: COLORS.bg, zIndex: 50 }} />;
  }

  const { cards } = data;
  const card = cards[Math.min(i, cards.length - 1)];
  const c = toneColor(card.tone);
  const go = (d) => setI((n) => Math.max(0, Math.min(cards.length - 1, n + d)));

  function onTap(e) {
    if (e.target.closest && e.target.closest("[data-wrapped-control]")) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    if (x < rect.width / 3) go(-1);
    else if (i === cards.length - 1) nav.back();
    else go(1);
  }

  async function share() {
    const r = await shareText(`Skid Marks Wrapped ${data.w.year}`, wrappedShareText(data.w, data));
    setNote(r === "copied" ? "The summary is on the clipboard." : r === "failed" ? "Sharing did not work on this device." : "");
  }

  const bigSize = card.small ? (String(card.big).length > 14 ? 34 : 44) : String(card.big).length > 6 ? 64 : 88;

  return (
    <div
      data-testid="wrapped-screen"
      onClick={onTap}
      onTouchStart={(e) => (touch.current = e.touches[0].clientX)}
      onTouchEnd={(e) => {
        if (touch.current === null) return;
        const dx = e.changedTouches[0].clientX - touch.current;
        touch.current = null;
        if (Math.abs(dx) > SWIPE_PX) {
          e.preventDefault();
          go(dx < 0 ? 1 : -1);
        }
      }}
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 50,
        background: `radial-gradient(120% 80% at 85% 10%, ${hexToRgba(c, 0.35)}, transparent 60%), radial-gradient(90% 60% at 0% 100%, ${hexToRgba(COLORS.accent, 0.18)}, transparent 70%), ${COLORS.bg}`,
        color: COLORS.text,
        display: "flex",
        flexDirection: "column",
        padding: "max(14px, env(safe-area-inset-top)) 20px max(20px, env(safe-area-inset-bottom))",
        userSelect: "none",
        cursor: "pointer",
        overflow: "hidden",
      }}
    >
      <style>{`
        @keyframes wrapIn { from { opacity: 0; transform: translateY(24px) scale(0.96); } to { opacity: 1; transform: none; } }
        @keyframes wrapBar { from { transform: scaleY(0); } to { transform: scaleY(1); } }
        @media (prefers-reduced-motion: reduce) { [data-wrap-anim] { animation: none !important; } }
      `}</style>

      {/* Progress: one bar per card. */}
      <div style={{ display: "flex", gap: 4, marginBottom: 10 }} aria-hidden>
        {cards.map((k, n) => (
          <div key={k.id} style={{ flex: 1, height: 3, borderRadius: 2, background: n <= i ? c : hexToRgba(COLORS.text, 0.2) }} />
        ))}
      </div>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <div style={{ fontFamily: oswald, textTransform: "uppercase", letterSpacing: 1.2, fontSize: 12, color: COLORS.textDim }}>
          Skid Marks · Wrapped {data.w.year}
        </div>
        <button data-wrapped-control data-testid="wrapped-close" aria-label="Close" onClick={() => nav.back()} style={{ minWidth: 44, minHeight: 44, display: "flex", alignItems: "center", justifyContent: "flex-end", color: COLORS.text }}>
          <X size={22} />
        </button>
      </div>

      <div key={card.id} data-wrap-anim data-testid={`wrapped-card-${card.id}`} style={{ flex: 1, display: "flex", flexDirection: "column", justifyContent: "center", animation: "wrapIn 450ms cubic-bezier(.2,.8,.2,1) both" }}>
        <div style={{ fontFamily: oswald, textTransform: "uppercase", letterSpacing: 1.5, fontSize: 15, color: c, marginBottom: 8 }}>{card.kicker}</div>
        <div style={{ display: "flex", alignItems: "baseline", flexWrap: "wrap", gap: "0 12px" }}>
          <div
            data-testid="wrapped-big"
            style={{
              fontFamily: card.small ? oswald : monoFont,
              textTransform: card.small ? "uppercase" : "none",
              fontWeight: 700,
              fontSize: bigSize,
              lineHeight: 1.02,
              color: COLORS.text,
              wordBreak: "break-word",
            }}
          >
            {card.big}
          </div>
          {card.unit && <div style={{ fontFamily: oswald, textTransform: "uppercase", fontSize: 22, color: c, letterSpacing: 1 }}>{card.unit}</div>}
        </div>
        {card.line && <div style={{ fontSize: 19, lineHeight: 1.4, marginTop: 18, maxWidth: 520 }}>{card.line}</div>}
        {card.sub && <div style={{ fontSize: 15, lineHeight: 1.45, marginTop: 10, color: COLORS.textDim, maxWidth: 520 }}>{card.sub}</div>}

        {card.bars && (
          <div aria-hidden style={{ display: "flex", alignItems: "flex-end", gap: 5, height: 90, marginTop: 26 }}>
            {card.bars.map((v, n) => {
              const max = Math.max(...card.bars, 1);
              return (
                <div key={n} style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", gap: 4 }}>
                  <div style={{ width: "100%", height: Math.max(3, (v / max) * 70), background: v === max ? c : hexToRgba(c, 0.4), borderRadius: 3, transformOrigin: "bottom", animation: `wrapBar 500ms ${n * 40}ms both` }} data-wrap-anim />
                  <div style={{ fontFamily: monoFont, fontSize: 9, color: COLORS.textDim }}>{"JFMAMJJASOND"[n]}</div>
                </div>
              );
            })}
          </div>
        )}

        {card.share && (
          <div style={{ marginTop: 26 }}>
            <button
              data-wrapped-control
              data-testid="wrapped-share"
              onClick={share}
              style={{ display: "inline-flex", alignItems: "center", gap: 8, minHeight: 48, padding: "0 20px", borderRadius: 24, background: COLORS.accent, color: COLORS.onAccent, fontFamily: oswald, textTransform: "uppercase", letterSpacing: 1, fontSize: 15 }}
            >
              <Share2 size={17} /> Share my summary
            </button>
            {note && <div style={{ fontSize: 13, color: COLORS.textDim, marginTop: 10 }}>{note}</div>}
          </div>
        )}
      </div>

      <div style={{ textAlign: "center", fontFamily: monoFont, fontSize: 12, color: COLORS.textDim }}>
        {i + 1} / {cards.length}
      </div>
    </div>
  );
}
