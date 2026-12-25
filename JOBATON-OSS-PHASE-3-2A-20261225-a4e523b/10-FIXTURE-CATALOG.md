# Test Fixture Catalog

## Resume Fixtures (`tests/fixtures/resumes/`)

| File | Purpose | Fields |
|------|---------|--------|
| flat-resume.json | Standard resume with top-level fields | name, fullName, email, phone, summary, skills, experience, education |
| sections-resume.json | Resume with nested `sections` array | Tests that the editor handles section-format data without crash |
| malformed-resume.json | Invalid/incomplete structure | Tests that the editor handles bad data gracefully |

## AI Response Fixtures (`tests/fixtures/providers/responses.ts`)

| Fixture | Content | Used By |
|---------|---------|---------|
| atsResponse | JSON: score 85, 5 checked requirements | E2E-009 |
| coverLetterResponse | Professional cover letter paragraph | E2E-011 |
| studyGuideResponse | Study topics with resources | E2E-012 |
| lessonResponse | Lesson with examples | E2E-013 |
| interviewResponse | Interview feedback, score 7/10 | E2E-014 |
| tailorResponse | Tailored resume JSON blob | E2E-010 |
| resumeParseResponse | Parsed resume fields from PDF text | E2E-006 |
| fabricatedResponse | Default fallback text | Unmatched prompts |

## Test Data (`tests/support/test-data.ts`)

| Constant | Description |
|----------|-------------|
| TEST_JOB | Acme Corp, Senior Software Engineer, includes raw_description with "TypeScript" |
| SECOND_JOB | Beta Inc, Frontend Developer |
| PROFILE_NAMES | Array of test profile names |

## PDF Fixture

A minimal valid PDF (`tests/fixtures/resumes/sample.pdf`) used for E2E-006 PDF import testing. Contains extractable text for the resume parser.
