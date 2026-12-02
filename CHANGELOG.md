# Changelog

## 1.1.1 — 2026-12-02

- Fix Windows ZIP path validation so ordinary letters, digits, spaces, and Unicode names are accepted while Windows-invalid characters, ASCII control characters, and reserved device names remain blocked.
- Include the exact unsafe remote path in backup errors and validate Windows path components before downloading them.
- Verify every ZIP backup file name and extracted file size against the downloaded manifest before marking the backup successful.
- Fail closed when the remote target cannot be inspected; inaccessible targets no longer produce empty successful backups.
- Always abort deployment when a requested backup fails, and record target-level backup failure details in history.
- Support safe FTP/FTPS account-root backup, Direct replace, and Diff sync; keep Staging swap disabled at the jailed account root and require backup there.
- Separate Dry Run plan reporting from actual upload status.
- Align Windows CI with the Node.js 22.12 runtime required by current Electron packaging dependencies.

## 1.1.0

- Add an explicit jailed-FTP-account-root option for hosting accounts where FTP `/` maps to the website document root.
- Guard account-root deployments against staging swaps and any operation on the root itself.
- Replace the Projects prompt-based overflow action with an accessible action menu and explicit delete confirmation.
- Refresh navigation, action, and status iconography with consistent inline SVG artwork and improve layout states.
- Add regression coverage for FTP account-root path validation and deployment strategy restrictions.

## 1.0.0

- Initial Windows deployment manager for FTP, FTPS, and SFTP.
