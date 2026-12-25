# Test Infrastructure

## Architecture

```
jobaton-oss-e2e/
├── playwright.config.ts          # 3 projects: desktop, laptop, mobile
├── tests/
│   ├── e2e/                      # 14 spec files, 32 tests
│   │   ├── onboarding.spec.ts    # E2E-001 (3 tests)
│   │   ├── settings.spec.ts      # E2E-002, E2E-023
│   │   ├── resumes.spec.ts       # E2E-003, E2E-004, E2E-005
│   │   ├── pdf-import.spec.ts    # E2E-006
│   │   ├── jobs.spec.ts          # E2E-007, E2E-008
│   │   ├── ats.spec.ts           # E2E-009, E2E-010
│   │   ├── cover-letters.spec.ts # E2E-011, E2E-012
│   │   ├── interview.spec.ts     # E2E-013, E2E-014
│   │   ├── exports.spec.ts       # E2E-015
│   │   ├── sync.spec.ts          # E2E-016, E2E-020
│   │   ├── profiles.spec.ts      # E2E-017
│   │   ├── deletion.spec.ts      # E2E-018, E2E-019
│   │   ├── ai-errors.spec.ts     # E2E-021, E2E-022, E2E-024
│   │   └── lifecycle.spec.ts     # E2E-025
│   ├── support/
│   │   ├── application.ts        # Helpers: skipOnboarding, configureProvider, navigateTo, etc.
│   │   ├── global-setup.ts       # DB cleanup, mock provider startup, fixture registration
│   │   ├── provider-server.ts    # OpenAI-compatible mock server with fixture routing
│   │   └── test-data.ts          # TEST_JOB, SECOND_JOB, PROFILE_NAMES
│   └── fixtures/
│       ├── providers/responses.ts # Mock AI responses (ATS, cover letter, study guide, etc.)
│       └── resumes/              # flat-resume.json, sections-resume.json, malformed-resume.json
└── .test-data/                   # Ephemeral SQLite DB (auto-created, gitignored)
```

## Mock Provider Server

- Runs on port 3055, started in globalSetup
- OpenAI-compatible `/v1/chat/completions` endpoint
- Routes responses by prompt content matching (keywords → fixture)
- Records all requests for assertion
- Default fallback response for unmatched prompts
- Supports configurable delay (for timeout tests) and error responses

## Test Helpers (application.ts)

| Helper | Purpose |
|--------|---------|
| `skipOnboarding(page, request)` | Mark profile as onboarded via API, navigate to "/" |
| `configureProvider(request, port)` | Point app at mock provider |
| `clearProvider(request)` | Remove AI credentials |
| `dismissDialogs(page)` | Click through any visible onboarding dialogs |
| `navigateTo(page, path)` | Navigate + dismiss dialogs |
| `resetOnboarding(request)` | Set onboarded=false on profile |
| `createResume(request, data)` | Create resume via API |
| `createJob(request, data)` | Create job via API |
| `getResumes(request)` | Fetch all resumes |
| `getJobs(request)` | Fetch all jobs |

## Playwright Configuration

- **Retries:** 0 (no flaky-hiding)
- **Workers:** 1 (sequential, shared DB)
- **Traces:** on-first-retry
- **Video:** on-first-retry
- **Screenshots:** on failure
