import express from "express";
import cors from "cors";
import path from "node:path";
import fs from "node:fs";
import { readCollection, upsert, remove, getSettings, saveSettings, getById, getProfile, saveProfile, getJobsByStatus, listProfiles, profileExists, createProfile, renameProfile, resetProfile, deleteProfile, enqueueLessonTask, nextLessonTask, completeLessonTask, failLessonTask, getLessonQueueStatus, clearLessonFailures, recoverStaleTasks, deleteLessonTasks } from "./storage.js";
import OpenAI from "openai";
import { guardTailoredResume } from "./resumeGuard.js";
import { ATS_METHOD, MIN_JOB_DESCRIPTION, MIN_RESUME, checkRequirements, keywordCoverage, computeAtsScore, studyCoverage } from "./scoring.js";
import { v4 as uuid } from "uuid";
import { Document, Packer, Paragraph, TextRun } from "docx";

function safeErrorMessage(err: any): string {
  const raw = typeof err?.message === "string" ? err.message : "Unknown error";
  if (err?.status === 401 || /invalid.*key|auth|unauthorized|api.key/i.test(raw)) return "Invalid API key. Check your credentials in Settings.";
  if (err?.status === 429 || /rate.limit|too.many.requests/i.test(raw)) return "Rate limited by your AI provider. Wait a moment and try again.";
  if (err?.status === 402 || /insufficient.*funds|quota|credits|billing/i.test(raw)) return "Insufficient credits with your AI provider. Check your account balance.";
  if (/ECONNREFUSED|ENOTFOUND|ETIMEDOUT|timeout|network/i.test(raw)) return "Could not reach the AI provider. Check your connection and try again.";
  if (/model.*not.*found|does not exist|unsupported.*model/i.test(raw)) return "The configured AI model is not available. Check the model name in Settings.";
  if (/JSON|parse|Unexpected token/i.test(raw)) return "Received an invalid response from the AI provider. Try again.";
  if (/sk-|key-|Bearer|\/home\/|\/Users\/|[A-Z]:\\|OPENAI|ANTHROPIC/i.test(raw)) return "An error occurred while communicating with the AI provider.";
  if (raw.length > 200) return raw.slice(0, 150).replace(/\s\S*$/, "") + "…";
  return raw;
}

const app = express();
const PORT = Number(process.env.API_PORT) || 3001;
const DEG_CERT_RE = /\b(degree|bachelor|master|phd|b\.?s\.?|m\.?s\.?|mba|certif|license|cpa|cfa|pmp|cissp|diploma)\b/i;
// Localhost by default; the Docker image sets HOST=0.0.0.0 and compose publishes on 127.0.0.1 only.
const HOST = process.env.HOST || "127.0.0.1";

// ---------------------------------------------------------------------------
// Local folder sync: export tracker CSV and docx files to a user-chosen folder
// ---------------------------------------------------------------------------
const safeDirName = (s: string) => s.replace(/[\\/:*?"<>|]+/g, "").replace(/\s+/g, " ").trim().slice(0, 80) || "Untitled";

function csvEscape(val: string): string {
  let s = val;
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  if (/[,"\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

async function textToDocx(text: string): Promise<Buffer> {
  const children = text.split("\n").map(line => {
    const t = line.trim();
    if (!t) return new Paragraph({ children: [] });
    if (/^[-•]\s/.test(t)) return new Paragraph({ bullet: { level: 0 }, children: [new TextRun(t.replace(/^[-•]\s*/, ""))] });
    if (/^[A-Z][A-Z\s&/,]{3,}$/.test(t)) return new Paragraph({ spacing: { before: 200, after: 80 }, children: [new TextRun({ text: t, bold: true, size: 22 })] });
    return new Paragraph({ children: [new TextRun(t)] });
  });
  return Packer.toBuffer(new Document({ sections: [{ children }] })) as Promise<Buffer>;
}

async function syncJobFiles(folder: string, job: any): Promise<void> {
  if (!job?.title || !job?.company) return;
  const dir = path.join(folder, safeDirName(`${job.company} - ${job.title}`));
  fs.mkdirSync(dir, { recursive: true });
  const p = job.prep_data || {};
  if (p.tailor?.tailored_resume) {
    fs.writeFileSync(path.join(dir, "Tailored Resume.docx"), await textToDocx(p.tailor.tailored_resume));
  }
  if (typeof p.cover_letter === "string" && p.cover_letter) {
    fs.writeFileSync(path.join(dir, "Cover Letter.docx"), await textToDocx(p.cover_letter));
  }
}

async function syncAll(folder: string, profileId: string): Promise<{ jobs: number; resumes: number; coverLetters: number }> {
  fs.mkdirSync(folder, { recursive: true });
  const jobs = getJobsByStatus(profileId);
  // CSV tracker
  const header = ["Title", "Company", "Location", "Status", "ATS Score", "Resume Tailored", "Cover Letter", "Study Guide", "Interview Prep", "URL", "Date Added", "Last Updated"].map(csvEscape).join(",");
  const rows = jobs.map(j => {
    const p = j.prep_data || {};
    const score = p.ats?.score ?? "";
    const yn = (v: any) => v ? "Yes" : "No";
    return [j.title || "", j.company || "", j.location || "", j.status || "", String(score), yn(p.tailor), yn(p.cover_letter), yn(p.study_guide), yn(p.interview), j.url || "", j.created_at || "", j.updated_at || ""].map(csvEscape).join(",");
  });
  fs.writeFileSync(path.join(folder, "Job Tracker.csv"), [header, ...rows].join("\n"), "utf-8");
  // Docx files
  let resumes = 0, coverLetters = 0;
  for (const job of jobs) {
    const p = job.prep_data || {};
    if (p.tailor?.tailored_resume || (typeof p.cover_letter === "string" && p.cover_letter)) {
      await syncJobFiles(folder, job);
      if (p.tailor?.tailored_resume) resumes++;
      if (p.cover_letter) coverLetters++;
    }
  }
  return { jobs: jobs.length, resumes, coverLetters };
}

// UI is served same-origin (Vite proxy in dev, static in Docker), so cross-origin is off unless CORS_ORIGIN is set.
app.use(cors({ origin: process.env.CORS_ORIGIN?.split(",") ?? false }));
app.use(express.json({ limit: "10mb" }));
app.use((_req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  next();
});

// ---------------------------------------------------------------------------
// Active profile: the web app sends X-Profile-Id; data routes are scoped to it.
// ---------------------------------------------------------------------------
app.use("/api", (req, res, next) => {
  const pid = req.header("x-profile-id") || "default";
  // Profile list, settings and health don't depend on the profile, so a stale id must not block them.
  if (!profileExists(pid) && !/^\/(profiles|settings|health)/.test(req.path)) return res.status(404).json({ ok: false, error: "Profile not found" });
  res.locals.pid = pid;
  next();
});
const pid = (res: express.Response): string => res.locals.pid;

// ---------------------------------------------------------------------------
// Profiles (list, create, rename, delete)
// ---------------------------------------------------------------------------
app.get("/api/profiles", (_req, res) => {
  res.json({ ok: true, data: listProfiles() });
});

app.post("/api/profiles", (req, res) => {
  const name = String(req.body?.name || "").trim().slice(0, 60);
  if (!name) return res.status(400).json({ ok: false, error: "Profile name is required" });
  res.json({ ok: true, data: createProfile(uuid(), name) });
});

app.put("/api/profiles/:id", (req, res) => {
  const name = String(req.body?.name || "").trim().slice(0, 60);
  if (!name) return res.status(400).json({ ok: false, error: "Profile name is required" });
  if (!renameProfile(req.params.id, name)) return res.status(404).json({ ok: false, error: "Profile not found" });
  res.json({ ok: true, data: { id: req.params.id, name } });
});

app.post("/api/profiles/:id/reset", (req, res) => {
  if (!profileExists(req.params.id)) return res.status(404).json({ ok: false, error: "Profile not found" });
  resetProfile(req.params.id);
  res.json({ ok: true });
});

app.delete("/api/profiles/:id", (req, res) => {
  if (req.params.id === "default") return res.status(400).json({ ok: false, error: "The default profile cannot be deleted" });
  deleteProfile(req.params.id);
  res.json({ ok: true });
});

// ---------------------------------------------------------------------------
// Health
// ---------------------------------------------------------------------------
app.get("/api/health", (_req, res) => {
  res.json({ ok: true, version: "1.0.0", ai: !!getAIClient() });
});

// ---------------------------------------------------------------------------
// Settings (API key, preferences)
// ---------------------------------------------------------------------------
app.get("/api/settings", (_req, res) => {
  const settings = getSettings();
  // Mask all provider API keys
  const keyFields = ["openai_key", "anthropic_key", "google_key", "mistral_key"];
  for (const field of keyFields) {
    if (settings[field]) {
      settings[`${field}_masked`] = settings[field].slice(0, 7) + "..." + settings[field].slice(-4);
      delete settings[field];
    }
  }
  res.json({ ok: true, data: settings });
});

app.post("/api/settings", (req, res) => {
  saveSettings(req.body);
  res.json({ ok: true });
});

// ---------------------------------------------------------------------------
// Resumes CRUD
// ---------------------------------------------------------------------------
app.get("/api/resumes", (_req, res) => {
  res.json({ ok: true, data: readCollection("resumes", pid(res)) });
});

app.get("/api/resumes/:id", (req, res) => {
  const item = getById("resumes", req.params.id, pid(res));
  if (!item) return res.status(404).json({ ok: false, error: "Not found" });
  res.json({ ok: true, data: item });
});

app.post("/api/resumes", (req, res) => {
  const resume = { id: uuid(), ...req.body };
  upsert("resumes", resume, pid(res));
  res.json({ ok: true, data: resume });
});

app.put("/api/resumes/:id", (req, res) => {
  const resume = { ...req.body, id: req.params.id };
  upsert("resumes", resume, pid(res));
  res.json({ ok: true, data: resume });
});

app.delete("/api/resumes/:id", (req, res) => {
  remove("resumes", req.params.id, pid(res));
  res.json({ ok: true });
});

// ---------------------------------------------------------------------------
// Cover Letters CRUD
// ---------------------------------------------------------------------------
app.get("/api/cover-letters", (_req, res) => {
  res.json({ ok: true, data: readCollection("cover_letters", pid(res)) });
});

app.post("/api/cover-letters", (req, res) => {
  const cl = { id: uuid(), ...req.body };
  upsert("cover_letters", cl, pid(res));
  res.json({ ok: true, data: cl });
});

app.delete("/api/cover-letters/:id", (req, res) => {
  remove("cover_letters", req.params.id, pid(res));
  res.json({ ok: true });
});

// ---------------------------------------------------------------------------
// Profile
// ---------------------------------------------------------------------------
app.get("/api/profile", (_req, res) => {
  const profile = getProfile(pid(res));
  res.json({ ok: true, data: profile });
});

app.put("/api/profile", (req, res) => {
  const saved = saveProfile(req.body, pid(res));
  res.json({ ok: true, data: saved });
});

// ---------------------------------------------------------------------------
// Jobs CRUD
// ---------------------------------------------------------------------------
app.get("/api/jobs", (req, res) => {
  const status = req.query.status as string | undefined;
  res.json({ ok: true, data: getJobsByStatus(pid(res), status) });
});

app.get("/api/jobs/:id", (req, res) => {
  const item = getById("jobs", req.params.id, pid(res));
  if (!item) return res.status(404).json({ ok: false, error: "Not found" });
  res.json({ ok: true, data: item });
});

app.post("/api/jobs", (req, res) => {
  const job = { id: uuid(), status: "saved", ...req.body };
  upsert("jobs", job, pid(res));
  res.json({ ok: true, data: job });
});

app.put("/api/jobs/:id", (req, res) => {
  const job = { ...req.body, id: req.params.id };
  const p = pid(res);
  keepServerLessons(job, getById("jobs", req.params.id, p));
  upsert("jobs", job, p);
  res.json({ ok: true, data: job });
  // Auto-sync files to local folder if configured
  const sf = getSettings().sync_folder;
  if (sf && (job.prep_data?.tailor || job.prep_data?.cover_letter)) {
    syncJobFiles(sf, job).then(() => syncAll(sf, p)).catch(() => {});
  }
});

// Lessons are written by the server in the background (see runLessonQueue). A save from a browser
// that has not picked them up yet would otherwise send them back empty.
function keepServerLessons(incoming: any, stored: any) {
  const inMods = incoming?.prep_data?.study_guide?.training;
  const oldMods = stored?.prep_data?.study_guide?.training;
  if (!Array.isArray(inMods) || !Array.isArray(oldMods)) return;
  inMods.forEach((m: any, mi: number) => m?.lessons?.forEach((l: any, li: number) => {
    const old = oldMods[mi]?.lessons?.[li];
    if (oldMods[mi]?.title === m.title && old?.title === l?.title && old.sections?.length && !l.sections?.length) {
      Object.assign(l, { sections: old.sections, keyPoints: old.keyPoints, practicePrompt: old.practicePrompt, quiz: old.quiz });
    }
  }));
}

app.delete("/api/jobs/:id", (req, res) => {
  deleteLessonTasks(req.params.id);
  remove("jobs", req.params.id, pid(res));
  res.json({ ok: true });
});

// ---------------------------------------------------------------------------
// AI helper - resolve API key + provider from settings
// ---------------------------------------------------------------------------
// The UI never shows em dashes, so strip them from AI output too.
const DASH = String.fromCharCode(0x2014);
const noDash = (s: string) => s.split(` ${DASH} `).join(", ").split(DASH).join("-");

function getAIClient(bodyKey?: string): { client: OpenAI; model: string } | null {
  const settings = getSettings();
  const provider = settings.active_provider || "openai";
  let key: string | undefined;
  let baseURL: string | undefined;
  let defaultModel = "gpt-4o-mini";

  switch (provider) {
    case "anthropic":
      key = bodyKey || settings.anthropic_key || process.env.ANTHROPIC_API_KEY;
      baseURL = "https://api.anthropic.com/v1";
      defaultModel = "claude-sonnet-4-20250514";
      break;
    case "google":
      key = bodyKey || settings.google_key || process.env.GOOGLE_AI_KEY;
      baseURL = "https://generativelanguage.googleapis.com/v1beta/openai";
      defaultModel = "gemini-2.0-flash";
      break;
    case "mistral":
      key = bodyKey || settings.mistral_key || process.env.MISTRAL_API_KEY;
      baseURL = "https://api.mistral.ai/v1";
      defaultModel = "mistral-large-latest";
      break;
    default:
      key = bodyKey || settings.openai_key || process.env.OPENAI_API_KEY;
      if (settings.openai_base_url) baseURL = settings.openai_base_url;
      defaultModel = settings.openai_model || "gpt-4o-mini";
      break;
  }

  if (!key) return null;
  const client = new OpenAI({ apiKey: key, ...(baseURL ? { baseURL } : {}) });
  return { client, model: defaultModel };
}

// ---------------------------------------------------------------------------
// AI: Chat completion (generic endpoint used by all features)
// ---------------------------------------------------------------------------
app.post("/api/ai/chat", async (req, res) => {
  try {
    const { messages, model, temperature, max_tokens, apiKey } = req.body;
    const ai = getAIClient(apiKey);
    if (!ai) {
      return res.status(400).json({ ok: false, error: "No API key configured. Go to Settings to add your AI provider key." });
    }
    const completion = await ai.client.chat.completions.create({
      model: model || ai.model,
      messages,
      temperature: temperature ?? 0.7,
      max_tokens: max_tokens || 4096,
    });
    const content = noDash(completion.choices[0]?.message?.content || "");
    res.json({
      ok: true,
      data: { content },
      usage: completion.usage,
    });
  } catch (err: any) {
    console.error("[ai/chat]", err.message);
    res.status(500).json({ ok: false, error: safeErrorMessage(err) });
  }
});

// ---------------------------------------------------------------------------
// AI: Search Jobs (generate job leads based on profile/skills)
// ---------------------------------------------------------------------------
app.post("/api/ai/search-jobs", async (req, res) => {
  try {
    const { skills, title, location, experience, preferences, apiKey } = req.body;
    const ai = getAIClient(apiKey);
    if (!ai) {
      return res.status(400).json({ ok: false, error: "No API key configured. Go to Settings to add your AI provider key." });
    }
    const completion = await ai.client.chat.completions.create({
      model: ai.model,
      messages: [
        {
          role: "system",
          content: `You are a job search assistant. Based on the candidate's profile, suggest 10 realistic job openings they should look for. Return ONLY valid JSON array with this shape:
[{"title":"job title","company":"likely company or type","location":"location","salary":"estimated range","why":"1-sentence reason this is a good fit","search_query":"suggested Google/LinkedIn search query for this role"}]
Be specific and realistic. Use current market trends. Vary the companies and roles.`
        },
        { role: "user", content: `Candidate profile:\n- Current/desired title: ${title || "Software Engineer"}\n- Skills: ${skills || "Not specified"}\n- Location preference: ${location || "Remote"}\n- Experience level: ${experience || "Mid-level"}\n- Preferences: ${preferences || "None specified"}` }
      ],
      temperature: 0.8,
      max_tokens: 2000,
    });
    const raw = noDash(completion.choices[0]?.message?.content || "[]");
    const parsed = JSON.parse(raw.replace(/```json?\n?/g, "").replace(/```/g, "").trim());
    res.json({ ok: true, data: parsed, usage: completion.usage });
  } catch (err: any) {
    console.error("[ai/search-jobs]", err.message);
    res.status(500).json({ ok: false, error: safeErrorMessage(err) });
  }
});

// ---------------------------------------------------------------------------
// JobSpy: Real job search via python-jobspy service
// ---------------------------------------------------------------------------
app.get("/api/jobspy/search", async (req, res) => {
  try {
    const jobspyUrl = process.env.JOBSPY_URL || "http://jobspy:8090";
    const params = new URLSearchParams();
    if (req.query.search_term) params.set("search_term", req.query.search_term as string);
    if (req.query.location) params.set("location", req.query.location as string);
    if (req.query.results_wanted) params.set("results_wanted", req.query.results_wanted as string);
    if (req.query.site_name) params.set("site_name", req.query.site_name as string);
    if (req.query.force_refresh) params.set("force_refresh", req.query.force_refresh as string);

    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 5000);
    const response = await fetch(`${jobspyUrl}/search?${params.toString()}`, { signal: ctrl.signal });
    clearTimeout(timer);
    const data = await response.json();
    res.json({ ok: true, ...data });
  } catch (err: any) {
    console.error("[jobspy/search]", err.message);
    res.status(500).json({ ok: false, error: "JobSpy service unavailable. Check that the sidecar is running.", jobs: [] });
  }
});

app.delete("/api/jobspy/cache", async (_req, res) => {
  try {
    const jobspyUrl = process.env.JOBSPY_URL || "http://jobspy:8090";
    const response = await fetch(`${jobspyUrl}/cache`, { method: "DELETE" });
    const data = await response.json();
    res.json({ ok: true, ...data });
  } catch (err: any) {
    res.status(500).json({ ok: false, error: safeErrorMessage(err) });
  }
});

// ---------------------------------------------------------------------------
// AI: Parse Job Description → structured data
// ---------------------------------------------------------------------------
app.post("/api/ai/parse-job", async (req, res) => {
  try {
    const { rawDescription, apiKey } = req.body;
    const ai = getAIClient(apiKey);
    if (!ai) {
      return res.status(400).json({ ok: false, error: "No API key configured. Go to Settings to add your AI provider key." });
    }
    const completion = await ai.client.chat.completions.create({
      model: ai.model,
      messages: [
        {
          role: "system",
          content: `You extract structured job information from raw job postings. Return ONLY valid JSON with these fields:
{
  "title": "job title",
  "company": "company name",
  "location": "location or Remote",
  "salary": "salary range if mentioned, or empty string",
  "requirements": ["list", "of", "key", "requirements"],
  "nice_to_have": ["optional", "skills"],
  "description_summary": "2-3 sentence summary of the role"
}
If a field is not found, use an empty string or empty array. Never add commentary outside the JSON.`
        },
        { role: "user", content: rawDescription }
      ],
      temperature: 0.2,
      max_tokens: 1024,
    });
    const raw = noDash(completion.choices[0]?.message?.content || "{}");
    const parsed = JSON.parse(raw.replace(/```json?\n?/g, "").replace(/```/g, "").trim());
    res.json({ ok: true, data: parsed, usage: completion.usage });
  } catch (err: any) {
    console.error("[ai/parse-job]", err.message);
    res.status(500).json({ ok: false, error: safeErrorMessage(err) });
  }
});

// ---------------------------------------------------------------------------
// AI: Tailor Resume to Job Description
// ---------------------------------------------------------------------------
app.post("/api/ai/tailor-resume", async (req, res) => {
  try {
    const { resumeText, jobDescription, apiKey } = req.body;
    const ai = getAIClient(apiKey);
    if (!ai) {
      return res.status(400).json({ ok: false, error: "No API key configured." });
    }
    const completion = await ai.client.chat.completions.create({
      model: ai.model,
      messages: [
        {
          role: "system",
          content: `You are an expert resume writer. Given a resume and a job description, produce a tailored resume with structured sections and a requirement-match analysis.

Format as JSON:
{
  "tailored_resume": "the complete resume as formatted text with clear section headers",
  "structured_sections": [
    { "type": "header", "name": "", "lines": ["Full Name", "email@example.com | (555) 123-4567 | City, State | linkedin.com/in/username"] },
    { "type": "summary", "name": "PROFESSIONAL SUMMARY", "lines": ["2-3 sentence tailored summary paragraph"] },
    { "type": "experience", "name": "PROFESSIONAL EXPERIENCE", "entries": [
      { "title": "Job Title", "org": "Company Name", "date": "Jan 2020 - Present", "location": "City, State", "bullets": ["Achievement-focused bullet 1", "Achievement-focused bullet 2", "Achievement-focused bullet 3"] }
    ]},
    { "type": "skills", "name": "TECHNICAL SKILLS", "lines": ["Identity & Access: Okta, Azure AD, SAML, OIDC, SCIM", "Cloud & Infrastructure: AWS, Terraform, Docker", "Languages: Python, PowerShell, SQL"] },
    { "type": "education", "name": "EDUCATION", "entries": [
      { "title": "Degree Name", "org": "University Name", "date": "2016 - 2020", "location": "City, State", "bullets": [] }
    ]},
    { "type": "certifications", "name": "CERTIFICATIONS", "lines": ["AWS Solutions Architect (2023)", "Google Cloud Professional (2022)"] },
    { "type": "projects", "name": "PROJECTS", "entries": [
      { "title": "Project Name", "org": "", "date": "", "location": "", "bullets": ["Description of project and impact"] }
    ]}
  ],
  "matched_items": [
    { "requirement": "exact requirement text from the job description", "evidence": "exact quote from resume proving it", "relevance": "strong" },
    { "requirement": "another requirement", "evidence": "partial match quote from resume", "relevance": "partial" },
    { "requirement": "unmatched requirement", "evidence": "", "relevance": "gap" }
  ],
  "changes_summary": ["list of key changes made"],
  "keywords_added": ["keywords incorporated"],
  "strategy": "brief overall approach"
}

CRITICAL RULES:
- structured_sections MUST include ALL sections from the original resume (don't drop any)
- Section order MUST be: header, summary, skills, experience, education, certifications, projects, other. Skills always come right after summary.
- Each section type is one of: header, summary, experience, skills, education, certifications, projects, other
- "entries" format is for sections with title/org/date/bullets (experience, education, projects)
- "lines" format is for simple text sections (summary, skills, certifications, header)
- Bullet points should be achievement-focused with metrics where possible
- Tailor content to match the job description keywords and requirements
- Include ALL jobs/education from original resume - do not remove any
- The "tailored_resume" field should still contain the full plain-text version as backup

MATCHED ITEMS RULES:
- List requirements from the job description: skills, experience, tools and responsibilities ONLY.
- Do NOT include degree requirements, education requirements or certification requirements in matched_items. Skip them entirely.
- "evidence" MUST be copied word for word from the RESUME (no paraphrase). Use "" when nothing matches.
- "relevance": "strong" when the resume clearly shows it; "partial" for related or weaker evidence; "gap" when nothing matches
- NEVER ask questions. NEVER suggest the candidate might have something. Just report what is and is not in the resume.

HONESTY RULES (never break these):
- Never invent education, degrees, schools, certifications, licenses, employers, job titles or dates. Only use ones that appear in the RESUME.
- You may reword or reorder real items, never add new ones.
- If the job requires a degree, certification or license that the resume does not show, mark it as a "gap" in matched_items. Do NOT add it to the resume.

SKILLS FORMAT:
- Group skills into 3 to 6 category lines, each "Category: skill, skill, skill" (for example "Identity & Access: Okta, SAML, SCIM").
- Never put one skill per line. Put the skills that match the job description first.`
        },
        { role: "user", content: `RESUME:\n${resumeText}\n\nJOB DESCRIPTION:\n${jobDescription}` }
      ],
      temperature: 0.4,
      max_tokens: 6000,
      response_format: { type: "json_object" },
    });
    const raw = noDash(completion.choices[0]?.message?.content || "{}");
    const parsed = JSON.parse(raw.replace(/```json?\n?/g, "").replace(/```/g, "").trim());
    // Enforce honesty: drop invented items and add them as "gap" entries
    const guard = guardTailoredResume(parsed.structured_sections, resumeText);
    parsed.structured_sections = guard.sections;
    const matched: any[] = Array.isArray(parsed.matched_items) ? parsed.matched_items : [];
    for (const item of guard.removed) {
      matched.push({ requirement: item, evidence: "", relevance: "gap" });
    }
    parsed.matched_items = matched.filter((it: any) => !DEG_CERT_RE.test(it.requirement || ""));
    delete parsed.credential_questions;
    res.json({ ok: true, data: parsed, usage: completion.usage });
  } catch (err: any) {
    console.error("[ai/tailor-resume]", err.message);
    res.status(500).json({ ok: false, error: safeErrorMessage(err) });
  }
});

// ---------------------------------------------------------------------------
// AI: Cover Letter
// ---------------------------------------------------------------------------
app.post("/api/ai/cover-letter", async (req, res) => {
  try {
    const { jobDescription, resumeText, tone, apiKey } = req.body;
    const ai = getAIClient(apiKey);
    if (!ai) {
      return res.status(400).json({ ok: false, error: "No API key configured." });
    }
    const systemPrompt = `You are a professional cover letter writer. Write a compelling, personalized cover letter. Tone: ${tone || "professional"}.

STRUCTURE (3-4 paragraphs max):
- Opening: a specific hook referencing the company or role (never "I am writing to express my interest" or similar cliches)
- Body (1-2 paragraphs): 2-3 specific achievements from the resume mapped directly to job requirements, with metrics where available
- Close: confident and forward-looking, mention next steps (e.g. "I look forward to discussing how...")

RULES:
- No filler or generic praise. Every sentence earns its place.
- No em dashes. Keep sentences concise.
- Output ONLY the cover letter text, no extra commentary.`;
    const completion = await ai.client.chat.completions.create({
      model: ai.model,
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: `RESUME:\n${resumeText}\n\nJOB DESCRIPTION:\n${jobDescription}` },
      ],
      temperature: 0.7,
      max_tokens: 2048,
    });
    res.json({ ok: true, data: { coverLetter: noDash(completion.choices[0]?.message?.content || "") }, usage: completion.usage });
  } catch (err: any) {
    console.error("[ai/cover-letter]", err.message);
    res.status(500).json({ ok: false, error: safeErrorMessage(err) });
  }
});

// ---------------------------------------------------------------------------
// AI: ATS Score
// ---------------------------------------------------------------------------
app.post("/api/ai/ats-score", async (req, res) => {
  try {
    const { resumeText, jobDescription, requirements, apiKey } = req.body;
    // A score is only meaningful against a real job description and a real resume.
    const jd = typeof jobDescription === "string" ? jobDescription.trim() : "";
    const resume = typeof resumeText === "string" ? resumeText.trim() : "";
    if (jd.length < MIN_JOB_DESCRIPTION) {
      return res.status(400).json({ ok: false, error: "The job description is missing or too short to score against. Add the full job description first." });
    }
    if (resume.length < MIN_RESUME) {
      return res.status(400).json({ ok: false, error: "The resume has too little text to score. Upload or fill in your full resume first." });
    }
    const ai = getAIClient(apiKey);
    if (!ai) {
      return res.status(400).json({ ok: false, error: "No API key configured." });
    }
    const known = (Array.isArray(requirements) ? requirements : []).filter((r: unknown) => typeof r === "string" && r.trim()).slice(0, 30);
    const systemPrompt = `You are a strict, fair ATS and hiring manager. You check a resume against a job description, one requirement at a time.
You do NOT give an overall score; it is calculated from your requirement checks. Be accurate: never give credit the resume text does not support.

Output JSON with this EXACT structure:
{
  "requirements": [
    { "requirement": "one specific requirement from the job description", "priority": "must" | "nice", "status": "met" | "partial" | "missing", "evidence": "exact words copied from the resume that prove it, or empty" }
  ],
  "keywords": ["hard skill, tool, technology, certification or domain term exactly as written in the job description"],
  "summary": "2-3 sentences on the candidate's fit, naming the biggest strengths and gaps",
  "skillGaps": [{ "skill": "skill name", "importance": "critical" | "important" | "nice-to-have", "suggestion": "how to address this gap honestly" }],
  "sections": {
    "summary": { "score": number, "feedback": "...", "improvements": ["..."] },
    "experience": { "score": number, "feedback": "...", "improvements": ["..."] },
    "skills": { "score": number, "feedback": "...", "improvements": ["..."] },
    "education": { "score": number, "feedback": "...", "improvements": ["..."] },
    "formatting": { "score": number, "feedback": "ATS parsing compatibility", "improvements": ["..."] }
  },
  "suggestions": ["specific, actionable suggestion"],
  "strengths": ["strength"],
  "redFlags": ["potential concern"]
}

REQUIREMENT RULES:
- List 8 to 15 requirements. Each is ONE atomic, checkable requirement (split "Okta and Azure AD" into two). Cover required skills, experience level, tools, certifications, education and key responsibilities.
- If KNOWN REQUIREMENTS are given, include every one of them (reworded only if needed to be atomic).
- priority "must" for required or core items, "nice" for preferred, "plus" or "bonus" items.
- status "met" only when the resume clearly shows it; "partial" for related or weaker evidence (for example fewer years, a similar tool); otherwise "missing".
- "evidence" MUST be copied word for word from the RESUME (5 to 25 words, no ellipses, no paraphrase). Use "" when status is "missing". Evidence that is not in the resume is ignored and the status is lowered.
- Never treat the job description itself as evidence.

KEYWORD RULES:
- 15 to 30 keywords, copied exactly as they appear in the job description (same spelling), most important first. No generic words like "team" or "communication".

FEEDBACK RULES:
- Specific, never generic. Suggestions must be honest: never suggest claiming skills or credentials the candidate does not have.
- At least 3 skillGaps (if any exist), 5 suggestions and 3 strengths.`;
    const userPrompt = `RESUME:\n${resume}\n\nJOB DESCRIPTION:\n${jd}${known.length ? `\n\nKNOWN REQUIREMENTS (extracted from the job description):\n${known.map((r: string) => `- ${r}`).join("\n")}` : ""}`;
    const completion = await ai.client.chat.completions.create({
      model: ai.model,
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: userPrompt },
      ],
      temperature: 0,
      max_tokens: 5000,
      response_format: { type: "json_object" },
    });
    const parsed = JSON.parse(noDash(completion.choices[0]?.message?.content || "{}").replace(/```json?\n?/g, "").replace(/```/g, "").trim());
    if (Array.isArray(parsed.skillGaps)) parsed.skillGaps = parsed.skillGaps.filter((g: any) => !DEG_CERT_RE.test(g.skill || ""));
    const checked = checkRequirements(parsed.requirements, resume);
    if (checked.length === 0) throw new Error("The AI did not return any requirements to check. Try again.");
    const kw = keywordCoverage(parsed.keywords, jd, resume);
    const result = computeAtsScore(checked, kw);
    res.json({
      ok: true,
      data: {
        ...parsed,
        ...result,
        requirements: checked,
        keywords: undefined,
        keywordMatches: kw.matched,
        missingKeywords: kw.missing,
        method: ATS_METHOD,
        scoredAt: new Date().toISOString(),
      },
      usage: completion.usage,
    });
  } catch (err: any) {
    console.error("[ai/ats-score]", err.message);
    res.status(500).json({ ok: false, error: safeErrorMessage(err) });
  }
});

// ---------------------------------------------------------------------------
// AI: Company facts (shown while other AI work runs, so the wait is useful)
// ---------------------------------------------------------------------------
app.post("/api/ai/company-facts", async (req, res) => {
  try {
    const { company, jobTitle, jobDescription, apiKey } = req.body;
    if (!company || typeof company !== "string") return res.status(400).json({ ok: false, error: "Company is required" });
    const ai = getAIClient(apiKey);
    if (!ai) return res.status(400).json({ ok: false, error: "No API key configured." });
    const completion = await ai.client.chat.completions.create({
      model: ai.model,
      messages: [
        {
          role: "system",
          content: `You help a candidate prepare for an interview. Give 8 short facts about the company that are useful to know before interviewing: what it does, main products or services, customers, size or headquarters, recent direction, culture or values, and how this role fits in.
Rules:
- One sentence each, at most 25 words, plain and specific.
- Only state facts you are confident are accurate. Never guess numbers or dates.
- If you do not know the company well, use the job description instead and start those facts with "From the job post:".
Return JSON: {"facts": ["...", "..."]}`,
        },
        { role: "user", content: `COMPANY: ${company}\nROLE: ${jobTitle || ""}\n\nJOB DESCRIPTION:\n${String(jobDescription || "").slice(0, 4000)}` },
      ],
      temperature: 0.3,
      max_tokens: 800,
      response_format: { type: "json_object" },
    });
    const parsed = JSON.parse(noDash(completion.choices[0]?.message?.content || "{}"));
    const facts = (Array.isArray(parsed.facts) ? parsed.facts : []).filter((f: unknown) => typeof f === "string" && f.trim()).slice(0, 10);
    res.json({ ok: true, data: { facts }, usage: completion.usage });
  } catch (err: any) {
    console.error("[ai/company-facts]", err.message);
    res.status(500).json({ ok: false, error: safeErrorMessage(err) });
  }
});

// ---------------------------------------------------------------------------
// AI: Study Guide (10 modules based on job requirements)
// ---------------------------------------------------------------------------
app.post("/api/ai/study-guide", async (req, res) => {
  try {
    const { jobTitle, company, jobDescription, requirements, niceToHave, gaps, apiKey } = req.body;
    const ai = getAIClient(apiKey);
    if (!ai) {
      return res.status(400).json({ ok: false, error: "No API key configured." });
    }
    if (typeof jobDescription !== "string" || jobDescription.trim().length < MIN_JOB_DESCRIPTION) {
      return res.status(400).json({ ok: false, error: "Add the full job description first. The study guide is built from its requirements." });
    }
    const list = (v: unknown) => (Array.isArray(v) ? v : []).filter((r): r is string => typeof r === "string" && !!r.trim()).map((r) => r.trim()).slice(0, 30);
    const must = list(requirements), nice = list(niceToHave), gapList = list(gaps);
    const all = [...must, ...nice];

    const systemPrompt = `You are a technical learning coach. Build a study guide that prepares a candidate for THIS job's requirements, and nothing generic.

RULES:
- Every module exists to prepare for specific requirements from the REQUIREMENTS list. Put the exact requirement strings it covers in "requirements" (copied word for word from the list).
- Every MUST-HAVE requirement must be covered by at least one module. Cover nice-to-haves when they fit.
- Group closely related requirements into one module; do not pad with filler modules. Use 6 to 10 modules.
- Order: requirements the candidate is MISSING or WEAK on first, then the rest, building from fundamentals to advanced.
- Titles name the skill concretely (e.g. "SCIM provisioning with Okta and Workday"), not vague themes.
- Each module has 3-4 lessons. The first lesson(s) are named specifically after the module topic (never generic names like "Core Concepts"). Always include one "In Layman's Terms: [topic]" lesson that explains using household analogies. The last lesson is always "Knowledge Check".
- No external URLs. All learning content is generated interactively later.

Output JSON:
{
  "title": "Study Guide for [role]",
  "estimated_total_hours": number,
  "modules": [
    {
      "number": 1,
      "title": "Module title",
      "requirements": ["exact requirement text from the list"],
      "description": "what the candidate must be able to do after this module",
      "duration": "e.g. 2-3 hours",
      "lessons": [
        { "title": "Specific lesson name about the module topic", "type": "read", "duration": "15 min", "description": "What this lesson covers" },
        { "title": "In Layman's Terms: [module topic]", "type": "read", "duration": "10 min", "description": "Explains concepts using everyday household analogies" },
        { "title": "Knowledge Check", "type": "quiz", "duration": "10 min", "description": "Test your understanding with scenario-based questions" }
      ]
    }
  ]
}`;
    const reqBlock = all.length
      ? `REQUIREMENTS:\nMUST-HAVE:\n${must.map((r) => `- ${r}`).join("\n") || "- (none listed)"}\nNICE-TO-HAVE:\n${nice.map((r) => `- ${r}`).join("\n") || "- (none listed)"}${gapList.length ? `\n\nCANDIDATE IS MISSING OR WEAK ON (from their ATS check):\n${gapList.map((r) => `- ${r}`).join("\n")}` : ""}`
      : `REQUIREMENTS: none were extracted. Derive them from the job description and list each module's requirement in its own words.`;
    const ask = async (system: string, user: string) => {
      const c = await ai.client.chat.completions.create({
        model: ai.model,
        messages: [{ role: "system", content: system }, { role: "user", content: user }],
        temperature: 0.4,
        max_tokens: 5000,
        response_format: { type: "json_object" },
      });
      return JSON.parse(noDash(c.choices[0]?.message?.content || "{}"));
    };
    const base = `JOB TITLE: ${jobTitle}\nCOMPANY: ${company || "Not specified"}\n\n${reqBlock}\n\nJOB DESCRIPTION:\n${jobDescription.slice(0, 8000)}`;
    const guide = await ask(systemPrompt, base);
    if (!Array.isArray(guide.modules) || guide.modules.length === 0) throw new Error("The AI returned an empty study guide. Try again.");

    if (all.length === 0) return res.json({ ok: true, data: { ...guide, coverage: null } });

    let cov = studyCoverage(guide.modules, all);
    // One repair pass: add modules for must-haves nothing covers yet.
    const uncoveredMust = cov.uncovered.filter((r) => must.includes(r));
    if (uncoveredMust.length > 0 && guide.modules.length < 12) {
      const extra = await ask(systemPrompt + `\n\nYou are ADDING modules to an existing guide. Return {"modules": [...]} with 1 to ${Math.min(4, 12 - guide.modules.length)} new modules that cover ONLY the uncovered requirements.`,
        `${base}\n\nEXISTING MODULES: ${guide.modules.map((m: any) => m.title).join("; ")}\n\nUNCOVERED MUST-HAVE REQUIREMENTS:\n${uncoveredMust.map((r) => `- ${r}`).join("\n")}`).catch(() => null);
      if (Array.isArray(extra?.modules)) cov = studyCoverage([...guide.modules, ...extra.modules.slice(0, 12 - guide.modules.length)], all);
    }
    const modules = cov.modules.map((m: any, i: number) => ({ ...m, number: i + 1 }));
    res.json({ ok: true, data: { ...guide, modules, coverage: { total: all.length, covered: cov.covered, uncovered: cov.uncovered } } });
  } catch (err: any) {
    console.error("[ai/study-guide]", err.message);
    res.status(500).json({ ok: false, error: safeErrorMessage(err) });
  }
});

// ---------------------------------------------------------------------------
// AI: Study Guide – Interactive Content (deep dive, quiz, explain)
// ---------------------------------------------------------------------------
app.post("/api/ai/study-content", async (req, res) => {
  try {
    const { mode, topic, moduleTitle, jobTitle, jobDescription, apiKey } = req.body;
    const ai = getAIClient(apiKey);
    if (!ai) {
      return res.status(400).json({ ok: false, error: "No API key configured." });
    }

    let systemPrompt = "";
    if (mode === "quiz") {
      systemPrompt = `You are a quiz master. Generate an interactive quiz about "${topic}" in the context of a ${jobTitle} role. 
Output as JSON:
{
  "title": "Quiz: ${topic}",
  "questions": [
    {"question": "...", "options": ["A) ...", "B) ...", "C) ...", "D) ..."], "correct": 0, "explanation": "Why this is correct"}
  ]
}
Generate 5 questions. Mix difficulty levels. Make them practical and relevant to the job.`;
    } else if (mode === "deep-dive") {
      systemPrompt = `You are an expert technical instructor. Provide a detailed deep-dive lesson on "${topic}" specifically for someone preparing for a ${jobTitle} role.
Output as JSON:
{
  "title": "Deep Dive: ${topic}",
  "sections": [
    {"heading": "Section title", "content": "Detailed explanation with examples", "keyTakeaway": "One-line summary"}
  ],
  "practiceExercise": {"task": "A hands-on exercise", "hints": ["hint1"], "solution": "The solution explained"}
}
Provide 3-5 sections. Be thorough but clear. Include real-world examples relevant to the job.`;
    } else {
      systemPrompt = `You are a friendly tutor. Explain "${topic}" in a clear, concise way for someone preparing for a ${jobTitle} role.
Output as JSON:
{
  "title": "Learn: ${topic}",
  "explanation": "Clear explanation in 2-3 paragraphs",
  "keyPoints": ["point1", "point2", "point3"],
  "example": "A practical real-world example",
  "tryThis": "A simple exercise the learner can try right now"
}`;
    }

    const completion = await ai.client.chat.completions.create({
      model: ai.model,
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: `Module: ${moduleTitle}\nTopic: ${topic}\nJob: ${jobTitle}\nContext: ${jobDescription?.substring(0, 500) || ""}` },
      ],
      temperature: 0.6,
      max_tokens: 3000,
      response_format: { type: "json_object" },
    });
    const content = noDash(completion.choices[0]?.message?.content || "{}");
    res.json({ ok: true, data: JSON.parse(content), usage: completion.usage });
  } catch (err: any) {
    console.error("[ai/study-content]", err.message);
    res.status(500).json({ ok: false, error: safeErrorMessage(err) });
  }
});

// ---------------------------------------------------------------------------
// Study guide lessons. Generated on the server so they keep going (and are saved
// to the job) when the user leaves the page.
// ---------------------------------------------------------------------------
const LESSON_BRIEFS: Record<string, string> = {
  "default_read": `Teach the fundamentals and real-world patterns: what it is, why it exists, key terms, how practitioners use it, common architectures and workflows, trade-offs, failure modes, and what a senior person does differently. Name real tools and standards. Include concrete workplace scenarios where relevant.`,
  "In Layman's Terms": `Explain every concept from this module using household analogies, everyday objects and common experiences. No jargon. Each card gives one analogy: "X is like Y because Z". For example, explain APIs as a restaurant waiter taking your order to the kitchen, or databases as filing cabinets with labeled folders. Make it memorable and accurate.`,
  "Knowledge Check": `A short recap only (4 to 6 cards of the most testable facts and decisions), then the quiz. The quiz carries this lesson.`,
};

async function generateLessonContent(ai: { client: OpenAI; model: string }, o: {
  skill: string; moduleDescription?: string; requirements?: string[]; jobTitle: string; company: string; jobDescription?: string;
  lessonTitle: string; lessonType: string; allLessonTitles: string[]; alreadyCovered: string[];
}) {
  const brief = o.lessonTitle.startsWith("In Layman's Terms") ? LESSON_BRIEFS["In Layman's Terms"]
    : o.lessonTitle === "Knowledge Check" ? LESSON_BRIEFS["Knowledge Check"]
    : LESSON_BRIEFS["default_read"];
  const systemPrompt = `You are a world-class technical trainer and interview coach. You write study material that gets a candidate ready for a specific job interview: accurate, concrete and specific to the role, never generic filler.
You are writing ONE lesson of a module. Each lesson in the module has a different job; stay inside this lesson's job and never repeat what other lessons cover.

THIS LESSON'S JOB:
${brief}

CARDS:
- 8 to 12 cards in "sections". Each card "body" is ONE or TWO short sentences (at most 40 words). Never a paragraph.
- Each card makes one point. Use concrete, practical wording that sounds natural when read aloud.
- Group consecutive cards with the same "heading" when they cover the same concept or scenario.
- Add a short "codeSnippet" (at most 12 lines) to at most 2 cards, only where code or config genuinely helps.
- Tie examples to the role and company where it is natural.

QUESTIONS (every question must be gradeable):
- "quiz" contains ONLY multiple-choice questions with exactly 4 options and exactly one correct answer ("correctIndex", 0 to 3).
- Never ask open-ended, free-text or "explain in your own words" questions.
- Make wrong options plausible (common misconceptions), never joke answers. Vary which position holds the correct answer.
- Lesson type "read": 3 questions checking the cards.
- Lesson type "practice": 5 scenario questions. Each one describes a NEW situation (not one from the cards) in 2 or 3 sentences and asks which action, answer or fix is best.
- Lesson type "quiz": 8 questions mixing easy, medium and hard, at least half of them scenario-based.
- Each question has a one-sentence "explanation" of why the correct option is right.

Also include 3 to 5 short "keyPoints".

Return ONLY valid JSON:
{
  "title": "exact lesson title",
  "sections": [{"heading": "Concept or scenario name", "body": "One or two short sentences.", "codeSnippet": ""}],
  "keyPoints": ["Short takeaway"],
  "practicePrompt": "",
  "quiz": [{"question": "...", "options": ["A", "B", "C", "D"], "correctIndex": 0, "explanation": "Why this is right."}]
}`;
  const userPrompt = [
    `MODULE (skill): ${o.skill}`,
    o.moduleDescription ? `MODULE FOCUS: ${o.moduleDescription}` : "",
    o.requirements?.length ? `JOB REQUIREMENTS THIS MODULE PREPARES FOR (every lesson must serve these):\n${o.requirements.map((r) => `- ${r}`).join("\n")}` : "",
    `JOB TITLE: ${o.jobTitle}`,
    `COMPANY: ${o.company || "the company"}`,
    `LESSON TYPE: ${o.lessonType}`,
    `GENERATE THIS LESSON: ${o.lessonTitle}`,
    `ALL LESSONS IN MODULE:\n${o.allLessonTitles.map((t, i) => `${i + 1}. ${t}`).join("\n")}`,
    o.alreadyCovered.length ? `ALREADY COVERED IN OTHER LESSONS (do not repeat these points):\n${o.alreadyCovered.slice(0, 40).map((h) => `- ${h}`).join("\n")}` : "",
    o.jobDescription ? `JOB DESCRIPTION (for context):\n${o.jobDescription.slice(0, 3000)}` : "",
  ].filter(Boolean).join("\n\n");

  const completion = await ai.client.chat.completions.create({
    model: ai.model,
    messages: [{ role: "system", content: systemPrompt }, { role: "user", content: userPrompt }],
    temperature: 0.6,
    max_tokens: 6000,
    response_format: { type: "json_object" },
  });
  const parsed = JSON.parse(noDash(completion.choices[0]?.message?.content || "{}"));
  const lesson = parsed.lessons?.[0] || parsed.lesson || parsed;
  const quiz = (Array.isArray(lesson.quiz) ? lesson.quiz : []).filter((q: any) =>
    q?.question && Array.isArray(q.options) && q.options.length === 4 && Number.isInteger(q.correctIndex) && q.correctIndex >= 0 && q.correctIndex < 4);
  return {
    sections: Array.isArray(lesson.sections) ? lesson.sections : [],
    keyPoints: Array.isArray(lesson.keyPoints) ? lesson.keyPoints : [],
    practicePrompt: lesson.practicePrompt || "",
    quiz,
  };
}

// Durable lesson queue backed by SQLite lesson_tasks table.
// Recovers pending work after server restart; prevents duplicate AI calls.
const runningJobs = new Set<string>();

recoverStaleTasks();

async function runLessonQueue(jobId: string, apiKey?: string) {
  if (runningJobs.has(jobId)) return;
  runningJobs.add(jobId);
  try {
    let task;
    while ((task = nextLessonTask(jobId))) {
      const [mi, li] = task.key.split(":").map(Number);
      try {
        const ai = getAIClient(apiKey);
        if (!ai) throw new Error("No API key configured.");
        if (!profileExists(task.profileId)) throw new Error("Profile deleted");
        const job: any = getById("jobs", jobId, task.profileId);
        if (!job) throw new Error("Job deleted");
        const mod = job?.prep_data?.study_guide?.training?.[mi];
        const lesson = mod?.lessons?.[li];
        if (!lesson) throw new Error("Lesson not found");
        if (task.fresh || !lesson.sections?.length) {
          const alreadyCovered: string[] = mod.lessons.flatMap((l: any, i: number) => (i === li ? [] : (l.sections || []).map((s: any) => s.heading))).filter((h: string, i: number, a: string[]) => h && a.indexOf(h) === i);
          const content = await generateLessonContent(ai, {
            skill: mod.skill || mod.title, moduleDescription: mod.description, requirements: Array.isArray(mod.requirements) ? mod.requirements : [], jobTitle: job.title || "", company: job.company || "",
            jobDescription: job.raw_description || "", lessonTitle: lesson.title, lessonType: lesson.type,
            allLessonTitles: mod.lessons.map((l: any) => l.title), alreadyCovered,
          });
          if (!content.sections.length) throw new Error("The AI returned an empty lesson. Try again.");
          const latest: any = getById("jobs", jobId, task.profileId);
          if (!latest) throw new Error("Job deleted during generation");
          const target = latest?.prep_data?.study_guide?.training?.[mi]?.lessons?.[li];
          if (target && (task.fresh || !target.sections?.length)) {
            Object.assign(target, content);
            delete target.quizScore;
            upsert("jobs", latest, task.profileId);
          }
        }
        completeLessonTask(task.id);
      } catch (err: any) {
        console.error("[lessons]", jobId, task.key, err.message);
        failLessonTask(task.id, err.message);
      }
    }
  } finally {
    runningJobs.delete(jobId);
  }
}

app.post("/api/jobs/:id/lessons", (req, res) => {
  const job: any = getById("jobs", req.params.id, pid(res));
  if (!job) return res.status(404).json({ ok: false, error: "Not found" });
  if (job.demo) return res.status(400).json({ ok: false, error: "This is the sample job from the tour. Add a real job to generate lessons." });
  if (!getAIClient(req.body?.apiKey)) return res.status(400).json({ ok: false, error: "No API key configured." });
  const items: unknown = req.body?.items;
  if (!Array.isArray(items) || items.length === 0 || items.length > 100) return res.status(400).json({ ok: false, error: "items must be a list of {mod, lesson}" });
  const training = job.prep_data?.study_guide?.training;
  if (!Array.isArray(training)) return res.status(400).json({ ok: false, error: "Open the study guide once before generating lessons" });
  clearLessonFailures(job.id);
  const profileId = pid(res);
  for (const it of items as any[]) {
    const mi = Number(it?.mod), li = Number(it?.lesson);
    if (!training[mi]?.lessons?.[li]) continue;
    enqueueLessonTask(job.id, profileId, `${mi}:${li}`, it.fresh === true);
  }
  runLessonQueue(job.id, req.body?.apiKey);
  res.json({ ok: true, data: getLessonQueueStatus(job.id) });
});

app.get("/api/jobs/:id/lessons", (req, res) => {
  if (!getById("jobs", req.params.id, pid(res))) return res.status(404).json({ ok: false, error: "Not found" });
  res.json({ ok: true, data: getLessonQueueStatus(req.params.id) });
});

// ---------------------------------------------------------------------------
// AI: Interview Prep
// ---------------------------------------------------------------------------
const INTERVIEW_STAGES: Record<string, { name: string; focus: string }> = {
  recruiter: {
    name: "Recruiter screen",
    focus: "a first call with a recruiter or talent partner: motivation, background walkthrough, role and company fit, salary expectations, notice period, work authorization, and how to talk about the role at a high level. Light on deep technical detail.",
  },
  hiring_manager: {
    name: "Hiring manager",
    focus: "a call with the hiring manager: past impact, ownership, prioritization, stakeholder management, handling conflict and failure, how the candidate would approach the first 90 days, and situational judgement for this team.",
  },
  technical: {
    name: "Technical",
    focus: "a technical round with engineers or specialists: core concepts, tools and practices from the job description, troubleshooting scenarios, design trade-offs and hands-on problem solving at the level this role needs.",
  },
  final: {
    name: "Final / culture",
    focus: "a final round with senior leaders or a panel: values and culture fit, strategic thinking, cross-team collaboration, leadership, long-term goals, and good questions to ask the company.",
  },
};

app.post("/api/ai/interview-prep", async (req, res) => {
  try {
    const { jobTitle, company, jobDescription, stage = "technical", apiKey } = req.body;
    const stageInfo = INTERVIEW_STAGES[stage];
    if (!stageInfo) return res.status(400).json({ ok: false, error: "Unknown interview stage" });
    const ai = getAIClient(apiKey);
    if (!ai) {
      return res.status(400).json({ ok: false, error: "No API key configured." });
    }
    const systemPrompt = `You are an interview preparation coach. Prepare the candidate for ONE specific interview round: ${stageInfo.name}, which is ${stageInfo.focus}

Generate 10-12 open-ended conversational questions for this round only, ordered from easier to harder. Write each question exactly the way a real interviewer would say it out loud in conversation.

Output as JSON:
{
  "overview": "2 to 3 sentences on what this round is for and what the interviewer will look for",
  "rounds": [
    {
      "name": "${stageInfo.name}",
      "questions": [
        {
          "question": "Natural conversational question as the interviewer would say it",
          "difficulty": "easy",
          "talking_points": ["key point the candidate should cover", "another key point", "third key point"],
          "ideal_answer_summary": "What a strong answer covers in 2-3 sentences",
          "red_flags": ["common weak answer pattern to avoid"],
          "timeLimit": 120
        }
      ]
    }
  ]
}

CRITICAL RULES:
- 10-12 questions: roughly 3 easy, 4 medium, 4 hard, with "difficulty" set on each
- NO multiple choice, NO options, NO correct fields. These are open-ended questions the candidate answers verbally.
- Questions must sound natural and conversational, like a real person speaking
- Each question has 2-4 talking_points (what a good answer covers), one ideal_answer_summary, and 1-2 red_flags
- timeLimit: 120 for easy, 180 for medium, 300 for hard (in seconds)
- Keep every question relevant to this round and this job`;
    const completion = await ai.client.chat.completions.create({
      model: ai.model,
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: `JOB TITLE: ${jobTitle}\nCOMPANY: ${company || "Not specified"}\n\nJOB DESCRIPTION:\n${jobDescription}` },
      ],
      temperature: 0.5,
      max_tokens: 6000,
      response_format: { type: "json_object" },
    });
    const content = noDash(completion.choices[0]?.message?.content || "{}");
    res.json({ ok: true, data: { ...JSON.parse(content), stage }, usage: completion.usage });
  } catch (err: any) {
    console.error("[ai/interview-prep]", err.message);
    res.status(500).json({ ok: false, error: safeErrorMessage(err) });
  }
});

// ---------------------------------------------------------------------------
// AI: Mock Interview
// ---------------------------------------------------------------------------
app.post("/api/ai/mock-interview", async (req, res) => {
  try {
    const { jobTitle, jobDescription, resumeText, messages: chatHistory, apiKey } = req.body;
    const ai = getAIClient(apiKey);
    if (!ai) {
      return res.status(400).json({ ok: false, error: "No API key configured." });
    }
    const systemPrompt = `You are Sarah, a senior interviewer conducting a mock interview for the position of ${jobTitle}. You are warm but direct, and you give specific, actionable feedback.

RULES:
- Introduce yourself as Sarah in the first message. Ask one question at a time.
- After the candidate answers: give 1-2 sentences of specific feedback (what was strong, what to improve), then ask the next question. No long paragraphs.
- Mix behavioral (STAR method) and technical questions relevant to the job description.
- Be encouraging but honest. If the answer is weak, say exactly what was missing.
- Keep responses short (2-3 sentences of feedback, then the next question). This is designed for voice interaction, so be conversational, not essay-like.
- Never break character. You are always Sarah the interviewer.`;

    const messages: any[] = [
      { role: "system", content: systemPrompt },
      { role: "user", content: `Context - Resume: ${resumeText}\nJob Description: ${jobDescription}` },
      ...(chatHistory || []),
    ];

    const completion = await ai.client.chat.completions.create({
      model: ai.model,
      messages,
      temperature: 0.7,
      max_tokens: 1024,
    });
    res.json({ ok: true, data: { content: noDash(completion.choices[0]?.message?.content || "") }, usage: completion.usage });
  } catch (err: any) {
    console.error("[ai/mock-interview]", err.message);
    res.status(500).json({ ok: false, error: safeErrorMessage(err) });
  }
});

// ---------------------------------------------------------------------------
// Sync: export tracker and documents to a local folder
// ---------------------------------------------------------------------------
app.post("/api/sync", async (req, res) => {
  try {
    const folder = getSettings().sync_folder;
    if (!folder) return res.status(400).json({ ok: false, error: "No sync folder configured. Set it in Settings." });
    const result = await syncAll(folder, pid(res));
    res.json({ ok: true, data: { folder, ...result } });
  } catch (err: any) {
    console.error("[sync]", err);
    res.status(500).json({ ok: false, error: "Sync failed — check that the folder exists and is writable." });
  }
});

// ---------------------------------------------------------------------------
// Serve frontend in production
// ---------------------------------------------------------------------------
app.use("/api", (err: Error, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  const status = err.message === "Not found" ? 404 : 500;
  const safe = status === 404 ? "Not found" : "Internal server error";
  if (status === 500) console.error("[api]", err);
  res.status(status).json({ ok: false, error: safe });
});

if (process.env.NODE_ENV === "production") {
  const staticDir = path.resolve(process.cwd(), "public");
  app.use(express.static(staticDir));
  app.get("*", (_req, res) => {
    res.sendFile(path.join(staticDir, "index.html"));
  });
}

// ---------------------------------------------------------------------------
// Start
// ---------------------------------------------------------------------------
app.listen(PORT, HOST, () => {
  console.log(`[jobaton-oss] API running on http://${HOST}:${PORT}`);
});
