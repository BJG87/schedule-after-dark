const DEFAULT_SETTINGS = {
  onTime: "17:00", // 5:00 PM
  offTime: "09:00", // 9:00 AM
  manualOverride: false,
};

chrome.runtime.onInstalled.addListener(() => {
  chrome.storage.sync.get(
    ["onTime", "offTime", "manualOverride"],
    (existing) => {
      const updates = {};
      if (existing.onTime === undefined) {
        updates.onTime = DEFAULT_SETTINGS.onTime;
      }
      if (existing.offTime === undefined) {
        updates.offTime = DEFAULT_SETTINGS.offTime;
      }
      if (existing.manualOverride === undefined) {
        updates.manualOverride = DEFAULT_SETTINGS.manualOverride;
      }

      if (Object.keys(updates).length > 0) {
        chrome.storage.sync.set(updates, () => {
          console.log("Initialized default Schedule After Dark settings.", updates);
        });
      }
    }
  );
});
