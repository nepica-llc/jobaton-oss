# Production Code Changes

## Changes made to production code for testability

### 1. web/vite.config.ts

**Change:** Proxy target made configurable via `API_PORT` env var.

```diff
- target: "http://localhost:3001",
+ target: `http://localhost:${process.env.API_PORT || 3001}`,
```

**Reason:** Tests run the API on port 3044 to avoid colliding with a running dev server. Without this change, the Vite proxy always forwarded to port 3001.

**Risk:** None. Default behavior is unchanged (falls back to 3001). No new dependencies.

### 2. package.json

**Change:** Added root dev dependencies for Playwright and test tooling.

```
@playwright/test: ^1.66.1
tsx: ^4.19.4
vite: ^6.3.5
@vitejs/plugin-react: ^4.5.2
```

**Risk:** Dev dependencies only. No production bundle impact.

## NOT changed

No production application behavior was modified to make tests pass. All test adaptations were in the test code.
