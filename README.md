# AVL Network

AVL Network is a Next.js 16 application for a professional online flight simulation network. Authentication, flight plans, flight history, statistics, AVLpilot sessions, and live AVL aircraft are backed by PostgreSQL and Redis. Unrelated announcement, support, notification, privacy, and presentation fixtures remain local.

## Requirements

- Node.js 24.18.0 (see `.nvmrc`)
- npm 11 or newer
- Docker Desktop with Docker Compose
- Redis 8 (started by Compose)

## Local setup

Copy `.env.example` to `.env.local`, replace every server secret, choose a strong `POSTGRES_PASSWORD`, and keep the password in `DATABASE_URL` synchronized.

```bash
npm install
npm run db:up
npm run db:migrate -- --name phase_1_auth_foundation
npm run dev
```

Open `http://localhost:3000`. Verification and password-reset links are printed only in the development server console. `MAIL_TRANSPORT=development` is rejected when `NODE_ENV=production`.

## Development pilot

Seeding is explicit and production-protected. Set these only in a local environment:

```dotenv
SEED_DEVELOPMENT_ACCOUNT=true
DEV_SEED_PASSWORD=choose-a-strong-development-only-password
```

Then run `npm run db:seed`. This creates only the development account `pilot@avlnetwork.test`, aligned with the existing populated mock data and permanent Pilot ID `AVL1042`. The password is never bundled into browser code.

## Authentication architecture

- Passwords use Argon2id. Verification, reset, and refresh tokens are random 256-bit values stored only as keyed hashes.
- Web access and refresh tokens use HttpOnly, same-site cookies. Browser storage contains only non-authoritative mock feature data.
- AVLpilot checks the unauthenticated `GET /api/client/version` endpoint at startup. All protected HTTPS `/api/v1/avlpilot/*` requests send `X-AVL-Client-Version`, and the authenticated WSS v1 payload sends the same `clientVersion`. It must never receive database credentials or connect directly to PostgreSQL/Redis.
- Protected API handlers validate the JWT, database session, account status, and email-verification state on every request.
- Pilot numbers come from a unique PostgreSQL sequence beginning at 1042. A database trigger makes assigned numbers immutable.
- Authentication actions are database-rate-limited and recorded in `AuditLog` without raw passwords or tokens.

Refresh-token families detect reuse across all historical rotations. AVLpilot keeps access tokens only in memory and protects refresh tokens with Windows DPAPI.

## Flight plans and live AVL traffic

- Draft/FILED/cancelled/completed flight plans, history, and statistics are persisted in PostgreSQL. A pilot can have at most one draft and one open FILED plan.
- `npm run dev` starts the Next.js HTTP application and the separate WebSocket v1 service. Redis owns live pilot/callsign reservations, one-time 30-second tickets, heartbeat deadlines, and current aircraft snapshots; completed network-session summaries are written once to PostgreSQL.
- AVLpilot publishes the existing SimConnect snapshot at approximately 10 Hz with independent monotonic position sequence numbers, and sends changed aircraft/radio state separately. Realtime delivery uses receiver-specific 0-10 NM/10 Hz, 10-40 NM/5 Hz, and 40-100 NM/1 Hz interest tiers; the radar role remains unfiltered.
- Live aircraft state is kept in realtime memory and short-lived Redis keys, never PostgreSQL. AVLpilot buffers remote snapshots for 200 ms and injects a matched AI aircraft into MSFS through the existing SimConnect session; disconnect, timeout, or leaving the 100 NM area removes that object.
- Production configuration requires HTTPS/WSS and independent server-only secrets. Access/refresh tokens are never placed in WebSocket URLs.

## SimBrief OFP import

- The flight-plan page imports the authenticated pilot's latest generated OFP only when the pilot presses Refresh.
- Enter either a Navigraph Alias or a 1-7 digit SimBrief Pilot ID. The last successful identifier is stored on the AVL pilot profile and can be forgotten from the same form.
- The browser calls only `/api/v1/integrations/simbrief/latest`. The server contacts SimBrief's fixed HTTPS fetcher with `json=v2`, applies time, size, and database-backed rate limits, and returns a whitelisted DTO rather than the raw OFP.
- This latest-OFP fetch does not require a SimBrief API key. AVL Network never asks for or stores a SimBrief password or Navigraph token.
- Automated tests use sanitized fixtures and never poll the live SimBrief service. See the [official SimBrief latest OFP guidance](https://forum.navigraph.com/t/fetching-a-users-latest-ofp-data/5297).

## Quality commands

```bash
npm run db:status
npm run format:check
npm run typecheck
npm run lint
npm test
npm run test:e2e
npm run build
npm audit --omit=dev
```

## Production deployment

Production uses `docker-compose.prod.yml`: one standalone Next.js app serves
the web UI and HTTP API, the realtime process serves WebSocket v1, and Caddy
terminates HTTPS/WSS. PostgreSQL and Redis have no host-published ports.

Create `.env.production` from `.env.production.example`, set mode `0600`, and
store generated secrets outside the repository:

```bash
sudo install -d -m 0700 /etc/avl-network/secrets
for name in postgres_password redis_password auth_access_token_secret auth_token_hash_secret network_ticket_hash_secret; do
  sudo install -m 0600 /dev/null "/etc/avl-network/secrets/$name"
  openssl rand -base64 48 | tr -d '\n' | sudo tee "/etc/avl-network/secrets/$name" >/dev/null
done
```

Production acceptance also requires `openweather_api_key`, `deepl_auth_key`,
`object_storage_access_key_id`, and `object_storage_secret_access_key` as
root-owned mode-`0600` files. OpenWeather and DeepL keys are never exposed
through `NEXT_PUBLIC_*` variables. Configure the private Object Storage HTTPS
endpoint, region, and bucket in `.env.production`.

Validate configuration and build before starting dependencies:

```bash
sudo docker compose --env-file .env.production -f docker-compose.prod.yml config --quiet
sudo docker compose --env-file .env.production -f docker-compose.prod.yml build
sudo docker compose --env-file .env.production -f docker-compose.prod.yml up -d postgres redis
sudo docker compose --env-file .env.production -f docker-compose.prod.yml --profile tools run --rm migration
```

On a new empty database, review the status output and deploy only the checked-in
migrations before starting the remaining services:

```bash
sudo docker compose --env-file .env.production -f docker-compose.prod.yml --profile tools run --rm migration ./node_modules/.bin/prisma migrate deploy
sudo docker compose --env-file .env.production -f docker-compose.prod.yml up -d
```

For an existing production deployment, keep Caddy in maintenance mode and use
the guarded sequence below. Preflight validates required private configuration
and provider access before any migration is allowed. Activation repeats the
acceptance checks and automatically restores maintenance mode if the external
smoke test fails.

```bash
sudo ./deploy/preflight-production.sh
sudo ./deploy/deploy-behind-maintenance.sh
sudo ./deploy/verify-behind-maintenance.sh
sudo ./deploy/activate-production.sh
```

Never use `prisma migrate reset`, `prisma db push`, `prisma db seed`,
`pg_restore --clean`, or `pg_restore --create` in production. A later local
data import requires a production backup, maintenance window, conflict review,
and exclusion of `_prisma_migrations`; it is not part of initial deployment.

Before Caddy can obtain both certificates, point `aviation-lounge.com` and
`api.aviation-lounge.com` to the server and allow inbound TCP 80/443. Browser
API calls remain same-origin on the main domain;
AVLpilot uses the API subdomain and realtime uses
`wss://api.aviation-lounge.com/ws`.

Database integration tests require an already migrated `TEST_DATABASE_URL` whose database or schema name contains `test`:

```bash
npm run test:integration
```

## Project boundaries

- `prisma` — schema, reviewed migrations, and guarded development seed
- `src/server` — server-only database, cryptography, sessions, rate limiting, auditing, and mail capture
- `src/app/api/v1` — web and AVLpilot HTTP APIs
- `src/services` — typed browser API adapters and the mixed real/mock registry
- `src/mocks` — unchanged feature fixtures and browser persistence, no longer an authentication authority
