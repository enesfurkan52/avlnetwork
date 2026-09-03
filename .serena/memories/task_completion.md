# Completion gates

Use scope-proportional subset; full release gate:

```powershell
npm.cmd run format:check
npm.cmd run typecheck
npm.cmd run lint
npm.cmd test
npm.cmd run test:integration
npm.cmd run test:e2e
npm.cmd run build
npm.cmd audit --omit=dev
```

Requirements:

- Database integration target already migrated and test-named.
- Update tests for changed contracts/runtime behavior.
- Production work: validate Compose, migrations, maintenance-mode deployment, health/external smoke checks.
- Preserve unrelated dirty-worktree changes.
