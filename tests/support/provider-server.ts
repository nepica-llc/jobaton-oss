import http from "node:http";

export interface ProviderFixture {
  match?: (body: any) => boolean;
  status?: number;
  delay?: number;
  response: any;
  headers?: Record<string, string>;
}

const DEFAULT_CHAT_RESPONSE = {
  id: "chatcmpl-test-001",
  object: "chat.completion",
  created: Math.floor(Date.now() / 1000),
  model: "test-model",
  choices: [{ index: 0, message: { role: "assistant", content: "Test response" }, finish_reason: "stop" }],
  usage: { prompt_tokens: 10, completion_tokens: 5, total_tokens: 15 },
};

export function createProviderServer() {
  const fixtures: ProviderFixture[] = [];
  const requests: { url: string; method: string; body: any; headers: Record<string, string> }[] = [];
  let defaultFixture: ProviderFixture = { response: DEFAULT_CHAT_RESPONSE };

  const server = http.createServer(async (req, res) => {
    const chunks: Buffer[] = [];
    for await (const chunk of req) chunks.push(chunk as Buffer);
    const rawBody = Buffer.concat(chunks).toString();
    let body: any = {};
    try { body = JSON.parse(rawBody); } catch {}

    requests.push({
      url: req.url || "",
      method: req.method || "GET",
      body,
      headers: req.headers as Record<string, string>,
    });

    // Control endpoints for test-time fixture manipulation
    if (req.url === "/__control/delay" && req.method === "POST") {
      const ms = body.delay || 0;
      defaultFixture = { ...defaultFixture, delay: ms };
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ ok: true, delay: ms }));
      return;
    }
    if (req.url === "/__control/reset" && req.method === "POST") {
      defaultFixture = { response: DEFAULT_CHAT_RESPONSE };
      requests.length = 0;
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ ok: true }));
      return;
    }
    if (req.url === "/__control/error" && req.method === "POST") {
      defaultFixture = { status: body.status || 500, response: { error: { message: body.message || "Test error", type: body.type || "server_error" } } };
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ ok: true }));
      return;
    }

    if (req.url === "/v1/models" || req.url === "/models") {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ data: [{ id: "test-model", object: "model" }] }));
      return;
    }

    const fixture = fixtures.find(f => !f.match || f.match(body)) || defaultFixture;

    if (fixture.delay) await new Promise(r => setTimeout(r, fixture.delay));

    const status = fixture.status || 200;
    const headers: Record<string, string> = { "Content-Type": "application/json", ...fixture.headers };
    res.writeHead(status, headers);

    const responseBody = typeof fixture.response === "function" ? fixture.response(body) : fixture.response;
    res.end(typeof responseBody === "string" ? responseBody : JSON.stringify(responseBody));
  });

  return {
    server,
    requests,
    start: (port = 0): Promise<number> =>
      new Promise((resolve, reject) => {
        server.listen(port, "127.0.0.1", () => {
          const addr = server.address();
          resolve(typeof addr === "object" && addr ? addr.port : 0);
        });
        server.on("error", reject);
      }),
    stop: (): Promise<void> =>
      new Promise(resolve => {
        server.closeAllConnections();
        server.close(() => resolve());
        setTimeout(resolve, 2000);
      }),
    setDefault(fixture: ProviderFixture) { defaultFixture = fixture; },
    addFixture(fixture: ProviderFixture) { fixtures.push(fixture); },
    clearFixtures() { fixtures.length = 0; defaultFixture = { response: DEFAULT_CHAT_RESPONSE }; },
    clearRequests() { requests.length = 0; },
    getRequests() { return [...requests]; },
  };
}

export function chatResponse(content: string, model = "test-model") {
  return {
    id: `chatcmpl-${Date.now()}`,
    object: "chat.completion",
    created: Math.floor(Date.now() / 1000),
    model,
    choices: [{ index: 0, message: { role: "assistant", content }, finish_reason: "stop" }],
    usage: { prompt_tokens: 10, completion_tokens: 20, total_tokens: 30 },
  };
}

export function errorResponse(status: number, message: string, type = "invalid_request_error") {
  return { status, response: { error: { message, type, code: null } } };
}
