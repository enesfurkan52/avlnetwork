# Realtime

- `src/realtime/server.ts`: standalone WebSocket process entry.
- `src/realtime/runtime.ts`: socket lifecycle, telemetry, interest delivery.
- `protocol.ts`, `network-state.ts`: wire validation and Redis-backed state.
- Redis owns pilot/callsign reservations, one-time 30-second tickets, heartbeats, live snapshots.
- Aircraft live state is memory + short-TTL Redis; never PostgreSQL.
- Receiver tiers: 0-10 NM at 10 Hz, 10-40 NM at 5 Hz, 40-100 NM at 1 Hz; radar unfiltered.
- Client telemetry uses monotonic position sequence; changed aircraft/radio state travels separately.
- Disconnect/timeout/out-of-range removes remote object; completed session summary writes once to PostgreSQL.
- Tokens never appear in WebSocket URLs.
