# CI Integration Guide

## Running Tests Locally

```bash
cd jobaton-oss-e2e
pnpm install
npx playwright install chromium
npx playwright test --project=chromium-desktop
```

## Package.json Scripts (recommended additions)

```json
{
  "scripts": {
    "test:e2e": "playwright test --project=chromium-desktop",
    "test:e2e:smoke": "playwright test --project=chromium-desktop --grep @smoke",
    "test:e2e:all": "playwright test",
    "test:e2e:report": "playwright show-report"
  }
}
```

## GitHub Actions Workflow (template)

```yaml
name: E2E Tests
on: [push, pull_request]
jobs:
  e2e:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: pnpm/action-setup@v4
      - uses: actions/setup-node@v4
        with: { node-version: 22 }
      - run: pnpm install
      - run: npx playwright install chromium --with-deps
      - run: npx playwright test --project=chromium-desktop
      - uses: actions/upload-artifact@v4
        if: failure()
        with:
          name: test-results
          path: test-results/
```

## Environment Variables

| Variable | Purpose | Default |
|----------|---------|---------|
| DATA_DIR | Test database location | .test-data |
| API_PORT | API server port | 3044 |
| HOST | API bind address | 127.0.0.1 |
| NODE_ENV | Environment | test |
