# Privacy Policy for Schedule After Dark

**Effective Date / Last Updated:** December 17, 2026  
**Developer:** Brett Grear

## Overview

**Schedule After Dark** is a Chrome extension that automatically replaces Gmail's **Send** button with **Schedule send** during your configured hours. The extension operates entirely locally in your browser on `https://mail.google.com/*` and does not collect, transmit, or sell your personal data.

## Data Stored

Schedule After Dark stores only the following three user-configured preference values using Chrome's `chrome.storage.sync` API:

| Key | Type | Default | Purpose |
| --- | --- | --- | --- |
| `onTime` | String (`HH:MM`) | `"17:00"` | Time of day when Schedule send mode turns on |
| `offTime` | String (`HH:MM`) | `"09:00"` | Time of day when Schedule send mode turns off |
| `manualOverride` | Boolean | `false` | Temporarily allows normal sending when enabled |

These settings remain inside Chrome's extension storage on your device (and sync across your signed-in Chrome browsers only if you have Chrome Sync enabled in your browser settings). The developer never receives or has access to these settings.

## Data Not Collected

Schedule After Dark does **not** read, collect, store, or transmit:

- Email contents, drafts, subjects, recipients, or attachments
- Your Gmail account name, email address, or contacts
- Browsing history or activity outside `https://mail.google.com/*`
- Keystrokes (other than locally intercepting `Cmd+Enter` on macOS or `Ctrl+Enter` on Windows/Linux inside active Gmail compose windows to trigger Schedule send instead of immediate sending)
- Analytics, usage telemetry, crash reports, IP addresses, or cookies

## Permissions and Site Access

- **`storage`**: Used solely to save and retrieve your `onTime`, `offTime`, and `manualOverride` preferences across browser sessions and synced Chrome profiles.
- **Host access (`https://mail.google.com/*`)**: Used solely by the extension's local content script to detect Gmail compose toolbars, display the **Schedule send** button during configured hours, and trigger Gmail's native Schedule send flow.

## Third-Party Sharing and Sale of Data

Schedule After Dark makes **zero** external network requests, loads **zero** remote scripts or third-party SDKs, and does **not** sell, rent, or transfer any user data to third parties, advertisers, or data brokers.

## Managing or Deleting Your Data

You can change your `On Time`, `Off Time`, or `Manual Override` settings at any time from the extension popup. To permanently delete all stored preferences, uninstall the extension from Chrome (`chrome://extensions/`) or clear the extension's storage in your browser settings.

## Changes to This Policy

If the extension's data practices ever change, this Privacy Policy will be updated in the project repository and reflected in the updated Effective Date above.

## Contact

For questions, bug reports, or privacy inquiries, please open an issue on GitHub:  
<https://github.com/BJG87/schedule-after-dark/issues>

<!-- [Optional: add publisher support email, e.g., support@example.com] -->
