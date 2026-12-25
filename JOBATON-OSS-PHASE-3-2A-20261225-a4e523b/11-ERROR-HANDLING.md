# Error Handling Coverage

## AI Error Scenarios Tested

| Scenario | Journey | Test Method | Expected Behavior | Result |
|----------|---------|-------------|-------------------|--------|
| Slow AI (25s) | E2E-021 | Mock provider delay | App doesn't crash, timeout graceful | PASS |
| Malformed JSON | E2E-022 | Direct API call with bad fixture | Safe error message returned | PASS |
| Invalid API key (401) | E2E-023 | Mock provider 401 response | User sees safe error toast | PASS |
| Rapid duplicates | E2E-024 | Concurrent identical API calls | No duplicate records created | PASS |

## Data Integrity Scenarios

| Scenario | Journey | Expected Behavior | Result |
|----------|---------|-------------------|--------|
| Sections-format resume | E2E-004 | Editor renders without crash | PASS |
| Malformed resume | E2E-004 | Editor renders without crash | PASS |
| Job deletion cancel | E2E-018 | Record preserved | PASS |
| Job deletion confirm | E2E-019 | Exactly one record removed | PASS |
| Data after page reload | E2E-020 | All data persists | PASS |

## UI Resilience

| Scenario | Journey | Expected Behavior | Result |
|----------|---------|-------------------|--------|
| Onboarding after refresh | E2E-001 | Dialog state persists | PASS |
| Resume edit after navigate-away | E2E-005 | Edits persist | PASS |
| Job description after refresh | E2E-008 | raw_description intact | PASS |
| Provider config after reload | E2E-002 | Settings persist, key masked | PASS |
