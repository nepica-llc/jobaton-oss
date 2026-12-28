import * as fs from "fs";
import * as net from "net";
import * as path from "path";
import { spawn, execSync, type ChildProcess } from "child_process";
import { createProviderServer, chatResponse } from "./provider-server.js";
import { API_PORT, WEB_PORT, PROVIDER_PORT } from "./application.js";
import {
  JOB_PARSE_RESPONSE,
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

function waitForPort(port: number, timeout = 15000): Promise<void> {
  const start = Date.now();
  return new Promise((resolve, reject) => {
    function tryConnect() {
      if (Date.now() - start > timeout) return reject(new Error(`Port ${port} not ready within ${timeout}ms`));
      const socket = new net.Socket();
      socket.once("connect", () => { socket.destroy(); resolve(); });
      socket.once("error", () => { setTimeout(tryConnect, 200); });
      socket.connect(port, "localhost");
    }
    tryConnect();
  });
}

function killProc(proc: ChildProcess) {
  if (!proc.pid) return;
  try {
    if (process.platform === "win32") {
      execSync(`taskkill /PID ${proc.pid} /T /F`, { timeout: 3000, stdio: "ignore" });
    } else {
      process.kill(proc.pid, "SIGKILL");
    }
  } catch {}
}

// Only used at startup to clear leftovers from a crashed prior run on these test-specific ports
function killPortListeners(port: number) {
  try {
    if (process.platform === "win32") {
      const out = execSync(`netstat -ano | findstr :${port} | findstr LISTEN`, { encoding: "utf8", timeout: 3000 });
      for (const line of out.trim().split("\n")) {
        const pid = line.trim().split(/\s+/).pop();
        if (pid && pid !== "0") {
          try { execSync(`taskkill /PID ${pid} /T /F`, { timeout: 3000, stdio: "ignore" }); } catch {}
        }
      }
    } else {
      execSync(`lsof -ti tcp:${port} -s tcp:listen | xargs -r kill -9`, { timeout: 3000, stdio: "ignore" });
    }
  } catch {}
}

const PROJECT_ROOT = process.env.PW_PROJECT_ROOT || path.resolve(__dirname, "../..");

export default async function globalSetup() {
  const testDataDir = path.resolve(PROJECT_ROOT, ".test-data");
  if (fs.existsSync(testDataDir)) {
    try {
      fs.rmSync(testDataDir, { recursive: true, force: true });
    } catch {
      for (const f of fs.readdirSync(testDataDir)) {
        try { fs.unlinkSync(path.join(testDataDir, f)); } catch {}
      }
    }
  }

  // Kill any leftover listeners from crashed prior runs
  killPortListeners(API_PORT);
  killPortListeners(WEB_PORT);

  // Start mock AI provider
  provider = createProviderServer();

  provider.addFixture({
    match: (body) => JSON.stringify(body).includes("company") && JSON.stringify(body).includes("facts"),
    response: chatResponse(JSON.stringify({ facts: ["Founded in 2020", "Based in San Francisco", "Series B funded", "250+ employees", "Cloud infrastructure platform", "Known for developer-first culture", "Recent expansion into AI/ML", "Strong engineering team focus"] })),
  });
  provider.addFixture({
    match: (body) => JSON.stringify(body).includes("extract") && JSON.stringify(body).includes("job posting"),
    response: JOB_PARSE_RESPONSE,
  });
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

  // Capture stderr for diagnostics on startup failure
  function collectStderr(proc: ChildProcess): () => string {
    const chunks: string[] = [];
    proc.stderr?.on("data", (d: Buffer) => chunks.push(d.toString()));
    proc.stdout?.resume();
    return () => chunks.join("").slice(-2000);
  }

  // Start API server (pipe stdio to prevent buffer backpressure stall)
  const apiProc = spawn("node", ["--import", "tsx", path.join(PROJECT_ROOT, "api/src/index.ts")], {
    cwd: PROJECT_ROOT,
    env: { ...process.env, API_PORT: String(API_PORT), DATA_DIR: testDataDir, HOST: "127.0.0.1", NODE_ENV: "test" },
    stdio: ["ignore", "pipe", "pipe"],
  });
  const apiStderr = collectStderr(apiProc);

  // Start Vite dev server (pipe stdio to prevent buffer backpressure stall)
  const viteBin = path.resolve(PROJECT_ROOT, "node_modules/vite/bin/vite.js");
  const viteProc = spawn("node", [viteBin, "--port", String(WEB_PORT), "--strictPort"], {
    cwd: path.resolve(PROJECT_ROOT, "web"),
    env: { ...process.env, API_PORT: String(API_PORT) },
    stdio: ["ignore", "pipe", "pipe"],
  });
  const viteStderr = collectStderr(viteProc);

  const startupTimeout = process.env.CI ? 60000 : 30000;
  try {
    await Promise.all([waitForPort(API_PORT, startupTimeout), waitForPort(WEB_PORT, startupTimeout)]);
  } catch (err) {
    console.error(`[global-setup] Server startup failed.\n  API stderr: ${apiStderr()}\n  Vite stderr: ${viteStderr()}`);
    throw err;
  }

  return async () => {
    killProc(apiProc);
    killProc(viteProc);
    await provider.stop();
  };
}
