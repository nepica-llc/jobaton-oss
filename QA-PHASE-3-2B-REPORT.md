# Jobaton OSS — Phase 3.2B dependency hardening report

## Scope

This phase adds repeatable dependency and supply-chain controls without
performing a broad framework upgrade or changing production behavior.

## Changes

- Added weekly Dependabot updates for the pnpm workspace.
- Added a scheduled and change-triggered dependency-security workflow.
- Enforced frozen-lockfile installation and lockfile-diff verification in CI.
- Added a high-severity dependency audit gate.
- Added a machine-readable license inventory artifact.
- Added local dependency, license, and lockfile verification scripts.
- Replaced the stale CI `vitest` invocation with the repository's actual test
  command and migrated the two API test files to the built-in Node test runner.
- Added `DEPENDENCY-POLICY.md` with update, review, and exception rules.

## Local verification

| Check | Result |
| --- | --- |
| `pnpm --filter api test` | PASS — 22 tests |
| `pnpm --filter api exec tsc --noEmit` | PASS |
| `pnpm --filter web exec tsc --noEmit` | PASS |
| `pnpm build` | PASS |
| `pnpm licenses list --json` | PASS |
| `pnpm run verify:lockfile` | BLOCKED — pnpm could not open the protected global store lock (`os error 5`) |
| `pnpm run audit:dependencies` | BLOCKED — npm audit endpoint connection denied by the environment (`os error 10013`) |

Blocked checks are not reported as passed. They must run in CI or another
environment with npm registry access and a writable pnpm store before release
sign-off.

## Release assessment

The repository-side controls are implemented and the available local checks
pass. Phase 3.2B remains **CONDITIONAL** until the frozen-lockfile install and
high-severity audit complete successfully in a network-enabled CI run.

