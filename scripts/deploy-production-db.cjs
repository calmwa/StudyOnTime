const { spawnSync } = require("node:child_process");

// Preview builds must never migrate the shared production database.
if (process.env.VERCEL_ENV === "production") {
  console.log("Applying committed production database migrations before building.");
  const result = spawnSync(process.execPath, [require.resolve("prisma/build/index.js"), "migrate", "deploy"], { encoding: "utf8", timeout: 180_000 });
  if (result.status !== 0) {
    const code = `${result.stdout || ""}\n${result.stderr || ""}`.match(/\bP\d{4}\b/)?.[0];
    console.error(`Production migration failed${code ? ` (${code})` : ""}. Deployment stopped. Inspect migration status using the configured database environment; no reset is performed.`);
    process.exit(1);
  }
  console.log("Production database migrations are current.");
}
