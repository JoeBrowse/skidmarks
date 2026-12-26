import { addActivities } from "./store.js";
import { isNativeRuntime } from "../lib/platform.js";
import { countRunsInGuide } from "../plan/logged.js";

/* ---------------------------------------------------------------
   HEALTH CONNECT (version 2.10; Android app only)

   Reads runs that other apps (watch apps, Strava, Google Fit, ...)
   wrote to Health Connect on the phone. It reads only exercise
   sessions, distance and heart rate, and only after the user allows
   it. It never writes. The data stays on the phone.

   Plugin: capacitor-health (MIT), registered as "HealthPlugin". In a
   browser there is no Health Connect: available() gives false.

   Each imported run goes through store.addActivities (one store, the
   duplicate check) and plan/logged.js (one rule for every logged run).
   A run that came from the Strava app is marked fromStrava, so that no
   sync sends it on, and it is shown only to its owner on this phone.
--------------------------------------------------------------- */

export const HC_PERMISSIONS = ["READ_WORKOUTS", "READ_DISTANCE", "READ_HEART_RATE"];
export const HC_RUN_TYPES = { RUNNING: "run", RUNNING_TREADMILL: "treadmill" };
export const HC_LAST_IMPORT_KEY = "health-connect-last-import";
const STRAVA_PACKAGE = "com.strava";

function plugin() {
  if (!isNativeRuntime()) return null;
  try {
    const C = typeof window !== "undefined" ? window.Capacitor : null;
    return C && C.Plugins && C.Plugins.HealthPlugin ? C.Plugins.HealthPlugin : null;
  } catch (e) {
    return null;
  }
}

/* One Health Connect workout to an activity for the store, or null (not a run, or no time). */
export function workoutToActivity(w) {
  if (!w) return null;
  const type = HC_RUN_TYPES[w.workoutType];
  if (!type) return null;
  const sec = Math.round(Number(w.duration) || (Date.parse(w.endDate) - Date.parse(w.startDate)) / 1000);
  if (!(sec > 0) || !w.startDate) return null;
  const meters = Number(w.distance);
  const km = meters > 0 ? Math.round(meters) / 1000 : null;
  const hr = (Array.isArray(w.heartRate) ? w.heartRate : []).map((s) => Number(s.bpm)).filter((b) => b > 30 && b < 240);
  const avgHR = hr.length ? Math.round(hr.reduce((a, b) => a + b, 0) / hr.length) : null;
  const maxHR = hr.length ? Math.max(...hr) : null;
  const pkg = String(w.sourceBundleId || "");
  return {
    type,
    startedAt: new Date(w.startDate).toISOString(),
    durationSec: sec,
    km,
    avgHR,
    maxHR,
    rpe: null,
    name: w.title || null,
    origin: "health-connect",
    recordedWith: "health-connect",
    externalId: w.id ? `hc:${w.id}` : null,
    sourceApp: pkg || null,
    fromStrava: pkg === STRAVA_PACKAGE || pkg.startsWith(`${STRAVA_PACKAGE}.`),
  };
}

export function workoutsToActivities(list) {
  return (list || []).map(workoutToActivity).filter(Boolean);
}

/* True when the phone has Health Connect and the app can use it. */
export async function available() {
  const H = plugin();
  if (!H) return false;
  try {
    const r = await H.isHealthAvailable();
    return !!(r && r.available);
  } catch (e) {
    return false;
  }
}

/* Asks the user for read access. Returns true when exercise sessions may be read. */
export async function connect() {
  const H = plugin();
  if (!H) return false;
  const r = await H.requestHealthPermissions({ permissions: HC_PERMISSIONS });
  const list = (r && r.permissions) || [];
  return list.some((p) => p && (p.READ_WORKOUTS === true || p.workouts === true));
}

export async function openSettings() {
  const H = plugin();
  if (H) await H.openHealthConnectSettings();
}

export async function installHealthConnect() {
  const H = plugin();
  if (H) await H.showHealthConnectInPlayStore();
}

/* Reads the runs of the last `days` days and saves the new ones.
   Returns { added, duplicates, found }. */
export async function importRuns({ days = 30, now = new Date() } = {}) {
  const H = plugin();
  if (!H) throw new Error("Health Connect works only in the Android app.");
  const end = now.toISOString();
  const start = new Date(now.getTime() - days * 24 * 3600 * 1000).toISOString();
  const r = await H.queryWorkouts({ startDate: start, endDate: end, includeHeartRate: true, includeRoute: false, includeSteps: false });
  const runs = workoutsToActivities(r && r.workouts);
  const res = await addActivities(runs, { source: "health-connect" });
  await countRunsInGuide(res.records);
  return { added: res.added, duplicates: res.duplicates, found: runs.length };
}
