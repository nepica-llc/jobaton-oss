# Environment Preflight

## System

| Component | Version |
|-----------|---------|
| Node.js | 22.19.0 |
| pnpm | 12.30.1 |
| Playwright | 1.66.1 |
| Chromium | 161.0.8219.4 |
| OS | Windows 11 Home 10.0.26300 |

## Application Stack

| Component | Technology |
|-----------|-----------|
| Frontend | React 18 + TypeScript (Vite) |
| Backend | Express.js |
| Database | SQLite (better-sqlite3, WAL mode) |
| AI Integration | OpenAI SDK with configurable baseURL |

## Test Isolation

| Setting | Value |
|---------|-------|
| API port | 3044 |
| Web port | 5199 |
| Mock provider port | 3055 |
| Database location | .test-data/ (ephemeral) |
| Real AI credentials | None used |

## Browser Installation

```
Chromium 161.0.8219.4 — installed via npx playwright install chromium
```
