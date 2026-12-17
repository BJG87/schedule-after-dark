# Chrome Web Store Publishing Guide — Schedule After Dark

This document contains all pre-publish audit findings, packaging instructions, and copy-paste-ready metadata for publishing **Schedule After Dark** on the Chrome Web Store Developer Dashboard.

---

## 1. Pre-Publish Blockers Found in the Codebase

Address these items before building and uploading your submission ZIP to avoid automatic or manual Chrome Web Store review rejections:

### Blocker 1 — Unused Permissions in `src/manifest.json`
- **Current state:** `src/manifest.json` (line 6) declares:
  ```json
  "permissions": ["activeTab", "scripting", "storage"]
  ```
- **Audit finding:** Across all source files in `src/` (`background.js`, `content.js`, `popup.js`, `schedule.js`), the extension only calls `chrome.storage.sync` and `chrome.runtime.onInstalled`. Content scripts (`schedule.js`, `content.js`, `content.css`) are injected statically via `"content_scripts"` for `https://mail.google.com/*`. Neither `activeTab` nor `chrome.scripting` is used anywhere.
- **Required fix:** Remove `"activeTab"` and `"scripting"` before submission so `src/manifest.json` only requests what it actually uses:
  ```json
  "permissions": ["storage"]
  ```
  Requesting unused permissions violates Chrome Web Store's **Minimum Permission** policy and is one of the most common reasons for review rejection.

### Blocker 2 — Missing 128×128 Icon & Top-Level `"icons"` Manifest Field
- **Current state:**
  - `src/images/icon.png` is currently `16×16` px.
  - `src/manifest.json` omits the top-level `"icons"` object and only sets `"action": { "default_icon": "images/icon.png" }`.
- **Required fix:**
  1. Create a crisp `128×128` PNG store/extension icon (recommendation: `96×96` px centered artwork with `16` px transparent padding on each side; PNG format) along with toolbar/management sizes (e.g., `16×16`, `32×32`, `48×48`, `128×128`).
  2. Add the top-level `"icons"` field to `src/manifest.json`, for example:
     ```json
     "icons": {
       "16": "images/icon-16.png",
       "32": "images/icon-32.png",
       "48": "images/icon-48.png",
       "128": "images/icon-128.png"
     }
     ```
  3. **Test suite pitfall to note:** `tests/content.test.js` (line 734) asserts:
     ```js
     assert.ok(fs.existsSync(path.join(SRC_DIR, manifest.action.default_icon)));
     ```
     That test expects `manifest.action.default_icon` to remain a string path unless you update `tests/content.test.js` at the same time when converting `default_icon` to an icon-size map.

### Blocker 3 — Required Store Listing Screenshots
- **Current state:** No store listing screenshots exist in the repository.
- **Required fix:** Capture at least **1** screenshot (Google recommends **4–5**). Requirements:
  - Dimensions: **`1280×800`** or **`640×400`** px
  - Format: **JPEG** or **24-bit PNG (no alpha channel)**

### Blocker 4 — Clean Upload ZIP (Only `src/` Contents at ZIP Root)
- **Current state:** No build or packaging script exists in `package.json`.
- **Required fix:** Package only the contents of `src/` so `manifest.json` sits directly at the root of the `.zip` archive. **Do not** zip the repository root or include `legacy/`, `tests/`, `docs/`, `README.md`, `PRIVACY.md`, `package.json`, or `.git/`.

### Optional Pre-Launch Polish
- **Version number (`0.1.0` vs `1.0.0`):** Both `src/manifest.json` and `package.json` currently use `"0.1.0"`, which is valid for the Chrome Web Store (1–4 dot-separated integers). If you prefer launching as `1.0.0`, update `src/manifest.json`, `package.json`, and `tests/content.test.js` (line 731 asserts `manifest.version === "0.1.0"`).
- **Console logging (`src/background.js:24`):** `console.log("Initialized default Schedule After Dark settings.", updates);` logs once on install. Removing or keeping it is optional, though keeping production logs minimal is good hygiene.
- **Repository `LICENSE` file:** `package.json` declares `"license": "MIT"` and `README.md` references the MIT License, but no `LICENSE` file is currently in the repository root. Adding a standard `LICENSE` file is optional but good practice for public GitHub links on the store listing.

---

## 2. Package / Manifest Metadata

These fields are read directly from `src/manifest.json` upon ZIP upload:

| Manifest Field | Current Value | Chrome Web Store Limit / Rule |
| --- | --- | --- |
| `manifest_version` | `3` | Manifest V3 required |
| `name` | `Schedule After Dark` | 19 / 75 characters max |
| `version` | `0.1.0` | 1–4 dot-separated integers (`0`–`65535`) |
| `description` (Store Summary) | `Automatically replaces Gmail's Send button with Schedule send between configured on and off times.` | 98 / 132 characters max |

### Packaging Commands

Because `zip` CLI may not be installed in minimal Linux environments, use either the Python 3 one-liner below or standard `zip`:

#### Option A — Python 3 (`zipfile`, verified available)
Run from the repository root (`/home/brett/Dev/schedule-after-dark`):

```bash
mkdir -p dist && python3 -c '
import os, zipfile
src = "src"
out = "dist/schedule-after-dark-0.1.0.zip"
with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as zf:
    for root, _, files in os.walk(src):
        for f in sorted(files):
            full = os.path.join(root, f)
            zf.write(full, os.path.relpath(full, src))
print("Created", out)
'
```

#### Option B — Standard `zip` CLI
```bash
mkdir -p dist && (cd src && zip -r ../dist/schedule-after-dark-0.1.0.zip .)
```

#### Verify Archive Contents
Confirm `manifest.json` is at the archive root and no non-`src` files were included:

```bash
python3 -m zipfile -l dist/schedule-after-dark-0.1.0.zip
```

Expected entries:
- `manifest.json`
- `background.js`
- `content.js`
- `content.css`
- `schedule.js`
- `popup.html`
- `popup.js`
- `popup.css`
- `images/...`

---

## 3. Store Listing Tab (Copy-Paste Ready)

### Title
```text
Schedule After Dark
```

### Summary (132 characters max — pulled from `manifest.json`)
```text
Automatically replaces Gmail's Send button with Schedule send between configured on and off times.
```

### Detailed Description (16,000 characters max)
```text
Avoid sending late-night emails by accident. Schedule After Dark automatically turns Gmail's Send button into a Schedule send button during your configured off-hours.

KEY FEATURES
• Automatic Send Button Replacement
  Between your configured On Time and Off Time, Gmail's native Send button group (and Send & Archive, when visible) is replaced in-place with a Gmail-styled Schedule send button.

• Direct Gmail Schedule Send Integration
  Clicking Schedule send opens Gmail's native Schedule send picker directly—with an automatic fallback through Gmail's "More send options" menu whenever needed.

• Keyboard Shortcut Protection (⌘Enter / Ctrl+Enter)
  Pressing Cmd+Enter (macOS) or Ctrl+Enter (Windows/Linux) inside an active Gmail compose window triggers Schedule send instead of sending your email immediately.

• Safe Fallback on Unsupported Surfaces
  On any Gmail compose surface that does not support Schedule send, the extension safely falls back to disabling Send with strikethrough styling and blocking shortcut sends.

• Adaptive Gmail Styling
  Automatically samples your active Gmail theme's button colors, typography, height, and border radius so the Schedule send button blends cleanly with your inbox layout.

• Simple Popup Controls & Clear Status
  Click the toolbar icon anytime to configure:
  - On Time (default: 17:00 / 5:00 PM)
  - Off Time (default: 09:00 / 9:00 AM)
  - Manual Override toggle to temporarily allow normal sending when urgent
  - Live status indicator: SCHEDULE SEND ACTIVE, NORMAL SEND ACTIVE, or MANUAL OVERRIDE (SEND ALLOWED)

• Synced Preferences, Zero Tracking
  Your schedule settings are saved with Chrome Sync storage (`chrome.storage.sync`) and preserved across extension updates. The extension runs 100% locally in your browser on mail.google.com—no email content is ever read, collected, or transmitted.

HOW TO USE
1. Install Schedule After Dark and open Gmail (https://mail.google.com/).
2. Click the Schedule After Dark icon in Chrome's toolbar to set your On Time and Off Time (supports overnight ranges like 17:00 to 09:00 or same-day ranges).
3. Compose any email during active hours—the Send button becomes Schedule send.
4. Need to send an urgent email immediately? Open the popup and click Manual Override (and click Return to Schedule when done).

Schedule After Dark is an independent extension and is not affiliated with, endorsed by, or sponsored by Google or Gmail.
```

### Category & Language
- **Primary Category:** `Communication` *(recommended — Chrome Web Store's dedicated category for email composition and management extensions)*
- **Alternative Category (if desired):** `Workflow & Planning`
- **Language:** `English (United States)`

### Official URLs
- **Homepage URL:** `https://github.com/BJG87/schedule-after-dark`
- **Support URL:** `https://github.com/BJG87/schedule-after-dark/issues`

### Graphic Assets Requirements

| Asset | Requirement | Dimensions | Format | Notes |
| --- | --- | --- | --- | --- |
| **Store Icon** | **Required** | `128×128` px | PNG or JPEG | Match extension icon; `96×96` px artwork centered with `16` px transparent padding per side; avoid heavy drop shadows |
| **Screenshots** | **Required (1–5)** | `1280×800` or `640×400` px | JPEG or 24-bit PNG (**no alpha**) | Show real Gmail + popup UI clearly; obfuscate any personal email addresses |
| **Small Promo Tile** | Optional (needed for featuring) | `440×280` px | JPEG or 24-bit PNG (**no alpha**) | Clean branding tile without cluttered text |
| **Marquee Promo Tile** | Optional (needed for marquee featuring) | `1400×560` px | JPEG or 24-bit PNG (**no alpha**) | Wide promotional banner |

#### Recommended 4-Screenshot Capture Plan (`1280×800` PNG, no alpha)
1. **Compose Window — Schedule Send Active:** Gmail compose modal during active after-dark hours showing the blue **Schedule send** button replacing **Send**, with a clean sample draft (personal emails blurred/dummy).
2. **Native Schedule Picker Open:** After clicking **Schedule send**, showing Gmail's native Schedule send time-picker dialog open above the compose window.
3. **Popup — Schedule Active & Settings:** Extension popup open over Gmail showing `SCHEDULE SEND ACTIVE`, `On Time` (`17:00`), `Off Time` (`09:00`), and the `Manual Override` button.
4. **Popup — Manual Override / Normal Send:** Extension popup showing `MANUAL OVERRIDE (SEND ALLOWED)` (amber banner) and restored normal **Send** button in Gmail.

---

## 4. Privacy Practices Tab (Copy-Paste Ready)

### Single Purpose Description
```text
Schedule After Dark has a single purpose: automatically replacing Gmail's Send button and send keyboard shortcut with Gmail's native Schedule send action during user-configured hours.
```

### Permission Justifications

> **Important:** Remove `"activeTab"` and `"scripting"` from `src/manifest.json` before submitting so you only need to justify `"storage"` and host access to `https://mail.google.com/*`. Do **not** submit with unused permissions.

#### `storage` Permission Justification
```text
Used exclusively via chrome.storage.sync to store and synchronize the user's three extension preferences across sessions: onTime (default "17:00"), offTime (default "09:00"), and manualOverride (default false). No email content, browsing data, or personal identifiers are stored.
```

#### Host Permission Justification (`https://mail.google.com/*`)
```text
Used solely by statically declared content scripts on https://mail.google.com/* to detect Gmail compose toolbars, swap the Send button for a Schedule send button during configured after-dark hours, trigger Gmail's native Schedule send menu item, and intercept Cmd+Enter / Ctrl+Enter send shortcuts in active compose windows. The extension never reads, stores, or transmits email contents, recipients, subjects, or account information.
```

### Remote Code Declaration
- **Are you using remote code?** Select: **`No, I am not using Remote code`**
- **Verification basis:** `src/` contains zero `fetch()`, `XMLHttpRequest`, `WebSocket`, `sendBeacon`, `eval()`, `new Function()`, or external script tags—all JavaScript (`background.js`, `content.js`, `popup.js`, `schedule.js`) and CSS (`content.css`, `popup.css`) are bundled inside the extension package.

### Data Usage Disclosures
- **User data collected:** Leave **all** data collection checkboxes **unchecked** (the extension only saves the user's `onTime`, `offTime`, and `manualOverride` preferences in `chrome.storage.sync` and transmits nothing to the developer or third parties).
- **Certifications:** Check all three Developer Program Policy / Limited Use certification boxes confirming that you do not sell user data, do not use/transfer data for unrelated purposes, and do not use/transfer data for creditworthiness or lending.

### Privacy Policy URL
First commit and push `PRIVACY.md` to the `main` branch on GitHub, then enter:
```text
https://github.com/BJG87/schedule-after-dark/blob/main/PRIVACY.md
```

---

## 5. Distribution & Account Tabs

### Distribution Tab Settings
- **Visibility:** `Public` *(or choose `Unlisted` first if you want to verify installation from the store link privately before switching to `Public`)*
- **Regions:** `All regions`
- **Pricing:** `Free`
- **Mature content:** `No`

### Developer Account Prerequisites
1. **Chrome Web Store Developer Account:** Sign in at the [Chrome Web Store Developer Dashboard](https://chrome.google.com/webstore/devconsole) and pay the one-time **$5 USD registration fee** (if not already registered).
2. **Google 2-Step Verification:** Must be enabled on the Google account used for the Developer Dashboard.
3. **Contact Email Verification:** In the dashboard **Account** tab, add and verify a developer contact email address before submitting an item.
4. **EU Digital Services Act (DSA) Compliance:** Under **Account** → trader declaration:
   - Select **Non-Trader** if you are publishing as an individual outside of a trade, business, or profession (typical for a free, open-source personal extension).
   - Select **Trader** only if publishing on behalf of a business/commercial entity (requires verifiable business name, address, and phone number displayed publicly on the store listing).

---

## 6. End-to-End Submission Checklist

1. [ ] **Fix manifest permissions:** Remove `"activeTab"` and `"scripting"` from `src/manifest.json` so `"permissions": ["storage"]`.
2. [ ] **Create & declare 128×128 icon:** Add a `128×128` PNG (plus `16`/`32`/`48` sizes) under `src/images/`, declare `"icons"` in `src/manifest.json`, and ensure `tests/content.test.js` passes.
3. [ ] **Decide version & polish:** Keep `0.1.0` or bump to `1.0.0` consistently across `src/manifest.json`, `package.json`, and `tests/content.test.js`; optionally remove `console.log` in `src/background.js:24` and add a root `LICENSE` file.
4. [ ] **Run tests:** Execute `npm test` and confirm all tests pass.
5. [ ] **Smoke-test unpacked in Chrome:** Load `src/` at `chrome://extensions/` and verify in `https://mail.google.com/` that:
   - Popup loads cleanly and updates `On Time`, `Off Time`, and `Manual Override`.
   - Active hours replace **Send** with **Schedule send** and hide **Send & Archive**.
   - Clicking **Schedule send** and pressing `Cmd+Enter` / `Ctrl+Enter` both open Gmail's native Schedule send picker.
   - Turning **Manual Override** on restores the original **Send** button cleanly.
6. [ ] **Capture store assets:** Create `128×128` Store Icon PNG and 1–5 `1280×800` screenshots (24-bit PNG without alpha, or JPEG).
7. [ ] **Publish Privacy Policy:** Commit and push `PRIVACY.md` to `main` and confirm `https://github.com/BJG87/schedule-after-dark/blob/main/PRIVACY.md` loads publicly over HTTPS.
8. [ ] **Build clean ZIP:** Run the packaging command so `manifest.json` is at the root of `dist/schedule-after-dark-<version>.zip` and verify its entries.
9. [ ] **Complete Developer Account setup:** Verify contact email, enable 2-Step Verification, and complete the EU DSA Trader/Non-Trader declaration.
10. [ ] **Upload & fill dashboard tabs:** Upload the ZIP, paste the **Store Listing**, **Privacy Practices**, and **Distribution** values above, upload the Store Icon and screenshots, save draft, and click **Submit for Review**.
