import { test, expect } from "vitest";
import { guardTailoredResume } from "./resumeGuard.js";

const resume = `Jane Doe
EDUCATION
B.S. Computer Science, University of Texas at Austin, 2015
CERTIFICATIONS
Okta Certified Professional (2021)
SKILLS
Okta, SAML, SCIM, Python`;

test("guardTailoredResume: keeps real credentials, removes invented ones", () => {
  const { sections, removed } = guardTailoredResume(
    [
      { type: "education", name: "EDUCATION", entries: [
        { title: "Bachelor of Science in Computer Science", org: "University of Texas at Austin", bullets: [] },
        { title: "M.S. Cybersecurity", org: "Stanford University", bullets: [] },
      ] },
      { type: "certifications", name: "CERTIFICATIONS", lines: ["Okta Certified Professional (2021)", "CISSP (2023)", "AWS Certified Solutions Architect"] },
      { type: "skills", name: "SKILLS", lines: ["Okta", "SAML", "SCIM", "Python"] },
      { type: "projects", name: "PROJECTS", entries: [{ title: "X" }] },
    ],
    resume,
  );

  expect(sections[0].entries.length).toBe(1); // real degree kept, invented one dropped
  expect(sections[1].lines).toEqual(["Okta Certified Professional (2021)"]); // only the real certificate kept
  expect(sections[2].lines).toEqual(["Skills: Okta, SAML, SCIM, Python"]); // single skills grouped
  expect(sections[3].type).toBe("projects"); // other sections untouched
  expect(removed.length).toBe(3);
});

test("guardTailoredResume: empty section removed rather than shown as bare heading", () => {
  const empty = guardTailoredResume(
    [{ type: "certifications", name: "CERTIFICATIONS", lines: ["CISSP"] }],
    "no certs here",
  );
  expect(empty.sections.length).toBe(0);
});
