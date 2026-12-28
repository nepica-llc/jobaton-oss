# Dependency and supply-chain policy

Jobaton OSS uses the committed `pnpm-lock.yaml` as the source of truth for
JavaScript dependency resolution.

## Required checks

- Pull requests must install with `pnpm install --frozen-lockfile --ignore-scripts`.
- The dependency-security workflow must pass its high-severity `pnpm audit`.
- The workflow exports a machine-readable license inventory for review.
- Dependency changes must include the relevant manifest and lockfile changes.
- Dependency upgrades must not be used to suppress or weaken application tests.

The local commands are:

```text
pnpm run verify:lockfile
pnpm run audit:dependencies
pnpm run licenses:report
```

`pnpm audit` requires access to the npm audit service. If that service is
unavailable, the audit is considered blocked rather than passing.

## Update cadence and review

Dependabot checks the workspace weekly. Security updates are reviewed as soon
as practical. Major framework upgrades require a separate compatibility review
and should not be combined with unrelated feature work.

## Exceptions

An accepted vulnerability exception must document the advisory, affected
package and version range, exploitability in this application, compensating
controls, owner, and expiry/review date. Exceptions belong in the issue or pull
request that owns the risk; they must not be hidden by lowering the audit
threshold.

