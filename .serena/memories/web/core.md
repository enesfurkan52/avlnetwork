# Web/App Router

- `src/app/`: Next.js App Router pages/layouts; HTTP routes under `src/app/api/`, versioned product API under `api/v1/`.
- `src/features/`: domain UI (landing, radar, flight plans, admin, profile, settings, support).
- `src/components/`: shared layout/UI/motion.
- `src/services/`: typed browser API adapters.
- `src/contracts/`: cross-boundary DTO/contracts.
- `messages/en.json`, `messages/tr.json`: localized copy.
- Browser authentication uses HttpOnly same-site cookies. Browser storage is never authoritative identity/session state.
- AVLpilot public startup policy: `GET /api/client/version`; protected client routes require version headers.
