import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import test from "node:test";
import { formatScreeningTimestamp } from "../app/lib/screening.ts";

test("saved screening dates stay readable when old metadata is missing or invalid", () => {
  assert.equal(formatScreeningTimestamp(null), "Not recorded");
  assert.equal(formatScreeningTimestamp(""), "Not recorded");
  assert.equal(formatScreeningTimestamp("unavailable"), "Not recorded");
  assert.doesNotMatch(formatScreeningTimestamp("2026-11-18T10:30:00Z"), /Invalid|Not recorded/);
});

test("review queues use the local calendar day across midnight", () => {
  const moduleUrl = new URL("../app/lib/calendar-date.ts", import.meta.url).href;
  for (const [timezone, timestamp, expected] of [
    ["Europe/Malta", "2026-11-17T23:30:00Z", "2026-11-18"],
    ["America/New_York", "2026-11-18T01:30:00Z", "2026-11-17"],
  ]) {
    const result = spawnSync(process.execPath, [
      "--experimental-strip-types", "--input-type=module", "-e",
      `import { localCalendarDate } from ${JSON.stringify(moduleUrl)}; console.log(localCalendarDate(new Date(${JSON.stringify(timestamp)})));`,
    ], { env: { ...process.env, TZ: timezone }, encoding: "utf8" });
    assert.equal(result.status, 0, result.stderr);
    assert.equal(result.stdout.trim(), expected);
  }
});
