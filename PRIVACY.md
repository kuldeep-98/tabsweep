# Privacy Policy for TabSweep

**Last Updated: April 17, 2026**

TabSweep is committed to your privacy. This policy explains how we handle your data within the TabSweep Chrome extension.

## 1. Summary: Privacy by Design
TabSweep was built on the principle of **Local-Only Storage**. No personal data, browsing history, or settings are ever transmitted to our servers or any third parties.

## 2. Data We Process (locally only)
To provide its core tab management features, the extension processes the following information:
*   **Tab Metadata**: Titles and URLs of your open tabs (used for grouping and staleness detection).
*   **Browsing Activity**: Timestamps of when you last visited a tab (used to determine if a tab is "stale").
*   **User Preferences**: Custom workspace names, settings, and auto-close rules.
*   **Tab Archive**: Metadata of recently closed tabs so you can restore them easily.

**All of this data is stored strictly in your browser's local storage (`chrome.storage.local`) on your own device.**

## 3. Third-Party Access
*   **No Analytics**: We do not use Google Analytics or any other tracking scripts.
*   **No External Servers**: There is no backend server for this extension.
*   **No Data Selling**: We do not, and cannot, sell your data because we never see it.

## 4. Permissions Justification
*   `tabs`: To list, group, and close tabs as per your instructions.
*   `storage`: To save your settings and tab activity on your device.
*   `alarms`: To handle the "Snooze" and "Auto-close" timing logic.
*   `sidePanel`: To display the extension interface.

## 5. Your Choices
You have full control over your data. You can wipe all data stored by TabSweep by:
*   Clearing your extension storage in Chrome.
*   Uninstalling the extension.

## 6. Changes to This Policy
If we ever change how this extension handles data (for example, adding cloud sync), this policy will be updated, and users will be notified via the extension's "What's New" or settings panel.

## 7. Contact
If you have questions about this policy, please open an issue on the GitHub repository.
