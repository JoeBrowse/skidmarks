// Adds the Android permissions that Skid Marks needs to the generated
// Android project. The CI workflow runs this after `npx cap add android`.
//
// - Location: GPS run recording (asked for only when a run starts).
// - Notifications: the optional night-before reminder (Android 13+).
// - Health Connect (version 2.10): read exercise sessions, distance and
//   heart rate, only after the user allows it in the Data screen. The
//   plugin (capacitor-health) also declares other read permissions; the
//   "remove" lines take them out, so that Health Connect asks only for
//   what Skid Marks reads. The rationale activity shows why the app asks.
import { readFileSync, writeFileSync } from "node:fs";

const path = "android/app/src/main/AndroidManifest.xml";
let xml = readFileSync(path, "utf8");

const HC_READ = ["READ_EXERCISE", "READ_DISTANCE", "READ_HEART_RATE"];
const HC_NOT_USED = [
  "READ_STEPS",
  "READ_ACTIVE_CALORIES_BURNED",
  "READ_TOTAL_CALORIES_BURNED",
  "READ_FLOORS_CLIMBED",
  "READ_EXERCISE_ROUTE",
  "READ_WEIGHT",
  "READ_HEIGHT",
  "READ_BODY_FAT",
  "READ_LEAN_BODY_MASS",
  "READ_NUTRITION",
];

const lines = [
  '<uses-permission android:name="android.permission.ACCESS_COARSE_LOCATION" />',
  '<uses-permission android:name="android.permission.ACCESS_FINE_LOCATION" />',
  '<uses-permission android:name="android.permission.POST_NOTIFICATIONS" />',
  '<uses-feature android:name="android.hardware.location.gps" android:required="false" />',
  ...HC_READ.map((p) => `<uses-permission android:name="android.permission.health.${p}" />`),
  ...HC_NOT_USED.map((p) => `<uses-permission android:name="android.permission.health.${p}" tools:node="remove" />`),
  '<queries><package android:name="com.google.android.apps.healthdata" /></queries>',
];

const missing = lines.filter((l) => !xml.includes(l.split('"')[1]));
if (missing.length) {
  xml = xml.replace("</manifest>", "    " + missing.join("\n    ") + "\n</manifest>");
}

// The "remove" lines need the tools namespace.
if (!xml.includes("xmlns:tools=")) {
  xml = xml.replace("<manifest ", '<manifest xmlns:tools="http://schemas.android.com/tools" ');
}

const RATIONALE = "com.fit_up.health.capacitor.PermissionsRationaleActivity";
let activities = 0;
if (!xml.includes(RATIONALE)) {
  const block = `
        <activity android:name="${RATIONALE}" android:exported="true">
            <intent-filter>
                <action android:name="androidx.health.ACTION_SHOW_PERMISSIONS_RATIONALE" />
            </intent-filter>
        </activity>
        <activity-alias
            android:name="ViewPermissionUsageActivity"
            android:exported="true"
            android:targetActivity="${RATIONALE}"
            android:permission="android.permission.START_VIEW_PERMISSION_USAGE">
            <intent-filter>
                <action android:name="android.intent.action.VIEW_PERMISSION_USAGE" />
                <category android:name="android.intent.category.HEALTH_PERMISSIONS" />
            </intent-filter>
        </activity-alias>
`;
  xml = xml.replace("</application>", block + "    </application>");
  activities = 2;
}

writeFileSync(path, xml);

// The rationale activity opens the privacy policy. It reads the URL from
// the string resource "privacy_policy_url".
const stringsPath = "android/app/src/main/res/values/strings.xml";
let strings = readFileSync(stringsPath, "utf8");
if (!strings.includes('name="privacy_policy_url"')) {
  strings = strings.replace("</resources>", '    <string name="privacy_policy_url">https://joebrowse.github.io/skidmarks/privacy.html</string>\n</resources>');
  writeFileSync(stringsPath, strings);
}

// The Health Connect client library needs Android 8.0 (API 26) or later.
const varsPath = "android/variables.gradle";
let vars = readFileSync(varsPath, "utf8");
const MIN_SDK = 26;
vars = vars.replace(/minSdkVersion\s*=\s*(\d+)/, (m, n) => (Number(n) < MIN_SDK ? `minSdkVersion = ${MIN_SDK}` : m));
writeFileSync(varsPath, vars);

console.log(`Android permissions: ${missing.length} added, ${activities} Health Connect activities added.`);
