// Standard Prisma migrations in Linux avoid the macOS native TLS policy issue.
// Only DATABASE_URL is passed to the temporary container; env files stay on host.
const { loadEnvConfig } = require("@next/env");
const { spawnSync } = require("node:child_process");
const path = require("node:path");
const { readFileSync, existsSync } = require("node:fs");
const { parseEnv } = require("node:util");

if (process.argv.includes("--study-staging")) {
  if (process.argv.includes("--production")) throw new Error("Select staging or production, not both.");
  const staging = parseEnv(readFileSync(".env.study-staging.local", "utf8"));
  if (staging.STUDY_STAGING !== "true" || !staging.DATABASE_URL) throw new Error("Staging marker/database missing.");
  const target = new URL(staging.DATABASE_URL);
  for (const file of [".env.production.local", ".env.local.production", ".env.local", ".env"]) {
    if (!existsSync(file)) continue;
    const other = parseEnv(readFileSync(file, "utf8")).DATABASE_URL;
    if (!other) continue;
    const known = new URL(other);
    if (target.hostname.toLowerCase() === known.hostname.toLowerCase() && (target.port || "3306") === (known.port || "3306") && decodeURIComponent(target.pathname) === decodeURIComponent(known.pathname)) {
      throw new Error("Staging database matches an existing environment; refusing migration.");
    }
  }
  // No dotenv loading: an inherited production URL must never win over staging.
  process.env.DATABASE_URL = staging.DATABASE_URL;
} else loadEnvConfig(process.cwd(), !process.argv.includes("--production"));
const action = process.argv.includes("--status") ? "status" : "deploy";
const url = new URL(process.env.DATABASE_URL || "mysql://localhost");
if (!process.env.DATABASE_URL || url.protocol !== "mysql:") throw new Error("Set DATABASE_URL to the intended MySQL database.");
if (url.searchParams.get("sslaccept") !== "strict") throw new Error("This hosted migration helper requires sslaccept=strict.");
const docker = process.env.DOCKER_BINARY || "docker";
const info = spawnSync(docker, ["info", "--format", "{{.ServerVersion}}"], { encoding: "utf8", timeout: 10_000 });
if (info.status !== 0) {
  console.error("Docker engine is unavailable. Start Docker Desktop and wait for its engine to run, then retry.");
  process.exit(1);
}
const version = require("../package.json").dependencies.prisma;
if (!/^\d+\.\d+\.\d+$/.test(version)) throw new Error("Pin the Prisma CLI version before migration.");
const result = spawnSync(docker, ["run", "--rm", "--init", "--env", "DATABASE_URL",
  "--mount", `type=bind,source=${path.resolve("prisma")},target=/work/prisma,readonly`,
  "--workdir", "/work", "node:22-bookworm-slim", "sh", "-c",
  `apt-get update -qq && apt-get install -y -qq openssl ca-certificates >/dev/null && npx --yes prisma@${version} migrate ${action} --schema /work/prisma/schema.prisma`,
], { env: process.env, encoding: "utf8", timeout: 240_000, maxBuffer: 2 * 1024 * 1024 });
let output = (result.stdout || "") + (result.stderr || "");
for (const value of [process.env.DATABASE_URL, url.password, decodeURIComponent(url.password)]) {
  if (value) output = output.split(value).join("[redacted]");
}
process.stdout.write(output);
if (result.error) console.error(`Migration process failed (${result.error.code || "unknown"}). Check migration status before retrying.`);
process.exitCode = result.status ?? 1;
