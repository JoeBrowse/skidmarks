import { loadPlanState, markDone } from "./planState.js";
import { guideRunFor } from "./weekTally.js";
import { isRunType } from "./unplanned.js";

/* ---------------------------------------------------------------
   ONE RULE FOR EVERY LOGGED RUN (version 2.10; spec v1.1 section 14)

   The quick log, the GPS recorder, a file import, Health Connect and
   the watch all use this rule. A run never moves the guide's sessions
   and never sends a "Plan updated" notice. When a guide exists, the run
   counts as one guide run of its week (weekTally.guideRunFor): the run
   of that day, else the nearest easy run that is not done.
--------------------------------------------------------------- */

const dateOf = (a) => a.date || (a.startedAt ? String(a.startedAt).slice(0, 10) : null);

/* Counts one saved run in the guide. Returns the guide day, or null. Never throws. */
export async function countRunInGuide(record) {
  try {
    if (!record || !isRunType(record.type)) return null;
    const iso = dateOf(record);
    if (!iso) return null;
    const state = await loadPlanState();
    const g = guideRunFor(state.plan, iso);
    if (!g) return null;
    await markDone(g.iso, record.id);
    return g;
  } catch (e) {
    return null;
  }
}

/* Counts many saved runs (an import, Health Connect, the watch), oldest first. */
export async function countRunsInGuide(records) {
  const runs = (records || []).filter((r) => r && isRunType(r.type)).sort((a, b) => String(dateOf(a)).localeCompare(String(dateOf(b))));
  let n = 0;
  for (const r of runs) if (await countRunInGuide(r)) n++;
  return n;
}
