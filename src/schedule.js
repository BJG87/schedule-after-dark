(function (root) {
  "use strict";

  const DEFAULT_ON_TIME = "17:00";
  const DEFAULT_OFF_TIME = "09:00";
  const TIME_PATTERN = /^([01]?\d|2[0-3]):([0-5]\d)$/;

  /**
   * Parse an HH:MM string into minutes since midnight, or null if invalid.
   * @param {unknown} timeValue
   * @returns {number | null}
   */
  function parseTimeToMinutes(timeValue) {
    if (typeof timeValue !== "string") {
      return null;
    }
    const trimmed = timeValue.trim();
    const match = TIME_PATTERN.exec(trimmed);
    if (!match) {
      return null;
    }
    const hours = Number(match[1]);
    const minutes = Number(match[2]);
    return hours * 60 + minutes;
  }

  /**
   * Determine whether after-dark scheduling mode is currently active.
   * @param {string | undefined | null} onTimeValue
   * @param {string | undefined | null} offTimeValue
   * @param {boolean | undefined | null} manualOverride
   * @param {Date} [now]
   * @returns {boolean}
   */
  function isAfterDarkActive(
    onTimeValue,
    offTimeValue,
    manualOverride,
    now = new Date()
  ) {
    if (Boolean(manualOverride)) {
      return false;
    }

    const onMinutes =
      parseTimeToMinutes(onTimeValue) ?? parseTimeToMinutes(DEFAULT_ON_TIME);
    const offMinutes =
      parseTimeToMinutes(offTimeValue) ?? parseTimeToMinutes(DEFAULT_OFF_TIME);

    if (onMinutes === offMinutes) {
      return false;
    }

    const referenceDate = now instanceof Date ? now : new Date(now);
    const currentMinutes =
      referenceDate.getHours() * 60 + referenceDate.getMinutes();

    if (onMinutes < offMinutes) {
      // On time and off time are on the same day
      return currentMinutes >= onMinutes && currentMinutes < offMinutes;
    }

    // On time is after off time, spanning midnight
    return currentMinutes >= onMinutes || currentMinutes < offMinutes;
  }

  /**
   * Return the current extension status key: "override", "active", or "inactive".
   * @param {string | undefined | null} onTimeValue
   * @param {string | undefined | null} offTimeValue
   * @param {boolean | undefined | null} manualOverride
   * @param {Date} [now]
   * @returns {"override" | "active" | "inactive"}
   */
  function getScheduleStatus(
    onTimeValue,
    offTimeValue,
    manualOverride,
    now = new Date()
  ) {
    if (Boolean(manualOverride)) {
      return "override";
    }
    return isAfterDarkActive(onTimeValue, offTimeValue, manualOverride, now)
      ? "active"
      : "inactive";
  }

  const api = {
    DEFAULT_ON_TIME,
    DEFAULT_OFF_TIME,
    parseTimeToMinutes,
    isAfterDarkActive,
    getScheduleStatus,
  };

  if (root && typeof root === "object") {
    root.ScheduleAfterDark = api;
  }

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : this);
