# Regression Findings

## Application Issues Discovered During E2E Testing

### Finding 1: Onboarding has no skip path

**Severity:** Medium
**Location:** `web/src/components/Onboarding.tsx`

The setup phase (AI provider) and upload phase (resume) have no "Skip" or "Continue without" buttons. A new user who doesn't want to configure AI or upload a resume immediately has no way to dismiss the onboarding dialog and reach the main application.

**Impact:** Users are forced to either add an API key or upload a resume before accessing any app features.

**Workaround in tests:** Set `onboarded: true` on the profile via `PUT /api/profile` to bypass the dialog.

### Finding 2: Onboarding markDone() is fire-and-forget

**Severity:** Low
**Location:** `web/src/components/Onboarding.tsx:93`

The `begin()` function calls `markDone()` without `await`. The profile save (`api.saveProfile`) is not awaited, so if the user navigates or refreshes quickly after completing onboarding, the `onboarded: true` flag may not have persisted. The dialog would reappear on next load.

**Impact:** Race condition — unlikely in normal use, but observable in automated testing.

### Finding 3: Shared DB test isolation

**Severity:** Test-only (not an app bug)

All E2E tests share a single SQLite database. Data from earlier tests accumulates, causing strict-mode violations when selectors like `getByText("Test Engineer Resume")` match multiple elements.

**Mitigation:** Tests use `.first()` on ambiguous selectors and verify by specific IDs rather than text content where possible.
