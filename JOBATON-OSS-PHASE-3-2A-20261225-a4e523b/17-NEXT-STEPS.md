# Next Steps

## Recommended Improvements

### 1. Multi-browser coverage
Install Firefox and WebKit, run smoke tests at additional viewports:
```bash
npx playwright install firefox webkit
npx playwright test  # runs all 3 projects
```

### 2. Per-test database isolation
Currently all tests share one SQLite DB. Adding `beforeEach` database reset or per-test DATA_DIR would eliminate cross-test data leakage and remove the need for `.first()` selectors.

### 3. Add onboarding skip buttons
The onboarding flow has no skip path — users must configure AI or upload a resume. Adding "Skip for now" buttons would improve UX and simplify E2E testing.

### 4. Fix markDone() race condition
In `Onboarding.tsx:93`, `markDone()` is called without `await`. The profile save is fire-and-forget, so a quick refresh can lose the `onboarded` flag.

### 5. Automated accessibility audit
Integrate `@axe-core/playwright` to scan every page for WCAG 2.1 violations as part of the E2E suite.

### 6. CI integration
Add the GitHub Actions workflow from `14-CI-INTEGRATION.md` to run E2E tests on every push and PR.

### 7. Visual regression testing
Add `toHaveScreenshot()` assertions for key pages to catch unintended visual changes.

## Completed

- 25 E2E journeys implemented (32 tests)
- Mock AI provider with fixture-based routing
- Isolated test environment (ports, database, credentials)
- Trace/video/screenshot capture on failure
- 100% pass rate on Chromium desktop
