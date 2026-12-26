import { RecordScreen } from "./RecordScreen.jsx";
import { SummaryScreen } from "./SummaryScreen.jsx";
import { PlanWeeksScreen } from "./PlanWeeksScreen.jsx";
import { ProgressScreen } from "./ProgressScreen.jsx";
import { ActivityScreen } from "./ActivityScreen.jsx";
import { ZonesScreen } from "./ZonesScreen.jsx";
import { FuelScreen } from "./FuelScreen.jsx";
import { ShoesScreen } from "./ShoesScreen.jsx";
import { CheckinScreen } from "./CheckinScreen.jsx";
import { LogRunScreen } from "./LogRunScreen.jsx";

/* Run screens. Ids must start with "run:". See src/modes/README.md.
   Version 2.10 deleted the weather, routes, coach, cycle log and workout
   builder screens: no home linked to them. Their stored data stays.
   The run engine (no UI) lives in src/run/. */
export const RUN_SCREENS = {
  "run:record": { Component: RecordScreen },
  "run:summary": { Component: SummaryScreen },
  "run:plan": { Component: PlanWeeksScreen },
  "run:progress": { Component: ProgressScreen },
  "run:activity": { Component: ActivityScreen },
  "run:zones": { Component: ZonesScreen },
  "run:fuel": { Component: FuelScreen },
  "run:shoes": { Component: ShoesScreen },
  "run:checkin": { Component: CheckinScreen },
  "run:log": { Component: LogRunScreen },
};
