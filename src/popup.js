document.addEventListener("DOMContentLoaded", function () {
  const { DEFAULT_ON_TIME, DEFAULT_OFF_TIME, getScheduleStatus } =
    window.ScheduleAfterDark;

  const manualOverrideButton = document.getElementById("manual-override");
  const onTimeInput = document.getElementById("on-time");
  const offTimeInput = document.getElementById("off-time");
  const statusIndicator = document.getElementById("status-indicator");

  let manualOverride = false;
  onTimeInput.value = DEFAULT_ON_TIME;
  offTimeInput.value = DEFAULT_OFF_TIME;

  const STATUS_MAP = {
    active: {
      text: "SCHEDULE SEND ACTIVE",
      className: "status-schedule-active",
    },
    inactive: {
      text: "NORMAL SEND ACTIVE",
      className: "status-normal-active",
    },
    override: {
      text: "MANUAL OVERRIDE (SEND ALLOWED)",
      className: "status-override-active",
    },
  };

  function updateStatusIndicator() {
    const status = getScheduleStatus(
      onTimeInput.value,
      offTimeInput.value,
      manualOverride
    );
    const config = STATUS_MAP[status] || STATUS_MAP.inactive;
    statusIndicator.textContent = config.text;
    statusIndicator.className = config.className;
  }

  function updateButton() {
    manualOverrideButton.textContent = manualOverride
      ? "Return to Schedule"
      : "Manual Override";
  }

  chrome.storage.sync.get(
    ["onTime", "offTime", "manualOverride"],
    function (data) {
      onTimeInput.value = data.onTime || DEFAULT_ON_TIME;
      offTimeInput.value = data.offTime || DEFAULT_OFF_TIME;
      manualOverride = Boolean(data.manualOverride);
      updateStatusIndicator();
      updateButton();
    }
  );

  manualOverrideButton.addEventListener("click", function () {
    manualOverride = !manualOverride;
    chrome.storage.sync.set({ manualOverride: manualOverride });
    updateStatusIndicator();
    updateButton();
  });

  onTimeInput.addEventListener("change", function () {
    const value = onTimeInput.value || DEFAULT_ON_TIME;
    onTimeInput.value = value;
    chrome.storage.sync.set({ onTime: value });
    updateStatusIndicator();
  });

  offTimeInput.addEventListener("change", function () {
    const value = offTimeInput.value || DEFAULT_OFF_TIME;
    offTimeInput.value = value;
    chrome.storage.sync.set({ offTime: value });
    updateStatusIndicator();
  });

  updateStatusIndicator();
  updateButton();
  setInterval(updateStatusIndicator, 15000);
});
