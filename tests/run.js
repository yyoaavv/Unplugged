/* Runs the tests once per time zone, so daylight saving edge cases get covered. */
"use strict";
const { spawnSync } = require("node:child_process");
const path = require("node:path");
const zones = ["Asia/Jerusalem", "America/New_York", "Pacific/Auckland", "UTC"];
let failed = false;
for (const tz of zones) {
  console.log("\n=== Time zone: " + tz + " ===");
  const r = spawnSync(
    process.execPath,
    [
      "--test",
      path.join(__dirname, "core.test.js"),
      path.join(__dirname, "i18n.test.js"),
      path.join(__dirname, "structure.test.js")
    ],
    { stdio: "inherit", env: Object.assign({}, process.env, { TZ: tz }) }
  );
  if (r.status !== 0) failed = true;
}
process.exit(failed ? 1 : 0);
