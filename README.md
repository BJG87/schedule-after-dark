# Schedule After Dark

Schedule After Dark is a Chrome extension that automatically replaces Gmail's **Send** button with a **Schedule send** button between configured on and off times.

## Features

- Replaces Gmail's native **Send** button group in-place with a Gmail-styled **Schedule send** button during configured after-dark hours.
- Opens Gmail's native Schedule send picker directly (with automatic fallback via the "More send options" dropdown if needed).
- Intercepts `Cmd+Enter` (macOS) and `Ctrl+Enter` (Windows/Linux) inside active compose windows so keyboard shortcuts also trigger **Schedule send** instead of sending immediately.
- Falls back to disabling Send with strikethrough styling on any compose surface that lacks Gmail's Schedule send control.
- Popup controls for configuring **On Time**, **Off Time**, and **Manual Override**, displaying three clear states:
  - `SCHEDULE SEND ACTIVE`
  - `NORMAL SEND ACTIVE`
  - `MANUAL OVERRIDE (SEND ALLOWED)`
- Stores settings in `chrome.storage.sync` with defaults of `17:00` (5:00 PM) to `09:00` (9:00 AM) without overwriting existing user settings on extension updates.

## Installation

### Using Git

1. Clone the repository:

   ```bash
   git clone <repository-url>
   ```

2. Navigate to the project directory:

   ```bash
   cd schedule-after-dark
   ```

### Loading the Extension in Chrome

1. Open Chrome and go to `chrome://extensions/`.
2. Enable **Developer mode** in the top right corner.
3. Click **Load unpacked** and select `schedule-after-dark/src`.

## Usage

Open Gmail (`https://mail.google.com/`) and click the extension icon in the toolbar to set your **On Time** and **Off Time**. During active hours (when Manual Override is off), the **Send** button in Gmail compose windows switches to **Schedule send**. Click **Manual Override** in the popup whenever you want to temporarily restore normal sending.

## Preserved Legacy Version (v0.0.2)

The original v0.0.2 version (which crossed out and disabled the Gmail Send button instead of replacing it with Schedule send) is preserved untouched in three places:

- On disk in `legacy/v0.0.2/` (you can load `schedule-after-dark/legacy/v0.0.2` unpacked in Chrome at any time)
- Git branch: `legacy-disable-send`
- Git tag: `v0.0.2-legacy-disable-send`

## Testing

Run the automated test suite with Node.js:

```bash
npm test
```

## License

This project is licensed under the MIT License.
