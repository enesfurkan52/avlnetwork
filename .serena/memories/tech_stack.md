# Tech stack

- Node.js 24.18.0; engine `>=24 <25`; npm 11+
- Next.js 16.2 App Router; React 19; TypeScript strict
- Tailwind CSS 4, Radix UI, next-intl (en/tr), MapLibre, TanStack Query
- Prisma + PostgreSQL/PostGIS; Redis 8
- Separate `ws` realtime process
- Auth/security: Argon2id, JOSE/JWT, WebAuthn, DPoP
- Validation: Zod
- Tests: Vitest, Testing Library, Playwright
- Build/runtime: Docker Compose, Caddy
- TypeScript: `strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, bundler resolution, `@/* -> src/*`.
