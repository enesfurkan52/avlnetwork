# Conventions

- TypeScript strict; preserve `noUncheckedIndexedAccess` and `exactOptionalPropertyTypes`.
- Import project modules through `@/*` where practical.
- Prettier: semicolons, double quotes, 2 spaces, trailing commas; Tailwind class sorting plugin.
- ESLint warnings forbidden: `--max-warnings=0`.
- Next.js 16 behavior may differ from prior versions. Read relevant `node_modules/next/dist/docs/` guide before Next-specific edits; honor deprecations.
- API handlers use shared route/error/no-store helpers and typed contracts.
- Server-only crypto, DB, Redis, provider keys stay outside client bundles.
- Tests colocate as `*.test.ts[x]`; integration suites use explicit `*.integration.test.ts`.
- User-facing content supports en/tr through next-intl/messages.
- Do not treat mock/browser persistence as auth authority.
