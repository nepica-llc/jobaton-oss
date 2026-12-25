# Mock AI Provider

## Design

The mock provider (`tests/support/provider-server.ts`) is an HTTP server that implements the OpenAI `/v1/chat/completions` endpoint. It returns deterministic, fixture-based responses matched by prompt content keywords.

## Fixture Routing

| Keyword Match | Response | Used By |
|---------------|----------|---------|
| "ats" or "score" | ATS score JSON (85/100, 5 checked requirements) | E2E-009 |
| "cover letter" | Professional cover letter text | E2E-011 |
| "study guide" | Study guide with topics and resources | E2E-012 |
| "lesson" | Lesson content with examples | E2E-013 |
| "interview" | Interview feedback with score | E2E-014 |
| "tailor" | Tailored resume JSON | E2E-010 |
| "parse" or "resume" | Parsed resume fields | E2E-006 |
| (default) | "Default test response from mock provider" | All others |

## Error Simulation

| Scenario | Mechanism |
|----------|-----------|
| AI timeout (E2E-021) | `provider.setDelay(25000)` before test, reset after |
| Malformed output (E2E-022) | Direct API call with mock fixture returning invalid JSON |
| Invalid credentials (E2E-023) | 401 response from mock provider |

## Request Recording

All requests are recorded with timestamp, path, headers, and body. Tests can assert on `provider.getRequests()` to verify the app sent correct prompts.

## No Real Credentials

The mock provider accepts any bearer token. Tests configure `openai_key: "sk-test-synthetic-key-not-real"` and `openai_base_url: "http://127.0.0.1:3055/v1"` to route all AI calls to the mock.
