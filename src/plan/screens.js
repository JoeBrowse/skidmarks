import { PlanSetup } from "./PlanSetup.jsx";
import { RunStart } from "./RunStart.jsx";
import { YourWeekScreen } from "./YourWeek.jsx";
import { WeekScreen } from "./WeekScreen.jsx";
import { LifeEvents } from "./LifeEvents.jsx";
import { WeeklyReview } from "./WeeklyReview.jsx";
import { RacesScreen } from "./RacesScreen.jsx";
import { AfterRace } from "./AfterRace.jsx";
import { BodyScreen } from "./BodyScreen.jsx";
import { ChangesScreen } from "./ChangesScreen.jsx";
import { SampleDemo } from "./SampleDemo.jsx";
// Imported for its side effect: reminders are scheduled again on each plan save.
import "./reminders.js";

/* Plan mode screens. Ids must start with "plan:". See src/modes/README.md. */
export const PLAN_SCREENS = {
  // Version 2.9: the short running guide. The full wizard stays as "More options".
  "plan:setup": { Component: RunStart },
  "plan:setup-advanced": { Component: PlanSetup },
  "plan:your-week": { Component: YourWeekScreen },
  "plan:week": { Component: WeekScreen },
  "plan:life": { Component: LifeEvents },
  "plan:review": { Component: WeeklyReview },
  "plan:races": { Component: RacesScreen },
  "plan:after-race": { Component: AfterRace },
  "plan:body": { Component: BodyScreen },
  "plan:changes": { Component: ChangesScreen },
  "plan:demo": { Component: SampleDemo },
};
