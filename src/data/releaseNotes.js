/* ---------------------------------------------------------------
   WHAT'S NEW

   Shown once per version, on the first launch after an update. Upgrades
   are silent otherwise — someone who installed a new APK has no idea what
   changed unless the app tells them.

   Deliberately not shown on a brand-new install: a first-time user gets
   the tour instead, and a changelog for a release they never saw is
   noise. The stored version is set on first run without the screen ever
   appearing, so the first thing they see is the tour and the first
   changelog they get is the next real update.

   To ship a release: bump "version" in package.json (Vite reads it into
   __APP_VERSION__) and add an entry at the top of RELEASE_NOTES. If the
   version has no entry the screen never appears, so forgetting the notes
   fails quietly rather than showing an empty modal.
--------------------------------------------------------------- */

export const APP_VERSION = typeof __APP_VERSION__ === "string" ? __APP_VERSION__ : "0.0.0";
export const LAST_SEEN_VERSION_KEY = "last-seen-version";


export const RELEASE_NOTES = [
  {
    version: "2.11.5",
    released: "2026-12-29",
    headline: "Fair set colours, and added exercises go to the bottom.",
    items: [
      { title: "No red for a new way", body: "The set colours (red, amber, green) compare only with a session done the same way. Your first Machine Shoulder Press has no colour, even when you did Barbell before. The finish summary uses the same rule." },
      { title: "Warm-up for a new way", body: "The suggested warm-up uses percents when you have not done this way before. It no longer uses the weight of another way." },
      { title: "Added exercises go to the bottom", body: "An exercise that you add during a workout goes to the bottom of the list. The app does not move it." },
    ],
  },
  {
    version: "2.11.4",
    released: "2026-12-26",
    headline: "The guide runs are a bar on Home.",
    items: [
      { title: "Guide bar on Home", body: "The runs of your running guide for this week are in one bar near the top of Home. Each run shows its time and distance. Tap a run to record it with GPS or to log it." },
      { title: "No body map on Home", body: "The body map is on the Lift tab only. Home still tells you how ready you are." },
      { title: "Clearer body map in light mode", body: "In light mode, a thin dark line goes round each part of the body map." },
      { title: "Exercise list fix", body: "An exercise with more than one way is now as wide as the other rows. The name and \"N ways\" no longer touch." },
    ],
  },
  {
    version: "2.11.3",
    released: "2026-12-26",
    headline: "Stats and the cardio log are on Home.",
    items: [
      { title: "Stats on Home", body: "Personal info, sets this week, week streak, 1RM goals and the progress charts moved from Lift to Home." },
      { title: "Cardio log on Home", body: "\"Cardio & activity\" moved from Lift to Home. The Exercise Database stays in Lift." },
    ],
  },
  {
    version: "2.11.2",
    released: "2026-12-26",
    headline: "Log a run: number boxes, no sliders.",
    items: [
      { title: "Type or tap", body: "Distance, time and effort are now number boxes. Type a value, or tap − and +. Distance moves 0.1, time moves 1 second and effort moves 1." },
      { title: "Hold to move faster", body: "Hold − or + to repeat. Time then moves 10 seconds, then 1 minute. Distance then moves 1." },
    ],
  },
  {
    version: "2.11.1",
    released: "2026-12-26",
    headline: "Log a run on any day. Simpler new programme screen.",
    items: [
      { title: "Day of the run", body: "When you log a run, select Today, Yesterday or Choose date. The date cannot be in the future." },
      { title: "New programme: three choices", body: "Guided (beta), Preset and Custom. Tap Preset to see all the ready-made splits." },
    ],
  },
  {
    version: "2.11.0",
    released: "2026-12-26",
    headline: "Lift: one exercise, many ways.",
    items: [
      { title: "Ways to do an exercise", body: "An exercise with more than one way (for example barbell, dumbbell or machine) has bubbles. Tap one to add that way. The name shows the full way, for example \"Incline Dumbbell Press\"." },
      { title: "Machine busy? Change the way", body: "In a workout, the bubbles under the name change the way at once. \"Last time\" then shows what you did that way." },
      { title: "Database review", body: "Every exercise was checked. There are more ways (for example T-Bar Row, Goblet Squat, Trap Bar Deadlift), 3 new exercises (Decline Press, Dumbbell Fly, Chin-Up), clearer names and corrected secondary muscles." },
      { title: "Added exercises and Restore", body: "The Exercise Database shows the exercises that you added. \"Restore\" puts back the stock names, muscles and order. Your added exercises and your logged sets stay." },
      { title: "Rep ranges", body: "Set a target rep range for an exercise in a programme, or in a free workout. The workout shows the range, what you did last time, and if you can add weight." },
      { title: "One warm-up set", body: "With warm-ups on, an exercise without a full warm-up now suggests one set at 50% of your working weight." },
    ],
  },
  {
    version: "2.10.0",
    released: "2026-12-26",
    headline: "Two tabs: Home and Lift.",
    items: [
      { title: "Two tabs", body: "Home has the run log, the body map and this week. Lift is the gym tracker. The Run tab is gone. GPS recording, file import, guide weeks and run progress open from Home." },
      { title: "Every logged run counts the same", body: "A run that you log, record, import or get from the watch counts as a guide run of that week. The guide does not move your other runs." },
      { title: "Guide weeks have no fixed days", body: "Tap a week to see what it can look like and how many runs you logged. Run on the days that suit you." },
      { title: "Legs and running", body: "When a Lift workout has leg work, the app checks for a long or hard run in the last 24 hours. It also asks if a long run or a hard run comes soon. Then it suggests lighter leg work. This is information only." },
      { title: "Health Connect (Android)", body: "Data > Health Connect imports the runs that your watch app saves on the phone. The app reads only exercise sessions, distance and heart rate. It is new and not tested on every phone." },
      { title: "Finer control in the run log", body: "Use the − and + buttons, or tap a value to type it. Recovery now shows as days, for example \"about 2 days\"." },
    ],
  },
  {
    version: "2.9.0",
    released: "2026-12-26",
    headline: "Log first. The plan is optional.",
    items: [
      { title: "Your week is simpler", body: "Say how many days you lift and run each week, 1 to 7. For a lift cycle that repeats, pick Rolling (for example upper, lower, rest). There are no fixed days. Set your programme in Lift." },
      { title: "A big Log a run button", body: "Set the distance, the time and the effort with sliders. Save. The app shows the training load and how long your legs need." },
      { title: "The body map is on every home", body: "Plan, Run and Lift show how tired each muscle is. A long or hard run now counts as hard work for the legs. A short easy run counts as light work." },
      { title: "An optional running guide", body: "Give a recent run and a goal. The app shows how much to add each week, slowly. It does not give you orders each day." },
    ],
  },
  {
    version: "2.8.1",
    released: "2026-12-17",
    headline: "Wrapped is removed.",
    items: [
      {
        title: "Wrapped is removed",
        body: "The year-to-date Wrapped screen is no longer in the app. Plan home no longer shows the Wrapped card or link. Your data does not change.",
      },
    ],
  },
  {
    version: "2.7.0",
    released: "2026-12-02",
    headline: "A cleaner Plan home. Move or skip any session in two taps.",
    items: [
      {
        title: "Three big buttons",
        body: "Plan home has three large buttons: Log a run, Log a lift, and Move or skip.",
      },
      {
        title: "Missed a run?",
        body: "When you miss a run, Plan home asks: do it today, or skip it. If you log a run on a day with no planned run, it counts as the run that you missed in the last 3 days.",
      },
      {
        title: "Move or skip a session",
        body: "Tap any day in the week. Move the run or the gym session to another day, or skip it. The app keeps the safety rules: a heavy leg day too close to the long run becomes light.",
      },
      {
        title: "Tired, and nothing changed?",
        body: "If today is already easy, \"I feel really tired\" now offers to skip today. Rest helps more than an easy session.",
      },
    ],
  },
  {
    version: "2.6.0",
    released: "2026-11-30",
    headline: "Log a run three ways: record it, import it from your watch, or type it.",
    items: [
      {
        title: "Start or log this run",
        body: "Tap the run on Plan home. Choose how to log it: record it in the app with voice cues, import the file from your watch app or Strava, or type the time and the distance.",
      },
      {
        title: "Import from your watch",
        body: "Record the run with your watch app. Then import its FIT, GPX or TCX file. The app fills in the time, distance, splits and heart rate. You add how hard it was and a note. The planned run is then done.",
      },
      {
        title: "Type the stats",
        body: "No recording? Type the time and the distance, then how hard it was and a note.",
      },
    ],
  },
  {
    version: "2.5.0",
    released: "2026-11-29",
    headline: "A new Plan home: one clear message, your body map and what comes next.",
    items: [
      {
        title: "One message for today",
        body: "Plan home starts with one line about today: run, gym or rest. It also says when your legs are not fully recovered.",
      },
      {
        title: "The muscle map is on Plan home",
        body: "The muscle readiness map moved from Lift home to Plan home. It shows which areas need more rest. Tap it for the full map. If you only lift, the map stays on Lift home.",
      },
      {
        title: "Coming up, with warm-ups",
        body: "Plan home shows your next two sessions. Each run shows its warm-up.",
      },
    ],
  },
  {
    version: "2.4.0",
    released: "2026-11-27",
    headline: "A simpler Plan and Run. Run is now in beta.",
    items: [
      {
        title: "You pick your days",
        body: "Your week now asks four things: the days that you lift, your programme (full body, upper and lower, or push, pull, legs), the days that you run, and your long-run day. The app puts the leg days away from your long run. Change your programme at any time in Plan, Your week.",
      },
      {
        title: "Coach by pace",
        body: "Run setup asks: coach me by pace or by feel. With pace, each part of a run has a pace range, on the phone and on the watch. The coach tells you to speed up or slow down when you leave the range.",
      },
      {
        title: "Less on the screen",
        body: "Plan shows today, your week, the common changes and your goal. Run shows today's run, the plan, progress, and the watch and data screen. The goals are 5K, 10K, half marathon, marathon, run/walk to 5K and keep fit.",
      },
      {
        title: "Run is in beta",
        body: "Run needs more real use. Tell us what does not work on GitHub. Lift has not changed.",
      },
    ],
  },
  {
    version: "2.3.0",
    released: "2026-11-27",
    headline: "A better week for people who run and lift.",
    items: [
      {
        title: "Runs spread over the week",
        body: "The week planner no longer puts all your runs next to the long run. New runners run on alternate days and do not run the day after the long run. To see the new week, open Settings and choose your use again, or change a day in Your week.",
      },
      {
        title: "What matters most now counts",
        body: "With running as your priority, a leg day can be light so that a hard run fits. With lifting as your priority, or both the same, the leg days stay heavy and the runs stay easy. Each choice shows its reason.",
      },
      {
        title: "No means no",
        body: "If you do not want to train twice on one day, the planner never puts two sessions on one day. If your sessions do not fit, it removes one from the side that matters less and tells you.",
      },
      {
        title: "New to lifting",
        body: "If you are new to lifting but you already run, you keep 1 rest day a week. Your lift sessions start light. After 6 to 8 weeks, you can change a session to heavy.",
      },
    ],
  },
  {
    version: "2.2.0",
    released: "2026-11-26",
    headline: "Skid Marks is now also a website. Use it on an iPhone, an Android phone or a computer.",
    items: [
      {
        title: "Web app",
        body: "Open joebrowse.github.io/skidmarks/app/ in a browser. On an iPhone, tap Share, then Add to Home Screen. On Android, tap Install app. The web app has the same features, with some limits.",
      },
      {
        title: "Honest limits",
        body: "In a browser, GPS and voice cues stop when the screen locks. Reminders and the watch link need the Android app. Settings > Web version shows all the limits.",
      },
      {
        title: "Source code link",
        body: "Settings has a link to the source code on GitHub. Skid Marks is free and open source (GPL-3.0).",
      },
    ],
  },
  {
    version: "2.1.1",
    released: "2026-11-26",
    headline: "The app opens faster.",
    items: [
      {
        title: "No opening animation",
        body: "The opening animation is removed. The app opens directly.",
      },
      {
        title: "No quote on Lift home",
        body: "The daily quote is removed from Lift home. The screen shows your training first.",
      },
    ],
  },
  {
    version: "2.1.0",
    released: "2026-11-26",
    headline: "Choose running, lifting or both. The app plans one week for you.",
    items: [
      {
        title: "Running, lifting or both",
        body: "A new first screen asks what you use the app for: running, lifting or both. You can change this later in Settings. A short tour then shows each part.",
      },
      {
        title: "Your week",
        body: "Tell the app which days you can train, how many runs and lift sessions you want, and what matters most. The app proposes a week and gives a reason for each choice. Heavy leg days stay away from hard runs and the long run. You can change any day.",
      },
      {
        title: "A setup on each page",
        body: "Run and Lift each have their own setup. Lift asks your level. Then enter your current plan, or let the app make one for you.",
      },
      {
        title: "Unplanned sessions change the plan",
        body: "Log a run or a lift session on a day with no plan for it, and the week adjusts. For example, an unplanned leg day makes the next hard run easy. You see each change and its reason, and you can undo it.",
      },
      {
        title: "I feel really tired",
        body: "A new button makes today easier. Illness, injury, readiness and tiredness now also change your gym days.",
      },
      {
        title: "Strava file import removed",
        body: "The import of Strava export files is removed. You can still import GPX, TCX and FIT files from your watch.",
      },
    ],
  },
  {
    version: "2.0.0",
    released: "2026-11-25",
    headline: "Skid Marks: a free running coach and gym tracker in one app.",
    items: [
      {
        title: "A new name",
        body: "The app has a new name: Skid Marks. The gym tracker is now called Lift. All your workouts, programmes and settings are still here. Your old backups still restore.",
      },
      {
        title: "All features are free",
        body: "There is no trial, no subscription and no paywall. All features are free for all users. There are no ads and no account. The app sells no data. Skid Marks is open source under the GPL-3.0 licence.",
      },
      {
        title: "Plan, Run and Lift",
        body: "The app now has three modes. A switch at the top of each home screen shows Plan, Run and Lift. Tap a mode to open it. You can also tap the name at the top. Plan shows your week of runs and gym days. Run is the running coach. Lift is the gym tracker. Plan and Run are new. They get more features in the next versions.",
      },
      {
        title: "One training load for all modes",
        body: "Runs, gym sessions and other sports now share one training load. The load of a session is its effort multiplied by its minutes. A new Form gauge shows fitness, fatigue and form. It replaces the old load scale on the home screen. It is information only. It cannot predict injury. The streak now counts weeks, not days. A rest day does not break it.",
      },
      {
        title: "Runner presets",
        body: "Three new programmes are available. Runner strength, 1 day, is one full-body session for runners. Runner strength, 2 days, has a legs and core day and an upper day. Beginner machines has five machine moves at 2 sets of 10 reps, with hints to start light.",
      },
      {
        title: "More sports and back-dated logs",
        body: "Cardio and Activity now has Football and Team Sport. They count as leg work on the readiness map, as a run does. Each log form now has a date field, so you can log a past day.",
      },
      {
        title: "A shorter start",
        body: "The opening animation plays on the first start only. You can turn it on for each start in Settings. In Simple Mode, the first tour has four cards. The full tour is in Settings.",
      },
    ],
  },
];

export function releaseNotesFor(version) {
  return RELEASE_NOTES.find((r) => r.version === version) || null;
}

/* Releases carry an ISO date so they can be sorted and formatted rather than
   read as prose. Written out longhand because "21/09/2026" and "09/21/2026"
   are the same eleven characters and mean different days. */
export const RELEASE_MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

export function formatReleaseDate(iso, short) {
  const parts = String(iso || "").split("-");
  if (parts.length !== 3) return iso || "";
  const [y, m, d] = parts.map(Number);
  const month = RELEASE_MONTHS[m - 1];
  if (!month) return iso;
  return `${d} ${short ? month.slice(0, 3) : month} ${y}`;
}
