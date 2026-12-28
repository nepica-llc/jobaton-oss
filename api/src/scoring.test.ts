import { test } from "node:test";
import assert from "node:assert/strict";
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
  assert.equal(reqs.length, 5);
  assert.deepEqual(reqs.map((r) => r.status), ["met", "met", "partial", "missing", "missing"]);
  assert.equal(reqs[2].downgraded, true);
  assert.equal(reqs[2].evidence, "");
  assert.equal(reqs[4].priority, "must");
});

test("keywordCoverage: filters by JD presence, matches whole words, keeps tech symbols", () => {
  const kw = keywordCoverage(["Okta", "SAML", "SCIM", "Azure AD", "Terraform", "Node.js", "C#", "Kubernetes", "Ok"], jd, resume);
  assert.deepEqual(kw.matched, ["Okta", "SAML", "SCIM", "Node.js", "C#"]);
  assert.deepEqual(kw.missing, ["Azure AD", "Terraform"]);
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
  assert.equal(s.breakdown.requirementScore, 56);
  assert.equal(s.breakdown.keywordScore, 71);
  assert.equal(s.score, 60);
  assert.equal(s.verdict, "Needs Work");
});

test("computeAtsScore: empty inputs yield 0", () => {
  assert.equal(computeAtsScore([], { matched: [], missing: [] }).score, 0);
});

test("computeAtsScore: all requirements met = 100", () => {
  const reqs: CheckedRequirement[] = [
    { requirement: "A", priority: "must", status: "met", evidence: "x", downgraded: false },
    { requirement: "B", priority: "must", status: "met", evidence: "x", downgraded: false },
    { requirement: "C", priority: "nice", status: "met", evidence: "x", downgraded: false },
  ];
  const s = computeAtsScore(reqs, { matched: ["a", "b", "c"], missing: [] });
  assert.equal(s.score, 100);
  assert.equal(s.verdict, "Strong Match");
});

test("computeAtsScore: all requirements missing = Weak Match", () => {
  const reqs: CheckedRequirement[] = [
    { requirement: "A", priority: "must", status: "missing", evidence: "", downgraded: false },
    { requirement: "B", priority: "nice", status: "missing", evidence: "", downgraded: false },
  ];
  const s = computeAtsScore(reqs, { matched: [], missing: ["x", "y"] });
  assert.equal(s.score, 0);
  assert.equal(s.verdict, "Weak Match");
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
  assert.equal(s.score, 59);
  assert.equal(s.verdict, "Needs Work");
});

test("computeAtsScore: keyword-only score when no requirements", () => {
  const s = computeAtsScore([], { matched: ["a", "b", "c"], missing: ["d"] });
  assert.equal(s.score, 75);
  assert.equal(s.verdict, "Good Match");
});

test("computeAtsScore: requirement-only score when no keywords", () => {
  const reqs: CheckedRequirement[] = [
    { requirement: "A", priority: "must", status: "met", evidence: "x", downgraded: false },
  ];
  const s = computeAtsScore(reqs, { matched: [], missing: [] });
  assert.equal(s.score, 100);
  assert.equal(s.verdict, "Strong Match");
});

test("computeAtsScore: verdict threshold at 80 boundary", () => {
  // 1 must met (3*1=3), 1 must missing (3*0=0) → reqScore=50 → "Needs Work"
  const below: CheckedRequirement[] = [
    { requirement: "A", priority: "must", status: "met", evidence: "x", downgraded: false },
    { requirement: "B", priority: "must", status: "missing", evidence: "", downgraded: false },
  ];
  assert.equal(computeAtsScore(below, { matched: [], missing: [] }).verdict, "Needs Work");
  // 1 must met → 100 → "Strong Match"
  const at: CheckedRequirement[] = [
    { requirement: "A", priority: "must", status: "met", evidence: "x", downgraded: false },
  ];
  assert.equal(computeAtsScore(at, { matched: [], missing: [] }).verdict, "Strong Match");
});

test("computeAtsScore: verdict threshold at 45 boundary", () => {
  // 1 must partial → score = round(0.45/1 * 100) = 45 → "Needs Work" (>= 45)
  const at45: CheckedRequirement[] = [
    { requirement: "A", priority: "must", status: "partial", evidence: "x", downgraded: false },
  ];
  assert.equal(computeAtsScore(at45, { matched: [], missing: [] }).score, 45);
  assert.equal(computeAtsScore(at45, { matched: [], missing: [] }).verdict, "Needs Work");
});

test("norm: preserves tech symbols", () => {
  assert.equal(norm("C++").trim(), "c++");
  assert.equal(norm("C#").trim(), "c#");
  assert.equal(norm(".NET Framework").trim(), ".net framework");
  assert.equal(norm("Node.js").trim(), "node.js");
});

test("checkRequirements: single-word evidence rejected", () => {
  const reqs = checkRequirements([
    { requirement: "Python", priority: "must", status: "met", evidence: "Python" },
  ], "Python developer");
  assert.equal(reqs[0].status, "partial");
  assert.equal(reqs[0].downgraded, true);
});

test("checkRequirements: caps at 25 requirements", () => {
  const raw = Array.from({ length: 30 }, (_, i) => ({
    requirement: `Req ${i}`, priority: "must", status: "missing", evidence: "",
  }));
  assert.equal(checkRequirements(raw, "").length, 25);
});

test("studyCoverage: maps modules to requirements, reports uncovered", () => {
  const cov = studyCoverage(
    [{ title: "A", requirements: ["okta administration", "Made up"] }, { title: "B" }],
    ["Okta administration", "SCIM provisioning"],
  );
  assert.deepEqual(cov.modules[0].requirements, ["Okta administration"]);
  assert.deepEqual(cov.modules[1].requirements, []);
  assert.deepEqual(cov.uncovered, ["SCIM provisioning"]);
});

test("keywordCoverage: ignores keywords longer than 60 chars", () => {
  const longKw = "A".repeat(61);
  const kw = keywordCoverage([longKw, "Okta"], jd, resume);
  assert.deepEqual(kw.matched, ["Okta"]);
});

test("keywordCoverage: deduplicates keywords", () => {
  const kw = keywordCoverage(["Okta", "okta", "OKTA"], jd, resume);
  assert.deepEqual(kw.matched, ["Okta"]);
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
  assert.equal(s.score, 65);
  assert.equal(s.verdict, "Good Match");
});

test("computeAtsScore: verdict boundary at 64 (just below Good Match)", () => {
  const s = computeAtsScore([], { matched: Array(16).fill("a"), missing: Array(9).fill("b") });
  assert.equal(s.score, 64);
  assert.equal(s.verdict, "Needs Work");
});

test("computeAtsScore: verdict boundary at 44 (just below Needs Work)", () => {
  const s = computeAtsScore([], { matched: Array(11).fill("a"), missing: Array(14).fill("b") });
  assert.equal(s.score, 44);
  assert.equal(s.verdict, "Weak Match");
});

test("computeAtsScore: verdict at score 1 (barely above zero)", () => {
  const s = computeAtsScore([], { matched: ["a"], missing: Array(99).fill("b") });
  assert.equal(s.score, 1);
  assert.equal(s.verdict, "Weak Match");
});

test("computeAtsScore: verdict at score 99", () => {
  const s = computeAtsScore([], { matched: Array(99).fill("a"), missing: ["b"] });
  assert.equal(s.score, 99);
  assert.equal(s.verdict, "Strong Match");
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
  assert.deepEqual(s1, s2);
  assert.deepEqual(s2, s3);
});

test("checkRequirements: 25-requirement cap preserves input order", () => {
  const raw = Array.from({ length: 30 }, (_, i) => ({
    requirement: `Requirement-${String(i).padStart(2, "0")}`,
    priority: i < 15 ? "must" : "nice",
    status: i % 3 === 0 ? "met" : i % 3 === 1 ? "partial" : "missing",
    evidence: i % 3 === 0 ? "some evidence here" : "",
  }));
  const reqs = checkRequirements(raw, "some evidence here and more text");
  assert.equal(reqs.length, 25);
  for (let i = 0; i < 25; i++) {
    assert.equal(reqs[i].requirement, `Requirement-${String(i).padStart(2, "0")}`);
  }
});

test("computeAtsScore: score always between 0 and 100", () => {
  const reqs: CheckedRequirement[] = [
    { requirement: "A", priority: "must", status: "met", evidence: "x", downgraded: false },
  ];
  const s = computeAtsScore(reqs, { matched: Array(40).fill("x"), missing: [] });
  assert.ok(s.score >= 0);
  assert.ok(s.score <= 100);
});
