import { test, expect } from "vitest";
import { checkRequirements, keywordCoverage, computeAtsScore, studyCoverage, norm, type CheckedRequirement, type Priority, type ReqStatus } from "./scoring.js";

const resume = `Jane Doe. IAM Engineer at Initrode 2019-present.
Administered Okta for 3,000 users and built SCIM provisioning to Workday.
Skills: Okta, SAML, Python, Node.js, C#`;
const jd = `We need 5+ years with Okta and SAML. SCIM provisioning required. Experience with Azure AD and Terraform is a plus. Node.js or C# helpful.`;

test("checkRequirements: verifies evidence, deduplicates, normalises priority", () => {
  const reqs = checkRequirements([
    { requirement: "Okta administration", priority: "must", status: "met", evidence: "Administered Okta for 3,000 users" },
    { requirement: "SCIM provisioning", priority: "must", status: "met", evidence: "built SCIM provisioning to Workday" },
    { requirement: "Azure AD", priority: "nice", status: "met", evidence: "Managed Azure AD tenants" }, // invented evidence
    { requirement: "Terraform", priority: "nice", status: "partial", evidence: "" },
    { requirement: "okta administration", priority: "must", status: "met", evidence: "x" }, // duplicate
    { requirement: "5+ years IAM", priority: "bogus", status: "weird" },
  ], resume);
  expect(reqs.length).toBe(5);
  expect(reqs.map((r) => r.status)).toEqual(["met", "met", "partial", "missing", "missing"]);
  expect(reqs[2].downgraded).toBe(true);
  expect(reqs[2].evidence).toBe("");
  expect(reqs[4].priority).toBe("must");
});

test("keywordCoverage: filters by JD presence, matches whole words, keeps tech symbols", () => {
  const kw = keywordCoverage(["Okta", "SAML", "SCIM", "Azure AD", "Terraform", "Node.js", "C#", "Kubernetes", "Ok"], jd, resume);
  expect(kw.matched).toEqual(["Okta", "SAML", "SCIM", "Node.js", "C#"]);
  expect(kw.missing).toEqual(["Azure AD", "Terraform"]);
});

test("computeAtsScore: correct with must=3, nice=1.5, partial=0.45", () => {
  // After checkRequirements: Okta(must,met), SCIM(must,met), AzureAD(nice,partial), Terraform(nice,missing), 5+yrs(must,missing)
  // got = 3*1 + 3*1 + 1.5*0.45 + 1.5*0 + 3*0 = 6.675
  // max = 3 + 3 + 1.5 + 1.5 + 3 = 12
  // requirementScore = round(6.675/12 * 100) = round(55.625) = 56
  // keywordScore = round(5/7 * 100) = round(71.43) = 71
  // score = round(56*0.75 + 71*0.25) = round(59.75) = 60
  const reqs = checkRequirements([
    { requirement: "Okta administration", priority: "must", status: "met", evidence: "Administered Okta for 3,000 users" },
    { requirement: "SCIM provisioning", priority: "must", status: "met", evidence: "built SCIM provisioning to Workday" },
    { requirement: "Azure AD", priority: "nice", status: "met", evidence: "Managed Azure AD tenants" },
    { requirement: "Terraform", priority: "nice", status: "partial", evidence: "" },
    { requirement: "okta administration", priority: "must", status: "met", evidence: "x" },
    { requirement: "5+ years IAM", priority: "bogus", status: "weird" },
  ], resume);
  const kw = keywordCoverage(["Okta", "SAML", "SCIM", "Azure AD", "Terraform", "Node.js", "C#", "Kubernetes", "Ok"], jd, resume);
  const s = computeAtsScore(reqs, kw);
  expect(s.breakdown.requirementScore).toBe(56);
  expect(s.breakdown.keywordScore).toBe(71);
  expect(s.score).toBe(60);
  expect(s.verdict).toBe("Needs Work");
});

test("computeAtsScore: empty inputs yield 0", () => {
  expect(computeAtsScore([], { matched: [], missing: [] }).score).toBe(0);
});

test("computeAtsScore: all requirements met = 100", () => {
  const reqs: CheckedRequirement[] = [
    { requirement: "A", priority: "must", status: "met", evidence: "x", downgraded: false },
    { requirement: "B", priority: "must", status: "met", evidence: "x", downgraded: false },
    { requirement: "C", priority: "nice", status: "met", evidence: "x", downgraded: false },
  ];
  const s = computeAtsScore(reqs, { matched: ["a", "b", "c"], missing: [] });
  expect(s.score).toBe(100);
  expect(s.verdict).toBe("Strong Match");
});

test("computeAtsScore: all requirements missing = Weak Match", () => {
  const reqs: CheckedRequirement[] = [
    { requirement: "A", priority: "must", status: "missing", evidence: "", downgraded: false },
    { requirement: "B", priority: "nice", status: "missing", evidence: "", downgraded: false },
  ];
  const s = computeAtsScore(reqs, { matched: [], missing: ["x", "y"] });
  expect(s.score).toBe(0);
  expect(s.verdict).toBe("Weak Match");
});

test("computeAtsScore: mixed weights with partial credit", () => {
  // 3 must all partial, 2 nice all met
  // got = 3*3*0.45 + 2*1.5*1.0 = 4.05 + 3.0 = 7.05
  // max = 9 + 3 = 12
  // reqScore = round(7.05/12 * 100) = round(58.75) = 59
  const reqs: CheckedRequirement[] = [
    { requirement: "A", priority: "must", status: "partial", evidence: "x", downgraded: false },
    { requirement: "B", priority: "must", status: "partial", evidence: "x", downgraded: false },
    { requirement: "C", priority: "must", status: "partial", evidence: "x", downgraded: false },
    { requirement: "D", priority: "nice", status: "met", evidence: "x", downgraded: false },
    { requirement: "E", priority: "nice", status: "met", evidence: "x", downgraded: false },
  ];
  const s = computeAtsScore(reqs, { matched: [], missing: [] });
  expect(s.score).toBe(59);
  expect(s.verdict).toBe("Needs Work");
});

test("computeAtsScore: keyword-only score when no requirements", () => {
  const s = computeAtsScore([], { matched: ["a", "b", "c"], missing: ["d"] });
  expect(s.score).toBe(75);
  expect(s.verdict).toBe("Good Match");
});

test("computeAtsScore: requirement-only score when no keywords", () => {
  const reqs: CheckedRequirement[] = [
    { requirement: "A", priority: "must", status: "met", evidence: "x", downgraded: false },
  ];
  const s = computeAtsScore(reqs, { matched: [], missing: [] });
  expect(s.score).toBe(100);
  expect(s.verdict).toBe("Strong Match");
});

test("computeAtsScore: verdict threshold at 80 boundary", () => {
  // 1 must met (3*1=3), 1 must missing (3*0=0) → reqScore=50 → "Needs Work"
  const below: CheckedRequirement[] = [
    { requirement: "A", priority: "must", status: "met", evidence: "x", downgraded: false },
    { requirement: "B", priority: "must", status: "missing", evidence: "", downgraded: false },
  ];
  expect(computeAtsScore(below, { matched: [], missing: [] }).verdict).toBe("Needs Work");
  // 1 must met → 100 → "Strong Match"
  const at: CheckedRequirement[] = [
    { requirement: "A", priority: "must", status: "met", evidence: "x", downgraded: false },
  ];
  expect(computeAtsScore(at, { matched: [], missing: [] }).verdict).toBe("Strong Match");
});

test("computeAtsScore: verdict threshold at 45 boundary", () => {
  // 1 must partial → score = round(0.45/1 * 100) = 45 → "Needs Work" (>= 45)
  const at45: CheckedRequirement[] = [
    { requirement: "A", priority: "must", status: "partial", evidence: "x", downgraded: false },
  ];
  expect(computeAtsScore(at45, { matched: [], missing: [] }).score).toBe(45);
  expect(computeAtsScore(at45, { matched: [], missing: [] }).verdict).toBe("Needs Work");
});

test("norm: preserves tech symbols", () => {
  expect(norm("C++").trim()).toBe("c++");
  expect(norm("C#").trim()).toBe("c#");
  expect(norm(".NET Framework").trim()).toBe(".net framework");
  expect(norm("Node.js").trim()).toBe("node.js");
});

test("checkRequirements: single-word evidence rejected", () => {
  const reqs = checkRequirements([
    { requirement: "Python", priority: "must", status: "met", evidence: "Python" },
  ], "Python developer");
  expect(reqs[0].status).toBe("partial");
  expect(reqs[0].downgraded).toBe(true);
});

test("checkRequirements: caps at 25 requirements", () => {
  const raw = Array.from({ length: 30 }, (_, i) => ({
    requirement: `Req ${i}`, priority: "must", status: "missing", evidence: "",
  }));
  expect(checkRequirements(raw, "").length).toBe(25);
});

test("studyCoverage: maps modules to requirements, reports uncovered", () => {
  const cov = studyCoverage(
    [{ title: "A", requirements: ["okta administration", "Made up"] }, { title: "B" }],
    ["Okta administration", "SCIM provisioning"],
  );
  expect(cov.modules[0].requirements).toEqual(["Okta administration"]);
  expect(cov.modules[1].requirements).toEqual([]);
  expect(cov.uncovered).toEqual(["SCIM provisioning"]);
});

test("keywordCoverage: ignores keywords longer than 60 chars", () => {
  const longKw = "A".repeat(61);
  const kw = keywordCoverage([longKw, "Okta"], jd, resume);
  expect(kw.matched).toEqual(["Okta"]);
});

test("keywordCoverage: deduplicates keywords", () => {
  const kw = keywordCoverage(["Okta", "okta", "OKTA"], jd, resume);
  expect(kw.matched).toEqual(["Okta"]);
});

test("computeAtsScore: verdict boundary at 65 (Good Match threshold)", () => {
  // Need score = 65 exactly: 1 must met (3), 1 nice partial (1.5*0.45=0.675)
  // reqScore = round((3.675/4.5)*100) = round(81.67) = 82
  // kwScore: 1 matched, 1 missing → 50
  // combined = round(82*0.75 + 50*0.25) = round(74) = 74 → "Good Match"
  // For exactly 65: direct reqs with specific ratios
  // Simpler: 13 met out of 20 must = reqScore 65. No kw → score 65.
  const reqs: CheckedRequirement[] = Array.from({ length: 20 }, (_, i) => ({
    requirement: `R${i}`, priority: "must" as Priority, status: (i < 13 ? "met" : "missing") as ReqStatus,
    evidence: i < 13 ? "x" : "", downgraded: false,
  }));
  const s = computeAtsScore(reqs, { matched: [], missing: [] });
  expect(s.score).toBe(65);
  expect(s.verdict).toBe("Good Match");
});

test("computeAtsScore: verdict boundary at 64 (just below Good Match)", () => {
  // With keywords only: 16 matched, 9 missing = round(16/25*100) = 64
  const s = computeAtsScore([], { matched: Array(16).fill("a"), missing: Array(9).fill("b") });
  expect(s.score).toBe(64);
  expect(s.verdict).toBe("Needs Work");
});

test("computeAtsScore: verdict boundary at 44 (just below Needs Work)", () => {
  // Keywords only: 11 matched, 14 missing = round(11/25*100) = 44
  const s = computeAtsScore([], { matched: Array(11).fill("a"), missing: Array(14).fill("b") });
  expect(s.score).toBe(44);
  expect(s.verdict).toBe("Weak Match");
});

test("computeAtsScore: verdict at score 1 (barely above zero)", () => {
  // Keywords only: 1 matched, 99 missing = round(1/100*100) = 1
  const s = computeAtsScore([], { matched: ["a"], missing: Array(99).fill("b") });
  expect(s.score).toBe(1);
  expect(s.verdict).toBe("Weak Match");
});

test("computeAtsScore: verdict at score 99", () => {
  // Keywords only: 99 matched, 1 missing = round(99/100*100) = 99
  const s = computeAtsScore([], { matched: Array(99).fill("a"), missing: ["b"] });
  expect(s.score).toBe(99);
  expect(s.verdict).toBe("Strong Match");
});

test("computeAtsScore: deterministic — same input same output", () => {
  const reqs: CheckedRequirement[] = [
    { requirement: "A", priority: "must", status: "met", evidence: "x", downgraded: false },
    { requirement: "B", priority: "nice", status: "partial", evidence: "x", downgraded: false },
    { requirement: "C", priority: "must", status: "missing", evidence: "", downgraded: false },
  ];
  const kw = { matched: ["x", "y"], missing: ["z"] };
  const s1 = computeAtsScore(reqs, kw);
  const s2 = computeAtsScore(reqs, kw);
  const s3 = computeAtsScore(reqs, kw);
  expect(s1).toEqual(s2);
  expect(s2).toEqual(s3);
});

test("checkRequirements: 25-requirement cap preserves input order", () => {
  const raw = Array.from({ length: 30 }, (_, i) => ({
    requirement: `Requirement-${String(i).padStart(2, "0")}`,
    priority: i < 15 ? "must" : "nice",
    status: i % 3 === 0 ? "met" : i % 3 === 1 ? "partial" : "missing",
    evidence: i % 3 === 0 ? "some evidence here" : "",
  }));
  const reqs = checkRequirements(raw, "some evidence here and more text");
  expect(reqs.length).toBe(25);
  for (let i = 0; i < 25; i++) {
    expect(reqs[i].requirement).toBe(`Requirement-${String(i).padStart(2, "0")}`);
  }
});

test("computeAtsScore: score always between 0 and 100", () => {
  const reqs: CheckedRequirement[] = [
    { requirement: "A", priority: "must", status: "met", evidence: "x", downgraded: false },
  ];
  const s = computeAtsScore(reqs, { matched: Array(40).fill("x"), missing: [] });
  expect(s.score).toBeGreaterThanOrEqual(0);
  expect(s.score).toBeLessThanOrEqual(100);
});
