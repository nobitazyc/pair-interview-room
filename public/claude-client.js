// Browser side of the Claude connection.
// The page calls window.claude.use("sample") and then sample.json(input, options).
// This file sends those requests to the local server (server.js), which adds your
// API key and forwards them to the Claude API. The key never reaches the browser.
(() => {
  class ClaudeError extends Error {
    constructor(code, message) { super(message || code); this.code = code; }
  }

  // Pull the first JSON object out of a reply, ignoring code fences or stray text.
  function parseJson(text) {
    const cleaned = String(text || "").replace(/```(?:json)?/gi, "").trim();
    try { return JSON.parse(cleaned); } catch {}
    const start = cleaned.indexOf("{");
    const end = cleaned.lastIndexOf("}");
    if (start !== -1 && end > start) {
      try { return JSON.parse(cleaned.slice(start, end + 1)); } catch {}
    }
    throw new ClaudeError("invalid_json", "The reply was not valid JSON.");
  }

  async function call(input, options = {}) {
    const body = {
      messages: typeof input === "string" ? [{ role: "user", content: input }] : input,
      effort: options.effort || "low",
      tier: options.modelTier || "default",
    };
    let res;
    try {
      res = await fetch("/api/claude", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
    } catch {
      throw new ClaudeError("no_server");
    }
    let data = {};
    try { data = await res.json(); } catch {}
    if (!res.ok) throw new ClaudeError(data.code || "error", data.error);
    return data.text || "";
  }

  const sample = {
    text: (input, options) => call(input, options),
    json: async (input, options) => parseJson(await call(input, options)),
  };

  window.claude = {
    use: async (name) => (name === "sample" ? sample : null),
  };

  // Lets the page show a helpful message before the first request.
  window.claudeStatus = async () => {
    try {
      const res = await fetch("/api/status");
      const data = await res.json();
      return { server: true, hasKey: !!data.hasKey, model: data.model };
    } catch {
      return { server: false, hasKey: false };
    }
  };
})();
