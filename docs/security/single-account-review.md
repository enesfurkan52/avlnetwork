# Single-account review security

## Security boundary

Registration is an application until email verification and risk evaluation complete. A `User`, `PilotProfile`, authentication session and permanent Pilot ID are created only during activation. Existing accounts are monitored only; passive matches never suspend or lock them.

The risk service stores HMAC digests, not raw IP addresses, browser keys, AVLPilot DPoP thumbprints or hardware identifiers. One signal family can never hold an application. A review hold requires at least 70 points and two independent non-velocity families.

The browser registration key is a non-extractable P-256 WebCrypto private key in IndexedDB. Registration proofs use a five-minute Redis challenge, bind the signed registration fields, and are consumed with `GETDEL`. Cryptography being unavailable adds five risk points but does not block registration.

## Retention and rotation

- Unverified applications expire after 30 days.
- Open review cases expire after 90 days. A held password hash and verification tokens are then deleted.
- Risk signals expire after 180 days. An open review case may hold them only until that case closes or expires.
- Exact-IP matching considers observations from the last 30 days only.
- Activation and rejection delete the redundant application password hash.
- `ACCOUNT_RISK_HMAC_KEYS` contains the current key followed by at most two predecessors. Rotate every 90 days with `deploy/security/rotate-account-risk-key.sh`; restart app and migration containers after the secret changes. Never log or copy the value into tickets.

Daily maintenance exports the prior day's append-only account-review events to `SECURITY_AUDIT_BUCKET`, writes a SHA-256 manifest, then performs retention cleanup. The bucket must be private, encrypted and versioned. Use dedicated `security_audit_access_key_id` and `security_audit_secret_access_key` secret files; do not reuse the ticket-attachment object-storage credentials. Install and enable:

```bash
sudo install -m 0644 deploy/security/avl-account-security-maintenance.service /etc/systemd/system/
sudo install -m 0644 deploy/security/avl-account-security-maintenance.timer /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now avl-account-security-maintenance.timer
```

## Admin approval

Support Agents may inspect safe signal categories and record a recommendation. They cannot approve. Final approval requires two different `USER_ADMIN` or `SUPER_ADMIN` users, each using a fresh WebAuthn assertion with user verification. Challenges bind the session, case, revision, decision and target account and are single-use for five minutes. Any recommendation change increments the revision and invalidates prior approvals.

Before enabling decisions, enroll passkeys for at least two eligible admins at `/admin/reviews`. The API returns `review_approvals_not_ready` until two different admins have credentials.

## Break-glass

Break-glass is disabled by default. Keep it disabled unless an offline, separate Super Admin account and a physical USB/NFC passkey have been prepared.

To enable it, configure all of:

- `ACCOUNT_REVIEW_BREAK_GLASS_ENABLED=true`
- `ACCOUNT_REVIEW_BREAK_GLASS_ADMIN_USER_ID=<offline-super-admin-id>`
- `SECURITY_ALERTS_SNS_TOPIC_ARN=<security-topic-arn>`

The configured account must be an active `SUPER_ADMIN`; a platform/internal passkey is rejected. An SNS alert must be delivered before a decision is applied. Every activation requires an independent `USER_ADMIN` or `SUPER_ADMIN` passkey review within 24 hours. Overdue reviews generate another alert and remain visible in `/admin/reviews`.

There is no password or email-code fallback. Passkey loss uses the separately audited admin recovery process; it must not be worked around by database edits.

## Controlled production rollout

1. Keep the AVLpilot download/update feed online and put site, API and WebSocket behind maintenance `503`.
2. Back up PostgreSQL, Redis and production configuration, then prove restore into an isolated database.
3. Run `prisma migrate deploy` with the immutable migration image.
4. Deploy immutable app and realtime images behind maintenance.
5. Enroll passkeys for two eligible administrators. Leave break-glass disabled unless its full prerequisites exist.
6. Smoke-test registration challenge, generic registration response, email activation, normal login, AVLPilot login replacement, admin recommendation and two-person approval.
7. Enable the daily maintenance timer and verify one encrypted audit export.
8. Remove maintenance only after all checks pass. On failure, restore the prior compatible image and keep maintenance enabled; do not partially reverse security records.
