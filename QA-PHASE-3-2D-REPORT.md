# Jobaton OSS — Phase 3.2D product validation report

## Reproducibility run

The existing 3.2A E2E worktree was exercised with:

```text
pnpm test:e2e:smoke -- --reporter=line
```

The Chromium smoke run launched 9 tests. The complete job-seeker lifecycle
failed while opening the created job's preparation page: the expected
`Senior Software Engineer` heading was not rendered and the captured page was
blank. During the same run the API logged an invalid JSON response from the
synthetic company-facts path (`Unexpected token 'T'`). The run did not produce a
clean completion summary and was stopped after it remained hung.

A focused job-description test was started separately but also hung before
producing a result. Only processes created by these test runs were stopped.

## Assessment

Phase 3.2D is **NO-GO** for release certification until the blank job-prep
screen, synthetic provider response handling, and test-run shutdown behavior
are reproduced and corrected. The lifecycle assertion remains meaningful and
was not weakened.

The failure was observed in the existing E2E worktree
`test/oss-phase-3-2a-e2e`; this report does not modify that worktree's existing
untracked evidence artifacts.

