const test = require("node:test");
const assert = require("node:assert/strict");

const {
  DEFAULT_ON_TIME,
  DEFAULT_OFF_TIME,
  parseTimeToMinutes,
  isAfterDarkActive,
  getScheduleStatus,
} = require("../src/schedule.js");

function makeLocalTime(hours, minutes) {
  const d = new Date(2026, 0, 15, hours, minutes, 0, 0);
  return d;
}

test("exports expected default times", () => {
  assert.equal(DEFAULT_ON_TIME, "17:00");
  assert.equal(DEFAULT_OFF_TIME, "09:00");
});

test("parseTimeToMinutes parses valid HH:MM strings and rejects invalid values", () => {
  assert.equal(parseTimeToMinutes("00:00"), 0);
  assert.equal(parseTimeToMinutes("09:05"), 545);
  assert.equal(parseTimeToMinutes("9:05"), 545);
  assert.equal(parseTimeToMinutes("17:00"), 1020);
  assert.equal(parseTimeToMinutes("23:59"), 1439);
  assert.equal(parseTimeToMinutes(" 18:30 "), 1110);

  assert.equal(parseTimeToMinutes(""), null);
  assert.equal(parseTimeToMinutes(null), null);
  assert.equal(parseTimeToMinutes(undefined), null);
  assert.equal(parseTimeToMinutes("24:00"), null);
  assert.equal(parseTimeToMinutes("12:60"), null);
  assert.equal(parseTimeToMinutes("not-a-time"), null);
});

test("midnight-spanning window (17:00 -> 09:00) boundaries", () => {
  assert.equal(isAfterDarkActive("17:00", "09:00", false, makeLocalTime(16, 59)), false);
  assert.equal(isAfterDarkActive("17:00", "09:00", false, makeLocalTime(17, 0)), true);
  assert.equal(isAfterDarkActive("17:00", "09:00", false, makeLocalTime(23, 59)), true);
  assert.equal(isAfterDarkActive("17:00", "09:00", false, makeLocalTime(0, 0)), true);
  assert.equal(isAfterDarkActive("17:00", "09:00", false, makeLocalTime(8, 59)), true);
  assert.equal(isAfterDarkActive("17:00", "09:00", false, makeLocalTime(9, 0)), false);
  assert.equal(isAfterDarkActive("17:00", "09:00", false, makeLocalTime(12, 0)), false);
});

test("same-day window (09:00 -> 17:00) boundaries", () => {
  assert.equal(isAfterDarkActive("09:00", "17:00", false, makeLocalTime(8, 59)), false);
  assert.equal(isAfterDarkActive("09:00", "17:00", false, makeLocalTime(9, 0)), true);
  assert.equal(isAfterDarkActive("09:00", "17:00", false, makeLocalTime(13, 0)), true);
  assert.equal(isAfterDarkActive("09:00", "17:00", false, makeLocalTime(16, 59)), true);
  assert.equal(isAfterDarkActive("09:00", "17:00", false, makeLocalTime(17, 0)), false);
});

test("equal onTime and offTime (17:00 -> 17:00) is always inactive", () => {
  assert.equal(isAfterDarkActive("17:00", "17:00", false, makeLocalTime(17, 0)), false);
  assert.equal(isAfterDarkActive("17:00", "17:00", false, makeLocalTime(3, 0)), false);
  assert.equal(isAfterDarkActive("17:00", "17:00", false, makeLocalTime(12, 0)), false);
});

test("manualOverride always disables after-dark mode and returns override status", () => {
  assert.equal(isAfterDarkActive("17:00", "09:00", true, makeLocalTime(22, 0)), false);
  assert.equal(isAfterDarkActive("09:00", "17:00", true, makeLocalTime(12, 0)), false);
  assert.equal(getScheduleStatus("17:00", "09:00", true, makeLocalTime(22, 0)), "override");
  assert.equal(getScheduleStatus("17:00", "09:00", false, makeLocalTime(22, 0)), "active");
  assert.equal(getScheduleStatus("17:00", "09:00", false, makeLocalTime(12, 0)), "inactive");
});

test("invalid or undefined inputs fall back to defaults without throwing", () => {
  assert.equal(isAfterDarkActive(undefined, undefined, false, makeLocalTime(20, 0)), true);
  assert.equal(isAfterDarkActive("", "bad", false, makeLocalTime(12, 0)), false);
  assert.equal(getScheduleStatus(null, null, undefined, makeLocalTime(20, 0)), "active");
});
