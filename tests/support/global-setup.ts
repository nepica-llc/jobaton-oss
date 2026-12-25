import * as fs from "fs";
import * as path from "path";
import { createProviderServer, chatResponse } from "./provider-server.js";
import { PROVIDER_PORT } from "./application.js";
import {
  ATS_ASSESSMENT_RESPONSE,
  COVER_LETTER_RESPONSE,
  STUDY_GUIDE_RESPONSE,
  LESSON_RESPONSE,
  INTERVIEW_QUESTION_RESPONSE,
  INTERVIEW_FEEDBACK_RESPONSE,
  TAILOR_RESUME_RESPONSE,
  RESUME_PARSE_RESPONSE,
} from "../fixtures/providers/responses.js";

let provider: ReturnType<typeof createProviderServer>;

export default async function globalSetup() {
  // Clean test database for isolation
  const testDataDir = path.resolve(process.cwd(), ".test-data");
  if (fs.existsSync(testDataDir)) {
    try {
      fs.rmSync(testDataDir, { recursive: true, force: true });
    } catch {
      // DB might be locked from a crashed run; delete individual files
      for (const f of fs.readdirSync(testDataDir)) {
        try { fs.unlinkSync(path.join(testDataDir, f)); } catch {}
      }
    }
  }

  provider = createProviderServer();

  // Route AI responses based on prompt content
  provider.addFixture({
    match: (body) => JSON.stringify(body).includes("ats-score") || JSON.stringify(body).includes("requirements"),
    response: ATS_ASSESSMENT_RESPONSE,
  });
  provider.addFixture({
    match: (body) => JSON.stringify(body).includes("cover letter") || JSON.stringify(body).includes("cover-letter"),
    response: COVER_LETTER_RESPONSE,
  });
  provider.addFixture({
    match: (body) => JSON.stringify(body).includes("study guide") || JSON.stringify(body).includes("study-guide"),
    response: STUDY_GUIDE_RESPONSE,
  });
  provider.addFixture({
    match: (body) => JSON.stringify(body).includes("lesson") || JSON.stringify(body).includes("study-content"),
    response: LESSON_RESPONSE,
  });
  provider.addFixture({
    match: (body) => JSON.stringify(body).includes("interview") || JSON.stringify(body).includes("mock-interview"),
    response: INTERVIEW_QUESTION_RESPONSE,
  });
  provider.addFixture({
    match: (body) => JSON.stringify(body).includes("feedback"),
    response: INTERVIEW_FEEDBACK_RESPONSE,
  });
  provider.addFixture({
    match: (body) => JSON.stringify(body).includes("tailor"),
    response: TAILOR_RESUME_RESPONSE,
  });
  provider.addFixture({
    match: (body) => JSON.stringify(body).includes("parse") || JSON.stringify(body).includes("resume"),
    response: RESUME_PARSE_RESPONSE,
  });

  provider.setDefault({ response: chatResponse("Default test response from mock provider") });
  const port = await provider.start(PROVIDER_PORT);
  process.env.E2E_PROVIDER_PORT = String(port);
  return async () => {
    await provider.stop();
  };
}
