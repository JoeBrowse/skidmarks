/* The two modes, in switch order. Data only (no components), so any
   file can import it without an import cycle. The home components are
   joined to these in src/modes/index.js.

   Version 2.10: two tabs, Home and Lift. The id of Home stays "plan", so
   old settings still load. The old "run" mode opens Home. */
export const MODE_LIST = [
  { id: "plan", label: "Home", desc: "Log a run or a lift, see how tired you are, and this week." },
  { id: "lift", label: "Lift", desc: "The gym tracker: workouts, programmes and muscle readiness." },
];
const OLD_MODES = { run: "plan" };

export const MODE_IDS = MODE_LIST.map((m) => m.id);
export const DEFAULT_MODE = "lift";

export function normaliseMode(value) {
  if (OLD_MODES[value]) return OLD_MODES[value];
  return MODE_IDS.includes(value) ? value : DEFAULT_MODE;
}
