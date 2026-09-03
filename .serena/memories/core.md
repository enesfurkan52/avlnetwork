# AVL Network

Next.js platform + API + realtime network for Aviation Lounge flight simulation.

## Source map

- Web/App Router/API: `mem:web/core`
- Server domains, auth, persistence: `mem:server/core`
- WebSocket traffic runtime: `mem:realtime/core`
- Production/deployment invariants: `mem:operations/core`
- Stack/toolchain: `mem:tech_stack`
- Commands: `mem:suggested_commands`
- Style: `mem:conventions`
- Completion gates: `mem:task_completion`

## Invariants

- AVLpilot talks only HTTPS/WSS; never direct PostgreSQL/Redis access.
- PostgreSQL owns durable identity, sessions, flight plans/history. Redis owns short-lived live reservations, tickets, heartbeat/state.
- Secrets remain server-only; never use `NEXT_PUBLIC_*` for provider/auth secrets.
- Production migrations use checked-in Prisma migrations only. Never use `prisma migrate reset`, `prisma db push`, `prisma db seed`, `pg_restore --clean`, or `pg_restore --create` in production.
