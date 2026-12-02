# Changelog

## 1.1.0

- Add an explicit jailed-FTP-account-root option for hosting accounts where FTP `/` maps to the website document root.
- Guard account-root deployments against staging swaps and any operation on the root itself.
- Replace the Projects prompt-based overflow action with an accessible action menu and explicit delete confirmation.
- Refresh navigation, action, and status iconography with consistent inline SVG artwork and improve layout states.
- Add regression coverage for FTP account-root path validation and deployment strategy restrictions.

## 1.0.0

- Initial Windows deployment manager for FTP, FTPS, and SFTP.
