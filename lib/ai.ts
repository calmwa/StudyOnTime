export type AIMessage = { role: "system" | "user" | "assistant"; content: string };
export type AIProvider = "openai" | "gemini" | "ollama";

export interface AIOptions { maxOutputTokens?: number; reasoningEffort?: "low"; }
export interface AIResult {
  provider: AIProvider;
  text: string;
  model?: string;
  usage?: { inputTokens: number; outputTokens: number };
}

export class AIConfigurationError extends Error {}

export class AIProviderError extends Error {
  readonly status: number;
  readonly code: string | undefined;
  constructor(status: number, code?: string) {
    super(`OpenAI request failed (${status})${code ? `: ${code}` : ""}`);
    this.name = "AIProviderError";
    this.status = status;
    this.code = code;
  }
}

const AI_TIMEOUT_MS = 12_000;

export function configuredAIProvider(): AIProvider {
  const selected = (process.env.AI_PROVIDER || (process.env.NODE_ENV === "production" ? "openai" : "ollama")).toLowerCase();
  if (selected !== "openai" && selected !== "gemini" && selected !== "ollama") throw new AIConfigurationError("AI_PROVIDER must be openai, gemini, or ollama");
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

export async function generateAIResponse(messages: AIMessage[], requestedProvider?: AIProvider, options: AIOptions = {}): Promise<AIResult> {
  const configured = configuredAIProvider();
  if (requestedProvider && requestedProvider !== configured) throw new AIConfigurationError("The requested AI provider is not enabled");
  const selected = configured;
  const safeMessages = boundedMessages(messages);
  if (selected === "openai") return generateOpenAI(safeMessages, options);
  if (selected === "gemini") return generateGemini(safeMessages, options);
  return generateOllama(safeMessages, options);
}

/** Text-only Responses API: no remote tools or provider-side conversation storage. */
async function generateOpenAI(messages: AIMessage[], options: AIOptions): Promise<AIResult> {
  const key = process.env.OPENAI_API_KEY?.trim();
  if (!key) throw new AIConfigurationError("OPENAI_API_KEY is not configured");
  const model = process.env.OPENAI_MODEL?.trim() || "gpt-4.1-mini";
  const response = await fetch("https://api.openai.com/v1/responses", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
    body: JSON.stringify({ model, input: messages, store: false, max_output_tokens: options.maxOutputTokens ?? 4096,
      // Opt-in for the original GPT-5 family only; leave other models and features unchanged.
      ...(options.reasoningEffort && /^gpt-5(?:-(?:mini|nano))?(?:-\d{4}-\d{2}-\d{2})?$/.test(model) ? { reasoning: { effort: options.reasoningEffort } } : {}),
    }),
    redirect: "error",
    signal: AbortSignal.timeout(30_000),
  });
  // Never reflect a provider error body; it can include private request details.
  if (!response.ok) {
    let code: string | undefined;
    try {
      const errorBody = await response.json();
      const supplied = errorBody?.error?.code;
      if (["insufficient_quota", "rate_limit_exceeded", "invalid_api_key", "model_not_found"].includes(supplied)) code = supplied;
    } catch { /* Only a fixed allowlist of diagnostic codes is exposed. */ }
    throw new AIProviderError(response.status, code);
  }
  const data: { usage?: { input_tokens: number; output_tokens: number }; status?: string; error?: unknown; output?: { type?: string; content?: { type?: string; text?: unknown }[] }[] } = await response.json();
  if (data.status !== "completed" || data.error) throw new Error("OpenAI did not complete the response");
  const text = (Array.isArray(data.output) ? data.output : []).filter(item => item.type === "message")
    .flatMap(item => Array.isArray(item.content) ? item.content : [])
    .filter(part => part.type === "output_text" && typeof part.text === "string")
    .map(part => part.text as string).join("\n").trim();
  if (!text) throw new Error("OpenAI returned no response text");
  return { provider: "openai", text, model, usage: data.usage ? { inputTokens: data.usage.input_tokens, outputTokens: data.usage.output_tokens } : undefined };
}

async function generateGemini(messages: AIMessage[], options: AIOptions): Promise<AIResult> {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new AIConfigurationError("GEMINI_API_KEY is not configured");
  const model = process.env.GEMINI_MODEL || "gemini-2.5-flash";
  const contents = messages.filter((m) => m.role !== "system").map((m) => ({ role: m.role === "assistant" ? "model" : "user", parts: [{ text: m.content }] }));
  const system = messages.find((m) => m.role === "system")?.content;
  const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
    method: "POST", headers: { "Content-Type": "application/json", "x-goog-api-key": key },
    body: JSON.stringify({ generationConfig: { maxOutputTokens: options.maxOutputTokens ?? 4096 }, ...(system ? { systemInstruction: { parts: [{ text: system }] } } : {}), contents }),
    signal: AbortSignal.timeout(AI_TIMEOUT_MS),
  });
  if (!response.ok) throw new Error(`Gemini request failed (${response.status})`);
  const data = await response.json();
  const text = data?.candidates?.[0]?.content?.parts?.map((part: { text?: string }) => part.text || "").join("").trim();
  if (!text) throw new Error("Gemini returned no response text");
  return { provider: "gemini", text, model, usage: data.usageMetadata ? { inputTokens: data.usageMetadata.promptTokenCount ?? 0, outputTokens: data.usageMetadata.candidatesTokenCount ?? 0 } : undefined };
}

async function generateOllama(messages: AIMessage[], options: AIOptions): Promise<AIResult> {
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
    body: JSON.stringify({ model, messages, stream: false, options: { num_predict: options.maxOutputTokens ?? 4096 } }),
    signal: AbortSignal.timeout(AI_TIMEOUT_MS),
  });
  if (!response.ok) throw new Error(`Ollama request failed (${response.status})`);
  const data = await response.json();
  const text = data?.message?.content?.trim();
  if (!text) throw new Error("Ollama returned no response text");
  return { provider: "ollama", text, model, usage: typeof data.prompt_eval_count === "number" ? { inputTokens: data.prompt_eval_count, outputTokens: data.eval_count ?? 0 } : undefined };
}
