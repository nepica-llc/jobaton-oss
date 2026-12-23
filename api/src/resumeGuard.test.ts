import { test, expect } from "vitest";
import { guardTailoredResume } from "./resumeGuard.js";

const resume = `Jane Doe
EXPERIENCE
Senior Engineer, Acme Corp, 2018-Present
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

test("guardTailoredResume: drops fabricated experience, keeps real employer", () => {
  const { sections, removed } = guardTailoredResume(
    [{ type: "experience", name: "EXPERIENCE", entries: [
      { title: "Senior Engineer", org: "Acme Corp", bullets: [] },
      { title: "CTO", org: "FakeStartup Inc", bullets: [] },
    ] }],
    resume,
  );
  expect(sections[0].entries.length).toBe(1);
  expect(sections[0].entries[0].org).toBe("Acme Corp");
  expect(removed).toContain("CTO, FakeStartup Inc");
});

test("guardTailoredResume: empty experience section removed", () => {
  const { sections } = guardTailoredResume(
    [{ type: "experience", name: "EXPERIENCE", entries: [{ title: "VP", org: "Nowhere LLC", bullets: [] }] }],
    resume,
  );
  expect(sections.length).toBe(0);
});

test("guardTailoredResume: empty section removed rather than shown as bare heading", () => {
  const empty = guardTailoredResume(
    [{ type: "certifications", name: "CERTIFICATIONS", lines: ["CISSP"] }],
    "no certs here",
  );
  expect(empty.sections.length).toBe(0);
});
