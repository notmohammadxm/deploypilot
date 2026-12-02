# Changelog

## 1.1.1 — 2026-12-02

- Fix Windows ZIP filename validation, including correct handling of ordinary letters, digits, and Windows-reserved device names.
- Report unsafe ZIP entry names and verify the extracted backup file list and sizes against the download manifest.
- Fail closed when the remote backup target cannot be inspected; inaccessible targets can no longer produce an apparently valid empty backup.
- Always stop deployment when an enabled pre-deploy backup fails.
- Support jailed FTP/FTPS account-root targets for Direct replace and Diff sync; reject Staging swap and require backups for account-root deployments.
- Improve failure history and distinguish Dry Run planning from actual upload activity.
- Support rollback to FTP account-root targets using non-destructive Direct replace.

## 1.0.0 — 2026-11-23

- Initial DeployPilot Windows desktop release.
- FTP, explicit FTPS, implicit FTPS, and SFTP connection profiles.
- Encrypted local credential storage through Electron safeStorage.
- Multi-target deployment with staging swap, direct replace, and diff sync.
- Remote ZIP backups, backup verification, retention, and rollback with safety backup.
- Independent upload-exclude, backup-exclude, whitelist, and server-protect rules.
- Deployment history, logs, diagnostics, hooks, remote browser, and Windows notifications.
