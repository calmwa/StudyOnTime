import { loadEnvConfig } from "@next/env";

async function main() {
  const production = process.argv.includes("--production");
  if (production) Object.assign(process.env, { NODE_ENV: "production" });
  loadEnvConfig(process.cwd(), !production);
  const { generateAIResponse, AIConfigurationError, AIProviderError } = await import("../lib/ai");
  try {
    const result = await generateAIResponse([{ role: "user", content: "Reply with one short sentence confirming that you can respond. This is a synthetic connectivity check, with no student data." }]);
    console.log(`AI: ${result.provider} returned a complete, non-empty response.`);
  } catch (error) {
    console.error(error instanceof AIConfigurationError || error instanceof AIProviderError ? `AI: ${error.message}. Verify the OpenAI project key, billing/quota, and model access.` : "AI: connectivity check failed. Verify the API key, model access, billing, and quota.");
    process.exitCode = 1;
  }
}
main().catch(() => { console.error("AI: could not load server configuration."); process.exitCode = 1; });
