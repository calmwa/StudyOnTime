export type AIMessage = { role: "system" | "user" | "assistant"; content: string };
export type AIProvider = "gemini" | "ollama";

export class AIConfigurationError extends Error {}

const AI_TIMEOUT_MS = 12_000;

function provider(): AIProvider {
  const selected = (process.env.AI_PROVIDER || (process.env.NODE_ENV === "production" ? "gemini" : "ollama")).toLowerCase();
  if (selected !== "gemini" && selected !== "ollama") throw new AIConfigurationError("AI_PROVIDER must be gemini or ollama");
  if (process.env.NODE_ENV === "production" && selected === "ollama") {
    const base = (process.env.OLLAMA_BASE_URL || "").replace(/\/$/, "");
    if (!base.startsWith("https://") || /^(https?:\/\/)?(localhost|127\.|\[::1\])/i.test(base)) {
      throw new AIConfigurationError("Production Ollama requires a secure hosted HTTPS endpoint; localhost Ollama is not accessible in production.");
    }
  }
  return selected as AIProvider;
}

function boundedMessages(messages: AIMessage[]): AIMessage[] {
  if (!Array.isArray(messages) || messages.length === 0 || messages.length > 30) throw new Error("messages must contain 1-30 items");
  let total = 0;
  return messages.map((message) => {
    if (!message || !["system", "user", "assistant"].includes(message.role) || typeof message.content !== "string" || !message.content.trim() || message.content.length > 20_000) {
      throw new Error("Each message must have a valid role and non-empty content under 20,000 characters");
    }
    total += message.content.length;
    if (total > 100_000) throw new Error("Conversation exceeds 100,000 characters");
    return { role: message.role, content: message.content.trim() };
  });
}

export async function generateAIResponse(messages: AIMessage[], requestedProvider?: AIProvider): Promise<{ provider: AIProvider; text: string }> {
  const configured = provider();
  if (requestedProvider && requestedProvider !== configured) throw new AIConfigurationError("The requested AI provider is not enabled");
  const selected = configured;
  const safeMessages = boundedMessages(messages);
  if (selected === "gemini") return generateGemini(safeMessages);
  return generateOllama(safeMessages);
}

async function generateGemini(messages: AIMessage[]): Promise<{ provider: AIProvider; text: string }> {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new AIConfigurationError("GEMINI_API_KEY is not configured");
  const model = process.env.GEMINI_MODEL || "gemini-2.5-flash";
  const contents = messages.filter((m) => m.role !== "system").map((m) => ({ role: m.role === "assistant" ? "model" : "user", parts: [{ text: m.content }] }));
  const system = messages.find((m) => m.role === "system")?.content;
  const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
    method: "POST", headers: { "Content-Type": "application/json", "x-goog-api-key": key },
    body: JSON.stringify({ ...(system ? { systemInstruction: { parts: [{ text: system }] } } : {}), contents }),
    signal: AbortSignal.timeout(AI_TIMEOUT_MS),
  });
  if (!response.ok) throw new Error(`Gemini request failed (${response.status})`);
  const data = await response.json();
  const text = data?.candidates?.[0]?.content?.parts?.map((part: { text?: string }) => part.text || "").join("").trim();
  if (!text) throw new Error("Gemini returned no response text");
  return { provider: "gemini", text };
}

async function generateOllama(messages: AIMessage[]): Promise<{ provider: AIProvider; text: string }> {
  const rawBase = process.env.OLLAMA_BASE_URL || (process.env.NODE_ENV === "production" ? "" : "http://127.0.0.1:11434");
  const base = rawBase.replace(/\/$/, "");
  if (process.env.NODE_ENV === "production") {
    if (!base.startsWith("https://") || /^(https?:\/\/)?(localhost|127\.|\[::1\])/i.test(base)) {
      throw new AIConfigurationError("Production Ollama requires a secure hosted HTTPS endpoint; localhost Ollama is not accessible in production.");
    }
  }
  const model = process.env.OLLAMA_MODEL || "llama3.2";
  const response = await fetch(`${base}/api/chat`, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ model, messages, stream: false }),
    signal: AbortSignal.timeout(AI_TIMEOUT_MS),
  });
  if (!response.ok) throw new Error(`Ollama request failed (${response.status})`);
  const data = await response.json();
  const text = data?.message?.content?.trim();
  if (!text) throw new Error("Ollama returned no response text");
  return { provider: "ollama", text };
}
