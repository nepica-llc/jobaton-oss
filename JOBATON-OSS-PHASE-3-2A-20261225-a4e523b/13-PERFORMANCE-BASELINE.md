# Performance Baseline

## Test Suite Timing

| Metric | Value |
|--------|-------|
| Total duration | ~52s |
| Total tests | 32 |
| Average per test | 1.6s |
| Slowest test | E2E-010 Resume tailoring (5.0s) |
| Fastest test | E2E-024 Duplicate prevention (8ms) |

## Per-Journey Timing (Chromium Desktop 1440x900)

| Journey | Duration | Category |
|---------|----------|----------|
| AI-dependent tests (ATS, cover letter, study guide, interview, tailoring) | 3.6–5.2s | Mock AI round-trip + UI render |
| UI-only tests (deletion, settings, sync, profiles) | 230–680ms | Fast, no AI |
| Navigation tests (resume edit, job creation, exports) | 1.1–2.3s | Page load + form fill |
| Lifecycle (E2E-025) | 3.0s | Full flow |
| Onboarding (3 tests) | 245–311ms | API-based, fast |

## Notes

- AI-dependent tests are the slowest due to mock server round-trip + React re-render cycle
- All tests run sequentially (single worker) — parallelization would reduce wall-clock time
- No test exceeds the 30s timeout
