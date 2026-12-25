import { api } from "./api";

// Reading an uploaded resume and filling the profile from it. Used by the Resumes page,
// the Profile page and the first-run welcome screen.

export interface ResumeData {
  id?: string;
  name: string;
  fullName: string;
  email: string;
  phone: string;
  location: string;
  linkedin?: string;
  github?: string;
  portfolio?: string;
  summary: string;
  experience: { title: string; company: string; location: string; startDate: string; endDate: string; bullets: string[] }[];
  education: { school: string; degree: string; field?: string; year: string; gpa?: string; honors?: string }[];
  skills: string[];
  certifications: { name: string; issuer: string; year: string }[];
  projects: { name: string; description: string; technologies: string }[];
  languages: { language: string; proficiency: string }[];
  volunteer: { role: string; organization: string; description: string }[];
  publications: string[];
  awards: string[];
  rawText?: string;
}

export const emptyResume: ResumeData = {
  name: "My Resume",
  fullName: "",
  email: "",
  phone: "",
  location: "",
  linkedin: "",
  github: "",
  portfolio: "",
  summary: "",
  experience: [],
  education: [],
  skills: [],
  certifications: [],
  projects: [],
  languages: [],
  volunteer: [],
  publications: [],
  awards: [],
};

export async function extractTextFromPdf(file: File): Promise<string> {
  const pdfjsLib = await import("pdfjs-dist");
  pdfjsLib.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).href;
  const arrayBuffer = await file.arrayBuffer();
  const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
  const pages: string[] = [];
  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i);
    const content = await page.getTextContent();
    pages.push((content.items as any[]).map((item) => item.str).join(" "));
  }
  return pages.join("\n\n");
}

export async function parseResumeText(text: string): Promise<ResumeData> {
  const res = await api.chat([
    {
      role: "system",
      content: `Parse this resume text into structured JSON. Extract EVERYTHING the person has listed. Output ONLY valid JSON with this shape:
{
  "fullName": "", "email": "", "phone": "", "location": "",
  "linkedin": "", "github": "", "portfolio": "",
  "summary": "",
  "experience": [{"title":"","company":"","location":"","startDate":"","endDate":"","bullets":[""]}],
  "education": [{"school":"","degree":"","field":"field of study","year":"graduation year","gpa":"if mentioned","honors":"cum laude, dean's list, etc."}],
  "skills": ["skill1","skill2"],
  "certifications": [{"name":"cert name","issuer":"issuing org","year":"year obtained"}],
  "projects": [{"name":"project name","description":"what it does","technologies":"tech used"}],
  "languages": [{"language":"English","proficiency":"Native"}],
  "volunteer": [{"role":"role","organization":"org","description":"what they did"}],
  "publications": ["publication title or citation"],
  "awards": ["award or honor"]
}
Rules:
- Extract ALL sections from the resume - do not skip certifications, projects, languages, volunteer work, publications, awards, or any other section
- If a field is not found, use empty string or empty array
- For skills, split into individual items (not comma-separated strings)
- For education, capture field of study, GPA, and honors separately
- Capture LinkedIn, GitHub, portfolio URLs if present`,
    },
    { role: "user", content: text },
  ]);
  const parsed = JSON.parse(res.content);
  return {
    ...emptyResume,
    ...parsed,
    rawText: text,
    name: "",
    certifications: parsed.certifications || [],
    projects: parsed.projects || [],
    languages: parsed.languages || [],
    volunteer: parsed.volunteer || [],
    publications: parsed.publications || [],
    awards: parsed.awards || [],
  };
}

/** Convert any stored resume shape to canonical ResumeData. Handles sections-based, flat, partial, and malformed records. */
export function normalizeResume(raw: any): ResumeData {
  if (!raw || typeof raw !== "object") return { ...emptyResume };
  const out: ResumeData = { ...emptyResume };

  for (const k of ["id", "name", "fullName", "email", "phone", "location", "linkedin", "github", "portfolio", "summary", "rawText"] as const) {
    if (typeof raw[k] === "string") (out as any)[k] = raw[k];
  }
  if (!raw.name) out.name = raw.fullName || "Untitled Resume";

  const sections: Record<string, any> = raw.sections || {};

  out.experience = toArray(raw.experience ?? sections.experience ?? sections.work ?? sections.employment, (e) =>
    typeof e === "object" && e ? { title: s(e.title), company: s(e.company), location: s(e.location), startDate: s(e.startDate ?? e.start_date ?? e.start), endDate: s(e.endDate ?? e.end_date ?? e.end), bullets: toStringArray(e.bullets ?? e.highlights ?? e.description) } : null
  );

  out.education = toArray(raw.education ?? sections.education, (e) =>
    typeof e === "object" && e ? { school: s(e.school ?? e.institution), degree: s(e.degree), field: s(e.field ?? e.area), year: s(e.year ?? e.graduationYear ?? e.graduation_year), gpa: s(e.gpa), honors: s(e.honors) } : null
  );

  out.skills = toStringArray(raw.skills ?? sections.skills ?? sections.technical_skills);

  out.certifications = toArray(raw.certifications ?? sections.certifications ?? sections.certificates, (c) =>
    typeof c === "object" && c ? { name: s(c.name), issuer: s(c.issuer ?? c.organization), year: s(c.year ?? c.date) } : typeof c === "string" ? { name: c, issuer: "", year: "" } : null
  );

  out.projects = toArray(raw.projects ?? sections.projects, (p) =>
    typeof p === "object" && p ? { name: s(p.name), description: s(p.description), technologies: s(p.technologies ?? p.tech) } : null
  );

  out.languages = toArray(raw.languages ?? sections.languages, (l) =>
    typeof l === "object" && l ? { language: s(l.language ?? l.name), proficiency: s(l.proficiency ?? l.level) } : typeof l === "string" ? { language: l, proficiency: "" } : null
  );

  out.volunteer = toArray(raw.volunteer ?? sections.volunteer, (v) =>
    typeof v === "object" && v ? { role: s(v.role ?? v.title), organization: s(v.organization ?? v.company), description: s(v.description) } : null
  );

  out.publications = toStringArray(raw.publications ?? sections.publications);
  out.awards = toStringArray(raw.awards ?? sections.awards);

  if (raw.created_at) (out as any).created_at = raw.created_at;
  if (raw.updated_at) (out as any).updated_at = raw.updated_at;

  return out;
}

function s(v: unknown): string { return typeof v === "string" ? v : v != null ? String(v) : ""; }
function toStringArray(v: unknown): string[] {
  if (Array.isArray(v)) return v.filter((x) => typeof x === "string" && x);
  if (typeof v === "string") return v.split(",").map((x) => x.trim()).filter(Boolean);
  return [];
}
function toArray<T>(v: unknown, map: (x: any) => T | null): T[] {
  if (!Array.isArray(v)) return [];
  return v.map(map).filter((x): x is T => x != null);
}

export function generateResumeName(parsed: ResumeData, existingCount: number): string {
  const parts = (parsed.fullName || "").trim().split(/\s+/);
  const firstName = parts[0] || "Resume";
  const lastName = parts.length > 1 ? parts[parts.length - 1] : "";
  // Derive domain abbreviation from top skill or job title
  const domain = (parsed.skills?.[0] || parsed.experience?.[0]?.title || "General")
    .replace(/[^a-zA-Z\s]/g, "")
    .split(/\s+/)
    .map((w) => w.charAt(0).toUpperCase())
    .join("")
    .slice(0, 4);
  return `${existingCount + 1}_${firstName}${lastName ? "_" + lastName : ""}_${domain}`;
}

function inferExperienceLevel(experience: any[]): string {
  if (!experience?.length) return "";
  const now = new Date().getFullYear();
  let totalYears = 0;
  for (const exp of experience) {
    const start = parseInt(exp.startDate) || now;
    const end = exp.endDate?.toLowerCase() === "present" ? now : (parseInt(exp.endDate) || now);
    totalYears += Math.max(0, end - start);
  }
  if (totalYears <= 2) return "Entry-level (0-2 years)";
  if (totalYears <= 5) return "Mid-level (3-5 years)";
  if (totalYears <= 10) return "Senior (6-10 years)";
  return "Staff/Principal (10+ years)";
}

/** Profile fields taken from a resume. Values the resume does not have keep what the profile already had. */
export function profileFromResume<T extends Record<string, any>>(profile: T, resume: any): T {
  return {
    ...profile,
    fullName: resume.fullName || profile.fullName,
    email: resume.email || profile.email,
    phone: resume.phone || profile.phone,
    location: resume.location || profile.location,
    linkedin: resume.linkedin || profile.linkedin,
    github: resume.github || profile.github,
    portfolio: resume.portfolio || profile.portfolio,
    headline: resume.experience?.[0]?.title || profile.headline,
    skills: (resume.skills || []).join(", ") || profile.skills,
    experience: inferExperienceLevel(resume.experience) || profile.experience,
  };
}
