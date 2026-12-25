# AI Integration Tests

## Coverage

All AI-dependent features tested through the mock provider:

| Feature | Journey | Verification |
|---------|---------|-------------|
| ATS Scoring | E2E-009 | Score displayed, requirements listed |
| Resume Tailoring | E2E-010 | Tailored resume generated and accessible |
| Cover Letter | E2E-011 | Letter generated, content verified |
| Study Guide | E2E-012 | Guide generated for job |
| Background Lessons | E2E-013 | Lesson queue endpoint accessible |
| Interview Prep | E2E-014 | Mock interview started, feedback received |
| PDF Resume Parse | E2E-006 | PDF uploaded, parsed fields displayed |

## Error Handling

| Scenario | Journey | Behavior |
|----------|---------|----------|
| AI timeout (25s delay) | E2E-021 | App does not crash, recovers gracefully |
| Malformed AI response | E2E-022 | API returns safe error message |
| Invalid credentials (401) | E2E-023 | User sees safe error, not raw API details |
| Rapid duplicate requests | E2E-024 | No duplicate records created |

## Provider Configuration Flow

Tested in E2E-002:
1. Configure provider with key and model — settings persist across reload
2. API key is masked in UI (not shown in cleartext)
3. Removing credentials clears them from storage
