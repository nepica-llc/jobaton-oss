# Data Isolation

## Test Database

- **Location:** `.test-data/jobaton.db` (via `DATA_DIR` env var)
- **Lifecycle:** Created fresh by globalSetup before each full run (`rm -rf .test-data`)
- **Mode:** SQLite WAL (write-ahead logging)
- **Production database:** Never touched — tests use port 3044/5199, production uses 3001/5173

## AI Credentials

- **Mock key:** `sk-test-synthetic-key-not-real` — not a real API key
- **Mock endpoint:** `http://127.0.0.1:3055/v1` — local mock server only
- **Real providers:** Never contacted during test execution
- **Environment:** `NODE_ENV=test`, no `.env` file loaded by test runner

## Port Isolation

| Service | Test Port | Production Port |
|---------|-----------|----------------|
| API | 3044 | 3001 |
| Web (Vite) | 5199 | 5173 |
| Mock Provider | 3055 | N/A |

## Profile Isolation Test (E2E-017)

Verifies that creating a second profile results in isolated data — jobs and resumes from one profile don't appear in another.
