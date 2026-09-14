import { loadEnvConfig } from "@next/env";
import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";

async function main() {
  if (process.argv.includes("--production")) Object.assign(process.env, { NODE_ENV: "production" });
  loadEnvConfig(process.cwd(), !process.argv.includes("--production"));
  const { storeDocument, downloadDocument, deleteStoredDocument } = await import("../lib/storage");
  const { generateAIResponse, configuredAIProvider, AIProviderError } = await import("../lib/ai");
  let failures = 0;
  if (process.env.STORAGE_PROVIDER !== "s3") {
    console.log("Storage: hosted S3/R2 configuration is missing."); failures++;
  } else {
    const user = `service-check-${randomUUID()}`, document = randomUUID();
    const bytes = Buffer.from("Academic Copilot disposable storage verification.");
    let storedPath: string | undefined;
    let stage = "upload";
    try {
      storedPath = await storeDocument(user, document, bytes, "text/plain");
      stage = "signed download URL";
      const download = await downloadDocument(user, storedPath, "verification.txt");
      const location = download.headers.get("location");
      assert.ok(location, "Expected a signed storage URL");
      stage = "signed download HTTP status";
      const response = await fetch(location, { redirect: "error", signal: AbortSignal.timeout(15_000) });
      assert.equal(response.status, 200);
      stage = "downloaded content";
      assert.equal(await response.text(), bytes.toString());
      const unsigned = new URL(location); unsigned.search = "";
      const anonymous = await fetch(unsigned, { redirect: "error", signal: AbortSignal.timeout(15_000) });
      stage = `unsigned access (HTTP ${anonymous.status})`;
      assert.ok([400, 401, 403, 404].includes(anonymous.status), "Unsigned object request must be denied");
      console.log("Storage: put, signed download, content comparison, and unsigned-access rejection passed.");
      console.log("Storage: separately verify that R2 public development URLs and public custom domains are disabled in Cloudflare.");
    } catch (error: any) {
      console.log(`Storage: failed at ${stage} (${error.$metadata?.httpStatusCode || error.code || error.name || "unknown"}${typeof error.actual === "number" ? `, received ${error.actual}` : ""}). Verify endpoint, bucket, and scoped credentials.`); failures++;
    } finally {
      if (storedPath) {
        try { await deleteStoredDocument(user, storedPath); console.log("Storage: disposable object deleted."); }
        catch { console.log("Storage: test-object cleanup failed; inspect the documents prefix before retrying."); failures++; }
      }
    }
  }
  let selectedProvider = "unknown";
  try {
    selectedProvider = configuredAIProvider();
    const result = await generateAIResponse([{ role: "user", content: "Reply with one short sentence confirming that you can respond. No personal data is included in this test." }]);
    console.log(`AI: ${result.provider} generated non-empty text within the application timeout.`);
  } catch (error: any) {
    console.log(`AI: failed (${error.name || "unknown"}). ${error instanceof AIProviderError ? error.message + ". " : ""} ${selectedProvider === "openai" && !process.env.OPENAI_API_KEY ? "OPENAI_API_KEY is missing." : selectedProvider === "gemini" && !process.env.GEMINI_API_KEY ? "GEMINI_API_KEY is missing." : "Check provider configuration, model availability, and quota."}`); failures++;
  }
  console.log("Canvas: connect your own account in Settings and compare assignments, dates, grades and missing-resource warnings with Canvas. Fixture tests do not verify school permissions.");
  process.exitCode = failures ? 1 : 0;
}
main().catch(() => { console.error("Service verification could not start. Check private environment configuration."); process.exitCode = 1; });
