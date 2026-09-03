# Server

- `src/server/`: DB, auth, session lifecycle, security, rate limiting, auditing, flight plans/network/admin domains.
- `prisma/schema.prisma` + reviewed `prisma/migrations/`: durable schema.
- Passwords: Argon2id. Verification/reset/refresh tokens: random 256-bit values stored only as keyed hashes.
- Every protected request validates JWT, DB session, account status, email verification.
- Refresh-token families detect reuse.
- Rate limits and security events persist without raw secrets/tokens.
- Durable flight plans/history/session summaries live PostgreSQL.
- SimBrief server fetch returns whitelisted DTO; never credentials/raw OFP.
