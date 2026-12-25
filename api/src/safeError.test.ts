import { describe, test, expect } from "vitest";

// Extract the function inline since it's not exported; test the patterns directly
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

describe("safeErrorMessage", () => {
  test("classifies API key errors as invalid credentials", () => {
    const err = { message: "Error: Invalid API key sk-proj-abc123def456 for organization org-xyz" };
    expect(safeErrorMessage(err)).toBe("Invalid API key. Check your credentials in Settings.");
    expect(safeErrorMessage(err)).not.toContain("sk-proj");
  });

  test("classifies 401 as invalid credentials", () => {
    expect(safeErrorMessage({ status: 401, message: "Unauthorized" })).toBe("Invalid API key. Check your credentials in Settings.");
  });

  test("classifies 429 as rate limit", () => {
    expect(safeErrorMessage({ status: 429, message: "Too many requests" })).toBe("Rate limited by your AI provider. Wait a moment and try again.");
  });

  test("classifies 402 / billing as insufficient credits", () => {
    expect(safeErrorMessage({ message: "You have insufficient credits" })).toBe("Insufficient credits with your AI provider. Check your account balance.");
  });

  test("classifies connection errors", () => {
    expect(safeErrorMessage({ message: "connect ECONNREFUSED 127.0.0.1:443" })).toBe("Could not reach the AI provider. Check your connection and try again.");
    expect(safeErrorMessage({ message: "Request timeout after 30000ms" })).toBe("Could not reach the AI provider. Check your connection and try again.");
  });

  test("classifies model not found", () => {
    expect(safeErrorMessage({ message: "The model `gpt-5-turbo` does not exist" })).toBe("The configured AI model is not available. Check the model name in Settings.");
  });

  test("classifies JSON parse errors", () => {
    expect(safeErrorMessage({ message: "Unexpected token < in JSON at position 0" })).toBe("Received an invalid response from the AI provider. Try again.");
  });

  test("strips filesystem paths", () => {
    const win = safeErrorMessage({ message: "ENOENT: no such file or directory, open 'C:\\Users\\admin\\secrets.json'" });
    expect(win).not.toContain("C:\\Users");
    expect(win).not.toContain("secrets.json");
    const unix = safeErrorMessage({ message: "Cannot read /home/user/.env" });
    expect(unix).not.toContain("/home/user");
    expect(unix).not.toContain(".env");
  });

  test("strips Bearer tokens", () => {
    const result = safeErrorMessage({ message: "Authorization: Bearer eyJhbGciOiJIUzI1NiJ9..." });
    expect(result).not.toContain("Bearer");
    expect(result).not.toContain("eyJhbG");
  });

  test("strips OPENAI/ANTHROPIC env var names", () => {
    const r1 = safeErrorMessage({ message: "OPENAI_API_KEY is not set" });
    expect(r1).not.toContain("OPENAI_API_KEY");
    const r2 = safeErrorMessage({ message: "Missing ANTHROPIC_API_KEY" });
    expect(r2).not.toContain("ANTHROPIC_API_KEY");
  });

  test("truncates very long messages", () => {
    const long = "A".repeat(300);
    const result = safeErrorMessage({ message: long });
    expect(result.length).toBeLessThan(200);
    expect(result.endsWith("…")).toBe(true);
  });

  test("passes through short safe messages", () => {
    expect(safeErrorMessage({ message: "Resume is too short to process" })).toBe("Resume is too short to process");
  });

  test("handles null/undefined error", () => {
    expect(safeErrorMessage(null)).toBe("Unknown error");
    expect(safeErrorMessage(undefined)).toBe("Unknown error");
    expect(safeErrorMessage({})).toBe("Unknown error");
  });
});
