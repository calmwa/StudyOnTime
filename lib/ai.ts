export type AIMessage = { role: "system" | "user" | "assistant"; content: string };
export type AIProvider = "openai" | "gemini" | "ollama";

export interface AIOptions { model?: string; maxOutputTokens?: number; timeoutMs?: number; reasoningEffort?: "minimal" | "low"; jsonSchema?: { name: string; schema: Record<string, unknown> }; }
export interface AIResult {
  provider: AIProvider;
  text: string;
  model?: string;
  usage?: { inputTokens: number; outputTokens: number };
}

export class AIConfigurationError extends Error {}

/** Only validated counters cross the error boundary; never partial model text. */
export class AIResponseError extends Error {
  readonly model: string;
  readonly reason?: "output_limit" | "incomplete" | "failed" | "empty";
  readonly usage?: { inputTokens?: number; outputTokens?: number };
  constructor(message: string, model: string, usage?: { inputTokens?: number; outputTokens?: number }, reason?: AIResponseError["reason"]) {
    super(message); this.name = "AIResponseError"; this.model = model; this.usage = usage; this.reason = reason;
  }
}
export function reportedAITokens(value: unknown): number | undefined {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0 && value <= 2147483647 ? value : undefined;
}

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

export function configuredAIModel(provider: AIProvider = configuredAIProvider()): string {
  if (provider === "openai") return process.env.OPENAI_MODEL?.trim() || "gpt-4.1-mini";
  if (provider === "gemini") return process.env.GEMINI_MODEL || "gemini-2.5-flash";
  return process.env.OLLAMA_MODEL || "llama3.2";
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
  const model = options.model?.trim() || configuredAIModel("openai");
  if (!/^[a-zA-Z0-9][a-zA-Z0-9._:-]{0,190}$/.test(model)) throw new AIConfigurationError("Invalid server model configuration");
  const timeout = options.timeoutMs ?? 30_000;
  if (!Number.isInteger(timeout) || timeout < 1000 || timeout > 90_000) throw new AIConfigurationError("AI timeout must be between 1000 and 90000 ms");
  const response = await fetch("https://api.openai.com/v1/responses", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
    body: JSON.stringify({ model, input: messages, store: false, max_output_tokens: options.maxOutputTokens ?? 4096,
      ...(options.jsonSchema ? { text: { format: { type: "json_schema", name: options.jsonSchema.name, schema: options.jsonSchema.schema, strict: true } } } : {}),
      // Original GPT-5 supports minimal/low; later GPT-5 families support low.
      ...(options.reasoningEffort && (/^gpt-5(?:-(?:mini|nano))?(?:-\d{4}-\d{2}-\d{2})?$/.test(model) || options.reasoningEffort === "low" && /^gpt-5\.\d+(?:-(?:mini|nano))?(?:-\d{4}-\d{2}-\d{2})?$/.test(model)) ? { reasoning: { effort: options.reasoningEffort } } : {}),
    }),
    redirect: "error",
    signal: AbortSignal.timeout(timeout),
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
  const data: { usage?: { input_tokens: number; output_tokens: number }; status?: string; incomplete_details?: { reason?: string }; error?: unknown; output?: { type?: string; content?: { type?: string; text?: unknown }[] }[] } = await response.json();
  const usage = { inputTokens: reportedAITokens(data.usage?.input_tokens), outputTokens: reportedAITokens(data.usage?.output_tokens) };
  if (data.status !== "completed" || data.error) throw new AIResponseError("OpenAI did not complete the response", model, usage, data.status === "incomplete" ? data.incomplete_details?.reason === "max_output_tokens" ? "output_limit" : "incomplete" : "failed");
  const text = (Array.isArray(data.output) ? data.output : []).filter(item => item.type === "message")
    .flatMap(item => Array.isArray(item.content) ? item.content : [])
    .filter(part => part.type === "output_text" && typeof part.text === "string")
    .map(part => part.text as string).join("\n").trim();
  if (!text) throw new AIResponseError("OpenAI returned no response text", model, usage, "empty");
  return { provider: "openai", text, model, usage: data.usage ? { inputTokens: data.usage.input_tokens, outputTokens: data.usage.output_tokens } : undefined };
}

async function generateGemini(messages: AIMessage[], options: AIOptions): Promise<AIResult> {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new AIConfigurationError("GEMINI_API_KEY is not configured");
  const model = configuredAIModel("gemini");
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
  const model = configuredAIModel("ollama");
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
