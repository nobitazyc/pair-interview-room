// Pair Interview Room: a tiny local server with no dependencies.
// It serves the page in ./public and forwards the interviewer's requests to the
// Claude API using the key in your .env file. Run it with: npm start
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");

// ---------- config ----------
loadEnv(path.join(__dirname, ".env"));
const API_KEY = (process.env.ANTHROPIC_API_KEY || "").trim();
const MODEL = process.env.CLAUDE_MODEL || "claude-sonnet-5-5";
const MODEL_COMPLEX = process.env.CLAUDE_MODEL_SCORING || MODEL;
const BASE_URL = (process.env.ANTHROPIC_BASE_URL || "https://api.anthropic.com").replace(/\/$/, "");
const PORT = Number(process.env.PORT) || 5173;
const HOST = process.env.HOST || "127.0.0.1";
const PUBLIC_DIR = path.join(__dirname, "public");
const MAX_BODY = 2 * 1024 * 1024;

const SYSTEM =
  "You are part of an interview practice app. Follow the instructions in the conversation. " +
  "When asked to reply with JSON, reply with only that JSON object: no code fences and no text before or after it.";

const MAX_TOKENS = { low: 1500, medium: 3000, high: 4000 };

// ---------- server ----------
const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon",
};

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://${req.headers.host || "localhost"}`);

    if (req.method === "GET" && url.pathname === "/api/status") {
      return sendJson(res, 200, { hasKey: Boolean(API_KEY), model: MODEL });
    }

    if (req.method === "POST" && url.pathname === "/api/claude") {
      return await handleClaude(req, res);
    }

    if (req.method === "GET" || req.method === "HEAD") {
      return serveStatic(url.pathname, res);
    }

    sendJson(res, 405, { error: "Method not allowed" });
  } catch (err) {
    console.error(err);
    if (!res.headersSent) sendJson(res, 500, { code: "error", error: "Unexpected server error." });
  }
});

server.listen(PORT, HOST, () => {
  console.log(`\nPair Interview Room is running at http://localhost:${PORT}`);
  console.log(API_KEY ? `Using model ${MODEL}` : "No ANTHROPIC_API_KEY found. Add it to .env and restart.");
  console.log("Press Ctrl+C to stop.\n");
});

// ---------- Claude ----------
async function handleClaude(req, res) {
  if (!API_KEY) return sendJson(res, 400, { code: "no_key", error: "ANTHROPIC_API_KEY is not set." });

  let body;
  try {
    body = JSON.parse(await readBody(req));
  } catch {
    return sendJson(res, 400, { code: "error", error: "Request body must be JSON." });
  }

  const messages = normalizeMessages(body.messages);
  if (!messages.length) return sendJson(res, 400, { code: "error", error: "No messages to send." });

  const complex = body.tier === "complex";
  const payload = {
    model: complex ? MODEL_COMPLEX : MODEL,
    max_tokens: complex ? MAX_TOKENS.high : MAX_TOKENS[body.effort] || MAX_TOKENS.low,
    system: SYSTEM,
    messages,
  };

  let upstream;
  try {
    upstream = await fetch(`${BASE_URL}/v1/messages`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-api-key": API_KEY,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify(payload),
    });
  } catch (err) {
    console.error("Could not reach the Claude API:", err.message);
    return sendJson(res, 502, { code: "error", error: "Could not reach the Claude API." });
  }

  const data = await upstream.json().catch(() => ({}));
  if (!upstream.ok) {
    const message = data?.error?.message || `Claude API error ${upstream.status}`;
    console.error(`Claude API ${upstream.status}: ${message}`);
    const code =
      upstream.status === 401 || upstream.status === 403 ? "auth"
      : upstream.status === 429 ? "rate_limited"
      : upstream.status === 529 ? "overloaded"
      : "error";
    return sendJson(res, upstream.status, { code, error: message });
  }

  const text = (data.content || [])
    .filter((block) => block.type === "text")
    .map((block) => block.text)
    .join("");
  sendJson(res, 200, { text });
}

// The API expects the conversation to start with a user turn and to alternate roles.
// Merge any back-to-back turns from the same role.
function normalizeMessages(input) {
  if (!Array.isArray(input)) return [];
  const out = [];
  for (const m of input) {
    if (!m || (m.role !== "user" && m.role !== "assistant")) continue;
    const content = typeof m.content === "string" ? m.content : JSON.stringify(m.content);
    if (!content.trim()) continue;
    const prev = out[out.length - 1];
    if (prev && prev.role === m.role) prev.content += "\n\n" + content;
    else out.push({ role: m.role, content });
  }
  while (out.length && out[0].role !== "user") out.shift();
  return out;
}

// ---------- helpers ----------
function serveStatic(pathname, res) {
  const rel = pathname === "/" ? "/index.html" : decodeURIComponent(pathname);
  const file = path.normalize(path.join(PUBLIC_DIR, rel));
  if (!file.startsWith(PUBLIC_DIR + path.sep)) return sendJson(res, 403, { error: "Forbidden" });
  fs.readFile(file, (err, buf) => {
    if (err) {
      res.writeHead(404, { "content-type": "text/plain; charset=utf-8" });
      return res.end("Not found");
    }
    res.writeHead(200, {
      "content-type": TYPES[path.extname(file)] || "application/octet-stream",
      "cache-control": "no-store",
    });
    res.end(buf);
  });
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY) {
        reject(new Error("Body too large"));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    req.on("error", reject);
  });
}

function sendJson(res, status, obj) {
  res.writeHead(status, { "content-type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(obj));
}

// Minimal .env reader: KEY=value per line, # for comments, optional quotes.
function loadEnv(file) {
  let text;
  try {
    text = fs.readFileSync(file, "utf8");
  } catch {
    return;
  }
  for (const line of text.split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/);
    if (!m || line.trim().startsWith("#")) continue;
    let value = m[2];
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    if (!(m[1] in process.env)) process.env[m[1]] = value;
  }
}
