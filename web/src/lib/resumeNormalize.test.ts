import { describe, test, expect } from "vitest";
import { normalizeResume } from "./resumeImport";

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
    expect(r.fullName).toBe("Jane Smith");
    expect(r.experience).toHaveLength(1);
    expect(r.experience[0].title).toBe("SWE");
    expect(r.skills).toEqual(["TypeScript", "React"]);
    expect(r.certifications[0].name).toBe("AWS SA");
    expect(r.publications).toEqual(["Paper A"]);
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
    expect(r.experience).toHaveLength(1);
    expect(r.experience[0].company).toBe("BigCo");
    expect(r.experience[0].startDate).toBe("2019");
    expect(r.experience[0].endDate).toBe("Present");
    expect(r.experience[0].bullets).toEqual(["Shipped v2"]);
    expect(r.education[0].school).toBe("Stanford");
    expect(r.education[0].field).toBe("AI");
    expect(r.education[0].year).toBe("2019");
    expect(r.skills).toEqual(["Python", "ML"]);
    expect(r.certifications[0].issuer).toBe("Google");
  });

  test("3. legacy resume with minimal fields", () => {
    const legacy = { id: "r3", fullName: "Old User", email: "old@mail.com" };
    const r = normalizeResume(legacy);
    expect(r.fullName).toBe("Old User");
    expect(r.name).toBe("Old User");
    expect(r.experience).toEqual([]);
    expect(r.skills).toEqual([]);
    expect(r.education).toEqual([]);
  });

  test("4. empty resume returns defaults", () => {
    const r = normalizeResume({});
    expect(r.name).toBe("Untitled Resume");
    expect(r.experience).toEqual([]);
    expect(r.skills).toEqual([]);
  });

  test("5. resume with missing optional properties", () => {
    const r = normalizeResume({ id: "r5", name: "Partial", fullName: "A B" });
    expect(r.linkedin).toBe("");
    expect(r.github).toBe("");
    expect(r.certifications).toEqual([]);
    expect(r.projects).toEqual([]);
  });

  test("6. resume with null optional fields", () => {
    const r = normalizeResume({ id: "r6", name: "Nulls", experience: null, skills: null, education: null });
    expect(r.experience).toEqual([]);
    expect(r.skills).toEqual([]);
    expect(r.education).toEqual([]);
  });

  test("7. resume with invalid array types", () => {
    const r = normalizeResume({ id: "r7", name: "Bad", experience: "not-an-array", skills: 42, education: true });
    expect(r.experience).toEqual([]);
    expect(r.skills).toEqual([]);
    expect(r.education).toEqual([]);
  });

  test("8. resume with custom sections", () => {
    const r = normalizeResume({
      id: "r8", name: "Custom", fullName: "Custom User",
      sections: { work: [{ title: "Lead", company: "StartupX", start: "2021", end: "2024", highlights: ["Scaled team"] }] },
    });
    expect(r.experience).toHaveLength(1);
    expect(r.experience[0].company).toBe("StartupX");
  });

  test("9. resume with international characters", () => {
    const r = normalizeResume({ id: "r9", name: "Résumé — José García", fullName: "José García", location: "São Paulo" });
    expect(r.fullName).toBe("José García");
    expect(r.location).toBe("São Paulo");
    expect(r.name).toBe("Résumé — José García");
  });

  test("10. resume with Nepali text", () => {
    const r = normalizeResume({ id: "r10", name: "नेपाली रेज्युमे", fullName: "राम बहादुर", location: "काठमाडौं", skills: ["प्रोग्रामिङ", "डाटा"] });
    expect(r.fullName).toBe("राम बहादुर");
    expect(r.skills).toEqual(["प्रोग्रामिङ", "डाटा"]);
  });

  test("11. resume with multiple employers", () => {
    const exp = Array.from({ length: 5 }, (_, i) => ({ title: `Role ${i}`, company: `Co ${i}`, location: "", startDate: `${2015 + i}`, endDate: `${2016 + i}`, bullets: [`Did thing ${i}`] }));
    const r = normalizeResume({ id: "r11", name: "Multi", experience: exp });
    expect(r.experience).toHaveLength(5);
    expect(r.experience[4].company).toBe("Co 4");
  });

  test("12. resume with multiple degrees", () => {
    const edu = [
      { school: "MIT", degree: "BS", year: "2015" },
      { school: "Stanford", degree: "MS", year: "2017" },
      { school: "Harvard", degree: "PhD", year: "2021" },
    ];
    const r = normalizeResume({ id: "r12", name: "Multi-Edu", education: edu });
    expect(r.education).toHaveLength(3);
  });

  test("13. resume with no professional experience", () => {
    const r = normalizeResume({ id: "r13", name: "Student", fullName: "Fresh Grad", education: [{ school: "State U", degree: "BS", year: "2024" }], skills: ["Java"] });
    expect(r.experience).toEqual([]);
    expect(r.education).toHaveLength(1);
    expect(r.skills).toEqual(["Java"]);
  });

  test("14. resume with very long employment history", () => {
    const exp = Array.from({ length: 30 }, (_, i) => ({ title: `Role ${i}`, company: `Company ${i}`, location: "", startDate: `${1990 + i}`, endDate: `${1991 + i}`, bullets: [] }));
    const r = normalizeResume({ id: "r14", name: "Long", experience: exp });
    expect(r.experience).toHaveLength(30);
  });

  test("15. unsupported malformed API payload", () => {
    const r = normalizeResume(null);
    expect(r.name).toBe("My Resume");
    expect(r.experience).toEqual([]);

    const r2 = normalizeResume("just a string");
    expect(r2.name).toBe("My Resume");

    const r3 = normalizeResume(42);
    expect(r3.experience).toEqual([]);
  });

  test("16. resume from AI provider fixture preserves raw text", () => {
    const r = normalizeResume({ name: "AI Parsed", fullName: "AI User", rawText: "Raw resume content here...", experience: [{ title: "SWE", company: "AI Corp", bullets: ["Used AI"] }] });
    expect(r.rawText).toBe("Raw resume content here...");
    expect(r.experience[0].company).toBe("AI Corp");
  });

  test("17. resume preserves timestamps from storage", () => {
    const r = normalizeResume({ id: "r17", name: "Timestamps", created_at: "2024-01-01T00:00:00Z", updated_at: "2024-06-15T12:00:00Z" });
    expect((r as any).created_at).toBe("2024-01-01T00:00:00Z");
    expect((r as any).updated_at).toBe("2024-06-15T12:00:00Z");
  });

  test("18. resume under different profile preserves id", () => {
    const r = normalizeResume({ id: "profile-b-resume-1", name: "Profile B Resume", fullName: "User B" });
    expect(r.id).toBe("profile-b-resume-1");
    expect(r.fullName).toBe("User B");
  });

  test("string certifications normalize to objects", () => {
    const r = normalizeResume({ certifications: ["AWS SA Pro", "GCP Associate"] });
    expect(r.certifications).toEqual([
      { name: "AWS SA Pro", issuer: "", year: "" },
      { name: "GCP Associate", issuer: "", year: "" },
    ]);
  });

  test("comma-separated skills string splits correctly", () => {
    const r = normalizeResume({ skills: "Python, Java, TypeScript" });
    expect(r.skills).toEqual(["Python", "Java", "TypeScript"]);
  });
});
