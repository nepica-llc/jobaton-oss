# Browser Coverage

## Primary: Chromium Desktop

| Browser | Version | Viewport | Tests | Pass Rate |
|---------|---------|----------|-------|-----------|
| Chromium | 161.0.8219.4 | 1440x900 | 32 | 100% |

## Configured but not yet run

The playwright.config.ts defines two additional projects for multi-viewport smoke testing:

| Project | Viewport | Tag Filter |
|---------|----------|------------|
| chromium-laptop | 1366x768 | @smoke only |
| chromium-mobile | 390x844 | @smoke only |

## Firefox and WebKit

Not yet installed. To add:
```bash
npx playwright install firefox webkit
```

Then run:
```bash
npx playwright test --project=chromium-desktop --project=chromium-laptop --project=chromium-mobile
```

## Notes

- All tests run sequentially (workers: 1) due to shared SQLite database
- Retries disabled (retries: 0) to surface real failures, not hide flakiness
