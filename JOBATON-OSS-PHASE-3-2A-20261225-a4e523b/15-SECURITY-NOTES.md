# Security Notes

## Credential Safety

- No real AI provider API keys are used anywhere in the test suite
- Mock key `sk-test-synthetic-key-not-real` is clearly synthetic
- Tests verify that API keys are masked in the settings UI (E2E-002)
- Invalid credentials produce safe user-facing errors, not raw API details (E2E-023)

## Data Isolation

- Test database is completely separate from production (DATA_DIR=.test-data)
- Test ports (3044, 5199, 3055) don't collide with production (3001, 5173)
- .test-data directory is gitignored — no test data committed

## Mock Provider

- Binds to 127.0.0.1 only — not externally accessible
- No authentication bypass in production code
- Mock server shut down in globalTeardown

## Findings

- No XSS vectors discovered during E2E testing
- Error messages from AI failures don't leak internal details
- Job deletion requires explicit confirmation (E2E-018, E2E-019)
