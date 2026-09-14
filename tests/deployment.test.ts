import test from "node:test";
import assert from "node:assert/strict";
import { validateDeployment } from "../scripts/check-deployment.cjs";

const productionEnv = () => ({
  DATABASE_URL: "mysql://fixture:fixture@db.example.com:3306/academic_copilot?sslaccept=strict",
  NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY: "pk_live_fixture",
  CLERK_SECRET_KEY: "sk_live_fixture",
  AUTH_SESSION_SECRET: "fixture-session-secret-at-least-32-characters",
  ENCRYPTION_SECRET: "fixture-encryption-secret-at-least-32-characters",
  STORAGE_PROVIDER: "s3",
  S3_ENDPOINT: "https://fixture.r2.cloudflarestorage.com",
  S3_BUCKET: "fixture-private-bucket",
  S3_ACCESS_KEY_ID: "fixture-access-key",
  S3_SECRET_ACCESS_KEY: "fixture-storage-secret",
  S3_REGION: "auto",
  AI_PROVIDER: "openai",
  OPENAI_API_KEY: "fixture-openai-key",
});

test("synchronous deployments do not require a scheduler secret", () => {
  assert.deepEqual(validateDeployment(productionEnv()), []);
  assert.deepEqual(validateDeployment({ ...productionEnv(), BACKGROUND_SYNC_ENABLED: "false" }), []);
});

test("background deployments require a valid worker secret and accept either supported name", () => {
  const env = { ...productionEnv(), BACKGROUND_SYNC_ENABLED: "true" };
  assert.match(validateDeployment(env).join(" "), /requires JOB_WORKER_SECRET or CRON_SECRET/);
  for (const name of ["JOB_WORKER_SECRET", "CRON_SECRET"]) {
    assert.deepEqual(validateDeployment({ ...env, [name]: "fixture-worker-secret-at-least-32-characters" }), []);
    assert.match(validateDeployment({ ...env, [name]: "short" }).join(" "), /at least 32 characters/);
  }
});

test("deployment checks reject unsupported AI providers and local development settings", () => {
  assert.match(validateDeployment({ ...productionEnv(), DATABASE_URL: "mysql://fixture:fixture@db.example.com/app?sslaccept=accept_invalid_certs" }).join(" "), /verified TLS/);
  assert.match(validateDeployment({ ...productionEnv(), AI_PROVIDER: "unsupported", OLLAMA_BASE_URL: "https://ai.example.com" }).join(" "), /AI_PROVIDER must be/);
  assert.deepEqual(validateDeployment({ ...productionEnv(), AI_PROVIDER: "OpenAI" }), []);
  const failures = validateDeployment({ ...productionEnv(), AUTH_DEV_USER_ID: "local-user", DATABASE_URL: "mysql://fixture:fixture@127.0.0.1:3306/test", STORAGE_PROVIDER: "local" });
  assert.ok(failures.includes("Remove AUTH_DEV_USER_ID for production"));
  assert.ok(failures.includes("DATABASE_URL must reference hosted MySQL"));
  assert.ok(failures.includes("STORAGE_PROVIDER must be s3"));
});

test("deployment rejects known local signing/encryption secrets and demo mode", () => {
  assert.match(validateDeployment({ ...productionEnv(), LOCAL_DEV_MODE: "demo" }).join(" "), /Remove LOCAL_DEV_MODE/);
  for (const name of ["AUTH_SESSION_SECRET", "ENCRYPTION_SECRET", "CRON_SECRET", "JOB_WORKER_SECRET"]) {
    assert.match(validateDeployment({ ...productionEnv(), [name]: "local-demo-secret-never-use-in-production" }).join(" "), /known development secret/);
  }
});

test("deployment checks require S3_REGION and distinct worker secrets", () => {
  const noRegion = productionEnv();
  delete (noRegion as any).S3_REGION;
  assert.ok(validateDeployment(noRegion).includes("S3_REGION is missing"));

  const envCronCollision = { ...productionEnv(), CRON_SECRET: productionEnv().AUTH_SESSION_SECRET };
  assert.ok(validateDeployment(envCronCollision).includes("CRON_SECRET must differ from session and encryption secrets"));

  const envWorkerCollision = { ...productionEnv(), JOB_WORKER_SECRET: productionEnv().ENCRYPTION_SECRET };
  assert.ok(validateDeployment(envWorkerCollision).includes("JOB_WORKER_SECRET must differ from session and encryption secrets"));
});


test("production OpenAI configuration requires only its own provider key", () => {
  assert.deepEqual(validateDeployment(productionEnv()), []);
  assert.match(validateDeployment({ ...productionEnv(), OPENAI_API_KEY: "" }).join(" "), /OPENAI_API_KEY is required/);
  assert.match(validateDeployment({ ...productionEnv(), OPENAI_API_KEY: "   " }).join(" "), /OPENAI_API_KEY is required/);
  assert.deepEqual(validateDeployment({ ...productionEnv(), AI_PROVIDER: "" }), []);
  assert.deepEqual(validateDeployment({ ...productionEnv(), AI_PROVIDER: "gemini", OPENAI_API_KEY: "", GEMINI_API_KEY: "fixture-gemini-key" }), []);
});
