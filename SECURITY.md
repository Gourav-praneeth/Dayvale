# Security and privacy

Report suspected data exposure privately to the repository owner through a restricted channel. Use private vulnerability reporting if available. Include the affected commit, a synthetic reproduction, expected access and observed impact. Keep personal data, tokens, real URLs with credentials and backups out of public issues.

- Local mode has no account lock. Use trusted profiles. JSON backups and calendar exports are plaintext. Store them outside the checkout. Git and AI exclusion patterns are advisory and cannot protect files already tracked or copied elsewhere.
- Never expose database credentials, S3 secrets, bearer tokens or drafts in browser configuration, CI logs, traces or screenshots. Only the public Auth base URL belongs in the client. Log operation class, status and counts without record contents.
- Require a verified invited account, validate the account header, then check ownership or grant on the server. A revoked device can retain cached content while disconnected. Test with synthetic accounts.
- Keep the private image bucket and database on the intended branch. Use the least access necessary. Approval to edit the code grants no authority to invite accounts, upload secrets, apply live migrations or deploy.
- If a secret leaks, alert the owner promptly, restrict exposure, arrange revocation and rotation with the authorized operator, and review affected logs and history. Deleting a committed file alone cannot revoke a credential.

Before releasing, exercise access removal, session expiry, authorized backup recovery and rollback. See [deployment](docs/DEPLOYMENT.md).
