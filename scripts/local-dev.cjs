const { spawn } = require("node:child_process");
const { mkdirSync, mkdtempSync, rmSync } = require("node:fs");
const path = require("node:path");

const projectRoot = path.resolve(__dirname, "..");
const smoke = process.argv.includes("--smoke");
const port = Number(smoke ? process.env.LOCAL_BROWSER_PORT || 3100 : process.env.LOCAL_PORT || 3001);
if (!Number.isInteger(port) || port < 1024 || port > 65535) {
  console.error("LOCAL_PORT must be an integer between 1024 and 65535.");
  process.exit(1);
}

const localRoot = path.join(projectRoot, ".local-test");
mkdirSync(localRoot, { recursive: true });
const browserRoot = smoke ? mkdtempSync(path.join(localRoot, "browser-run-")) : null;

// Explicit process values take precedence over Next's .env files. Empty strings
// are deliberate: deleting these variables would let hosted credentials reload.
const env = {
  ...process.env,
  NODE_ENV: "development",
  LOCAL_DEV_MODE: smoke ? "browser" : "demo",
  NEXT_TELEMETRY_DISABLED: "1",
  DATABASE_URL: "",
  DIRECT_URL: "",
  SHADOW_DATABASE_URL: "",
  SQLITE_PATH: path.join(browserRoot || localRoot, smoke ? "browser.sqlite" : "demo.sqlite"),
  AUTH_DEV_USER_ID: smoke ? "local-browser-student" : "local-demo-student",
  AUTH_SESSION_SECRET: "local-demo-session-secret-never-use-in-production",
  NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY: "",
  CLERK_SECRET_KEY: "",
  CLERK_JWT_KEY: "",
  STORAGE_PROVIDER: "local",
  S3_ENDPOINT: "",
  S3_BUCKET: "",
  S3_ACCESS_KEY_ID: "",
  S3_SECRET_ACCESS_KEY: "",
  AI_PROVIDER: "ollama",
  GEMINI_API_KEY: "",
  OPENAI_API_KEY: "",
  // Port 1 is rejected by fetch, so smoke tests always exercise the offline
  // fallback without depending on whether a developer has Ollama running.
  OLLAMA_BASE_URL: smoke ? "http://127.0.0.1:1" : "http://127.0.0.1:11434",
  OLLAMA_MODEL: process.env.LOCAL_OLLAMA_MODEL || "llama3.2",
  BACKGROUND_SYNC_ENABLED: "false",
  JOB_WORKER_SECRET: "",
  CRON_SECRET: "",
  ENCRYPTION_SECRET: "local-demo-encryption-secret-never-use-in-production",
};

console.log(`Local demo: http://127.0.0.1:${port}`);
console.log(smoke ? "SQLite: fresh temporary browser database; no hosted services required." : "SQLite: .local-test/demo.sqlite; no Clerk or hosted database required.");
console.log("AI uses optional Ollama on this computer. Stop with Ctrl+C.");

const child = spawn(process.execPath, [require.resolve("next/dist/bin/next"), "dev", "--hostname", "127.0.0.1", "--port", String(port)], {
  cwd: projectRoot,
  env,
  stdio: "inherit",
});

for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () => child.kill(signal));
}
child.on("error", (error) => {
  console.error(`Could not start local Next.js: ${error.message}`);
  process.exitCode = 1;
});
child.on("exit", (code, signal) => {
  if (browserRoot) rmSync(browserRoot, { recursive: true, force: true });
  process.exitCode = code ?? (signal === "SIGINT" || signal === "SIGTERM" ? 0 : 1);
});
