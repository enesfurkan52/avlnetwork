# Operations

- `docker-compose.prod.yml`: app, realtime, PostgreSQL, Redis, Caddy.
- Caddy terminates HTTPS/WSS; PostgreSQL/Redis expose no host ports.
- Production secrets: root-owned mode 0600 files outside repo.
- Safe existing-production sequence:
  1. `sudo ./deploy/preflight-production.sh`
  2. `sudo ./deploy/deploy-behind-maintenance.sh`
  3. `sudo ./deploy/verify-behind-maintenance.sh`
  4. `sudo ./deploy/activate-production.sh`
- Activation restores maintenance automatically on failed external smoke.
- Deploy reviewed Prisma migrations before services.
- Public endpoints: `https://aviation-lounge.com`; API `https://api.aviation-lounge.com`; realtime `wss://api.aviation-lounge.com/ws`.
