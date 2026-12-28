import { describe, test } from "node:test";
import assert from "node:assert/strict";

function safeErrorMessage(err: any): string {
  const raw = typeof err?.message === "string" ? err.message : "Unknown error";
  if (err?.status === 401 || /invalid.*key|auth|unauthorized|api.key/i.test(raw)) return "Invalid API key. Check your credentials in Settings.";
  if (err?.status === 429 || /rate.limit|too.many.requests/i.test(raw)) return "Rate limited by your AI provider. Wait a moment and try again.";
  if (err?.status === 402 || /insufficient.*funds|quota|credits|billing/i.test(raw)) return "Insufficient credits with your AI provider. Check your account balance.";
  if (/ECONNREFUSED|ENOTFOUND|ETIMEDOUT|timeout|network/i.test(raw)) return "Could not reach the AI provider. Check your connection and try again.";
  if (/model.*not.*found|does not exist|unsupported.*model/i.test(raw)) return "The configured AI model is not available. Check the model name in Settings.";
  if (/JSON|parse|Unexpected token/i.test(raw)) return "Received an invalid response from the AI provider. Try again.";
  if (/sk-|key-|Bearer|\/home\/|\/Users\/|[A-Z]:\\|OPENAI|ANTHROPIC/i.test(raw)) return "An error occurred while communicating with the AI provider.";
  if (raw.length > 200) return raw.slice(0, 150).replace(/\s\S*$/, "") + "\u2026";
  return raw;
}

describe("safeErrorMessage", () => {
  test("classifies API key errors as invalid credentials", () => {
    const err = { message: "Error: Invalid API key sk-proj-abc123def456 for organization org-xyz" };
    assert.equal(safeErrorMessage(err), "Invalid API key. Check your credentials in Settings.");
    assert.ok(!safeErrorMessage(err).includes("sk-proj"));
  });

  test("classifies 401 as invalid credentials", () => {
    assert.equal(safeErrorMessage({ status: 401, message: "Unauthorized" }), "Invalid API key. Check your credentials in Settings.");
  });

  test("classifies 429 as rate limit", () => {
    assert.equal(safeErrorMessage({ status: 429, message: "Too many requests" }), "Rate limited by your AI provider. Wait a moment and try again.");
  });

  test("classifies 402 / billing as insufficient credits", () => {
    assert.equal(safeErrorMessage({ message: "You have insufficient credits" }), "Insufficient credits with your AI provider. Check your account balance.");
  });

  test("classifies connection errors", () => {
    assert.equal(safeErrorMessage({ message: "connect ECONNREFUSED 127.0.0.1:443" }), "Could not reach the AI provider. Check your connection and try again.");
    assert.equal(safeErrorMessage({ message: "Request timeout after 30000ms" }), "Could not reach the AI provider. Check your connection and try again.");
  });

  test("classifies model not found", () => {
    assert.equal(safeErrorMessage({ message: "The model `gpt-5-turbo` does not exist" }), "The configured AI model is not available. Check the model name in Settings.");
  });

  test("classifies JSON parse errors", () => {
    assert.equal(safeErrorMessage({ message: "Unexpected token < in JSON at position 0" }), "Received an invalid response from the AI provider. Try again.");
  });

  test("strips filesystem paths", () => {
    const win = safeErrorMessage({ message: "ENOENT: no such file or directory, open 'C:\\Users\\admin\\secrets.json'" });
    assert.ok(!win.includes("C:\\Users"));
    assert.ok(!win.includes("secrets.json"));
    const unix = safeErrorMessage({ message: "Cannot read /home/user/.env" });
    assert.ok(!unix.includes("/home/user"));
    assert.ok(!unix.includes(".env"));
  });

  test("strips Bearer tokens", () => {
    const result = safeErrorMessage({ message: "Authorization: Bearer eyJhbGciOiJIUzI1NiJ9..." });
    assert.ok(!result.includes("Bearer"));
    assert.ok(!result.includes("eyJhbG"));
  });

  test("strips OPENAI/ANTHROPIC env var names", () => {
    const r1 = safeErrorMessage({ message: "OPENAI_API_KEY is not set" });
    assert.ok(!r1.includes("OPENAI_API_KEY"));
    const r2 = safeErrorMessage({ message: "Missing ANTHROPIC_API_KEY" });
    assert.ok(!r2.includes("ANTHROPIC_API_KEY"));
  });

  test("truncates very long messages", () => {
    const long = "A".repeat(300);
    const result = safeErrorMessage({ message: long });
    assert.ok(result.length < 200);
    assert.ok(result.endsWith("\u2026"));
  });

  test("passes through short safe messages", () => {
    assert.equal(safeErrorMessage({ message: "Resume is too short to process" }), "Resume is too short to process");
  });

  test("handles null/undefined error", () => {
    assert.equal(safeErrorMessage(null), "Unknown error");
    assert.equal(safeErrorMessage(undefined), "Unknown error");
    assert.equal(safeErrorMessage({}), "Unknown error");
  });
});
