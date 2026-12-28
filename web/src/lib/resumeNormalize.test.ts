import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { normalizeResume } from "./resumeImport.js";

describe("normalizeResume", () => {
  test("1. valid flat resume passes through", () => {
    const flat = {
      id: "r1", name: "My Resume", fullName: "Jane Smith", email: "jane@example.com",
      phone: "555-0100", location: "NYC", summary: "Engineer",
      experience: [{ title: "SWE", company: "Acme", location: "NY", startDate: "2020", endDate: "2023", bullets: ["Built APIs"] }],
      education: [{ school: "MIT", degree: "BS", field: "CS", year: "2020", gpa: "3.9", honors: "Cum Laude" }],
      skills: ["TypeScript", "React"],
      certifications: [{ name: "AWS SA", issuer: "Amazon", year: "2022" }],
      projects: [{ name: "Proj", description: "A project", technologies: "Node" }],
      languages: [{ language: "English", proficiency: "Native" }],
      volunteer: [{ role: "Mentor", organization: "Code.org", description: "Taught kids" }],
      publications: ["Paper A"], awards: ["Dean's List"],
    };
    const r = normalizeResume(flat);
    assert.equal(r.fullName, "Jane Smith");
    assert.equal(r.experience.length, 1);
    assert.equal(r.experience[0].title, "SWE");
    assert.deepEqual(r.skills, ["TypeScript", "React"]);
    assert.equal(r.certifications[0].name, "AWS SA");
    assert.deepEqual(r.publications, ["Paper A"]);
  });

  test("2. sections-based resume normalizes to flat", () => {
    const sectioned = {
      id: "r2", name: "Sections Resume", fullName: "John Doe", email: "john@test.com",
      phone: "", location: "", summary: "",
      sections: {
        experience: [{ title: "Dev", company: "BigCo", location: "SF", start: "2019", end: "Present", highlights: ["Shipped v2"] }],
        education: [{ institution: "Stanford", degree: "MS", area: "AI", graduation_year: "2019" }],
        skills: ["Python", "ML"],
        certificates: [{ name: "GCP", organization: "Google", date: "2021" }],
      },
    };
    const r = normalizeResume(sectioned);
    assert.equal(r.experience.length, 1);
    assert.equal(r.experience[0].company, "BigCo");
    assert.equal(r.experience[0].startDate, "2019");
    assert.equal(r.experience[0].endDate, "Present");
    assert.deepEqual(r.experience[0].bullets, ["Shipped v2"]);
    assert.equal(r.education[0].school, "Stanford");
    assert.equal(r.education[0].field, "AI");
    assert.equal(r.education[0].year, "2019");
    assert.deepEqual(r.skills, ["Python", "ML"]);
    assert.equal(r.certifications[0].issuer, "Google");
  });

  test("3. legacy resume with minimal fields", () => {
    const legacy = { id: "r3", fullName: "Old User", email: "old@mail.com" };
    const r = normalizeResume(legacy);
    assert.equal(r.fullName, "Old User");
    assert.equal(r.name, "Old User");
    assert.deepEqual(r.experience, []);
    assert.deepEqual(r.skills, []);
    assert.deepEqual(r.education, []);
  });

  test("4. empty resume returns defaults", () => {
    const r = normalizeResume({});
    assert.equal(r.name, "Untitled Resume");
    assert.deepEqual(r.experience, []);
    assert.deepEqual(r.skills, []);
  });

  test("5. resume with missing optional properties", () => {
    const r = normalizeResume({ id: "r5", name: "Partial", fullName: "A B" });
    assert.equal(r.linkedin, "");
    assert.equal(r.github, "");
    assert.deepEqual(r.certifications, []);
    assert.deepEqual(r.projects, []);
  });

  test("6. resume with null optional fields", () => {
    const r = normalizeResume({ id: "r6", name: "Nulls", experience: null, skills: null, education: null });
    assert.deepEqual(r.experience, []);
    assert.deepEqual(r.skills, []);
    assert.deepEqual(r.education, []);
  });

  test("7. resume with invalid array types", () => {
    const r = normalizeResume({ id: "r7", name: "Bad", experience: "not-an-array", skills: 42, education: true });
    assert.deepEqual(r.experience, []);
    assert.deepEqual(r.skills, []);
    assert.deepEqual(r.education, []);
  });

  test("8. resume with custom sections", () => {
    const r = normalizeResume({
      id: "r8", name: "Custom", fullName: "Custom User",
      sections: { work: [{ title: "Lead", company: "StartupX", start: "2021", end: "2024", highlights: ["Scaled team"] }] },
    });
    assert.equal(r.experience.length, 1);
    assert.equal(r.experience[0].company, "StartupX");
  });

  test("9. resume with international characters", () => {
    const r = normalizeResume({ id: "r9", name: "Résumé — José García", fullName: "José García", location: "São Paulo" });
    assert.equal(r.fullName, "José García");
    assert.equal(r.location, "São Paulo");
    assert.equal(r.name, "Résumé — José García");
  });

  test("10. resume with Nepali text", () => {
    const r = normalizeResume({ id: "r10", name: "नेपाली रेज्युमे", fullName: "राम बहादुर", location: "काठमाडौं", skills: ["प्रोग्रामिङ", "डाटा"] });
    assert.equal(r.fullName, "राम बहादुर");
    assert.deepEqual(r.skills, ["प्रोग्रामिङ", "डाटा"]);
  });

  test("11. resume with multiple employers", () => {
    const exp = Array.from({ length: 5 }, (_, i) => ({ title: `Role ${i}`, company: `Co ${i}`, location: "", startDate: `${2015 + i}`, endDate: `${2016 + i}`, bullets: [`Did thing ${i}`] }));
    const r = normalizeResume({ id: "r11", name: "Multi", experience: exp });
    assert.equal(r.experience.length, 5);
    assert.equal(r.experience[4].company, "Co 4");
  });

  test("12. resume with multiple degrees", () => {
    const edu = [
      { school: "MIT", degree: "BS", year: "2015" },
      { school: "Stanford", degree: "MS", year: "2017" },
      { school: "Harvard", degree: "PhD", year: "2021" },
    ];
    const r = normalizeResume({ id: "r12", name: "Multi-Edu", education: edu });
    assert.equal(r.education.length, 3);
  });

  test("13. resume with no professional experience", () => {
    const r = normalizeResume({ id: "r13", name: "Student", fullName: "Fresh Grad", education: [{ school: "State U", degree: "BS", year: "2024" }], skills: ["Java"] });
    assert.deepEqual(r.experience, []);
    assert.equal(r.education.length, 1);
    assert.deepEqual(r.skills, ["Java"]);
  });

  test("14. resume with very long employment history", () => {
    const exp = Array.from({ length: 30 }, (_, i) => ({ title: `Role ${i}`, company: `Company ${i}`, location: "", startDate: `${1990 + i}`, endDate: `${1991 + i}`, bullets: [] }));
    const r = normalizeResume({ id: "r14", name: "Long", experience: exp });
    assert.equal(r.experience.length, 30);
  });

  test("15. unsupported malformed API payload", () => {
    const r = normalizeResume(null);
    assert.equal(r.name, "My Resume");
    assert.deepEqual(r.experience, []);

    const r2 = normalizeResume("just a string");
    assert.equal(r2.name, "My Resume");

    const r3 = normalizeResume(42);
    assert.deepEqual(r3.experience, []);
  });

  test("16. resume from AI provider fixture preserves raw text", () => {
    const r = normalizeResume({ name: "AI Parsed", fullName: "AI User", rawText: "Raw resume content here...", experience: [{ title: "SWE", company: "AI Corp", bullets: ["Used AI"] }] });
    assert.equal(r.rawText, "Raw resume content here...");
    assert.equal(r.experience[0].company, "AI Corp");
  });

  test("17. resume preserves timestamps from storage", () => {
    const r = normalizeResume({ id: "r17", name: "Timestamps", created_at: "2024-01-01T00:00:00Z", updated_at: "2024-06-15T12:00:00Z" });
    assert.equal((r as any).created_at, "2024-01-01T00:00:00Z");
    assert.equal((r as any).updated_at, "2024-06-15T12:00:00Z");
  });

  test("18. resume under different profile preserves id", () => {
    const r = normalizeResume({ id: "profile-b-resume-1", name: "Profile B Resume", fullName: "User B" });
    assert.equal(r.id, "profile-b-resume-1");
    assert.equal(r.fullName, "User B");
  });

  test("string certifications normalize to objects", () => {
    const r = normalizeResume({ certifications: ["AWS SA Pro", "GCP Associate"] });
    assert.deepEqual(r.certifications, [
      { name: "AWS SA Pro", issuer: "", year: "" },
      { name: "GCP Associate", issuer: "", year: "" },
    ]);
  });

  test("comma-separated skills string splits correctly", () => {
    const r = normalizeResume({ skills: "Python, Java, TypeScript" });
    assert.deepEqual(r.skills, ["Python", "Java", "TypeScript"]);
  });
});
