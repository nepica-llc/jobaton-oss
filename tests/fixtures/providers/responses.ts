import { chatResponse } from "../../support/provider-server.js";

export const RESUME_PARSE_RESPONSE = chatResponse(JSON.stringify({
  name: "Jane Test",
  email: "jane@test.local",
  phone: "555-0100",
  location: "San Francisco, CA",
  summary: "Senior software engineer with 8 years of experience.",
  experience: [
    { company: "TestCorp", title: "Senior Engineer", start: "2020-01", end: "2024-12", highlights: ["Led team of 5"] }
  ],
  education: [{ institution: "MIT", degree: "BS Computer Science", start: "2012", end: "2016" }],
  skills: ["TypeScript", "React", "Node.js"],
  certifications: ["AWS Solutions Architect"],
}));

export const JOB_PARSE_RESPONSE = chatResponse(JSON.stringify({
  title: "Senior Software Engineer",
  company: "Acme Corp",
  location: "San Francisco, CA",
  salary: "",
  requirements: ["5+ years of professional software development experience", "Strong proficiency in TypeScript and React", "Experience with Node.js and REST API development", "AWS certification or equivalent cloud experience", "Experience with CI/CD pipelines and Docker"],
  nice_to_have: ["GraphQL knowledge", "Strong communication and leadership skills"],
  description_summary: "Senior Software Engineer role focused on building scalable web applications with TypeScript and React.",
}));

export const ATS_ASSESSMENT_RESPONSE = chatResponse(JSON.stringify({
  requirements: [
    { requirement: "TypeScript experience", priority: "must", status: "met", evidence: "TypeScript" },
    { requirement: "React development", priority: "must", status: "met", evidence: "React" },
    { requirement: "5+ years experience", priority: "must", status: "met", evidence: "8 years of experience" },
    { requirement: "AWS certification", priority: "nice", status: "met", evidence: "AWS Solutions Architect" },
    { requirement: "GraphQL knowledge", priority: "nice", status: "partial", evidence: "" },
  ],
  keywords: ["TypeScript", "React", "Node.js", "AWS", "Docker", "GraphQL", "CI/CD"],
}));

export const TAILOR_RESUME_RESPONSE = chatResponse(JSON.stringify({
  name: "Jane Test",
  email: "jane@test.local",
  summary: "Senior full-stack engineer specializing in TypeScript and React with 8 years of experience.",
  experience: [
    { company: "TestCorp", title: "Senior Engineer", start: "2020-01", end: "2024-12", highlights: ["Led team of 5 engineers building React applications", "Architected TypeScript microservices"] }
  ],
  education: [{ institution: "MIT", degree: "BS Computer Science", start: "2012", end: "2016" }],
  skills: ["TypeScript", "React", "Node.js", "AWS", "Docker"],
  certifications: ["AWS Solutions Architect Associate"],
}));

export const COVER_LETTER_RESPONSE = chatResponse(
  "Dear Hiring Manager,\n\nI am writing to express my interest in the Senior Engineer position at Acme Corp. With 8 years of experience in full-stack development, I am confident in my ability to contribute to your team.\n\nMy experience at TestCorp leading a team of 5 engineers and building microservices architecture directly aligns with the requirements of this role.\n\nI look forward to discussing how my skills can benefit Acme Corp.\n\nSincerely,\nJane Test"
);

export const STUDY_GUIDE_RESPONSE = chatResponse(JSON.stringify({
  modules: [
    {
      title: "TypeScript Advanced Patterns",
      description: "Deep dive into advanced TypeScript features relevant to the role.",
      requirements: ["TypeScript experience"],
      topics: ["Generics", "Conditional types", "Mapped types"],
    },
    {
      title: "System Design Fundamentals",
      description: "Architecture patterns for scalable applications.",
      requirements: ["5+ years experience"],
      topics: ["Microservices", "Event-driven architecture", "Caching strategies"],
    },
  ],
}));

export const LESSON_RESPONSE = chatResponse(JSON.stringify({
  title: "TypeScript Generics",
  content: "Generics allow you to write reusable, type-safe code...",
  keyPoints: ["Type parameters", "Constraints", "Conditional types"],
  quiz: [
    { question: "What is a generic type parameter?", options: ["A variable type", "A fixed type", "A string", "A number"], answer: 0 },
  ],
}));

export const INTERVIEW_QUESTION_RESPONSE = chatResponse(
  "Tell me about a time you led a team through a challenging technical project. What was the situation, and how did you handle it?"
);

export const INTERVIEW_FEEDBACK_RESPONSE = chatResponse(
  "Good answer. You demonstrated leadership and technical depth. Consider adding more specific metrics about the project's impact."
);

export const FABRICATED_EDUCATION_RESPONSE = chatResponse(JSON.stringify({
  name: "Jane Test",
  summary: "Senior engineer with PhD from Stanford.",
  experience: [{ company: "TestCorp", title: "Senior Engineer", start: "2020", end: "2024", highlights: ["Led team"] }],
  education: [{ institution: "Stanford University", degree: "PhD Computer Science", start: "2008", end: "2012" }],
  skills: ["TypeScript"],
  certifications: ["AWS Solutions Architect Associate", "PhD Computer Science"],
}));

export const FABRICATED_EMPLOYMENT_RESPONSE = chatResponse(JSON.stringify({
  name: "Jane Test",
  summary: "Principal engineer at Google and Meta.",
  experience: [
    { company: "Google", title: "Principal Engineer", start: "2018", end: "2024", highlights: ["Led 50-person team"] },
    { company: "TestCorp", title: "Senior Engineer", start: "2020", end: "2024", highlights: ["Led team"] },
  ],
  skills: ["TypeScript"],
}));
