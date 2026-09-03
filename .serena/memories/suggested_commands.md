# Commands

Run from project root.

```powershell
npm.cmd install
npm.cmd run db:up
npm.cmd run db:migrate -- --name <migration_name>
npm.cmd run dev
npm.cmd run dev:web
npm.cmd run dev:realtime
npm.cmd run db:status
npm.cmd run format:check
npm.cmd run typecheck
npm.cmd run lint
npm.cmd test
npm.cmd run test:integration
npm.cmd run test:e2e
npm.cmd run build
npm.cmd audit --omit=dev
```

Integration tests require migrated `TEST_DATABASE_URL` with database/schema name containing `test`.
