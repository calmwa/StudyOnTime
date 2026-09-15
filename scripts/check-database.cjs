const { loadEnvConfig } = require("@next/env");
const { lookup } = require("node:dns/promises");
const { readFileSync, readdirSync } = require("node:fs");
const { X509Certificate } = require("node:crypto");
const path = require("node:path");

async function main() {
  const production = process.argv.includes("--production");
  loadEnvConfig(process.cwd(), !production);
  let url;
  try { url = new URL(process.env.DATABASE_URL); }
  catch { throw new Error("Set a valid DATABASE_URL in the selected environment file."); }
  if (url.protocol !== "mysql:") throw new Error("DATABASE_URL must use mysql://.");
  const hosted = !["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  if (hosted && url.searchParams.get("sslaccept") !== "strict") throw new Error("Hosted MySQL requires sslaccept=strict for this connection check.");
  const certificate = url.searchParams.get("sslcert");
  if (certificate) {
    try {
      const ca = new X509Certificate(readFileSync(path.resolve("prisma", certificate)));
      if (Date.now() < Date.parse(ca.validFrom) || Date.now() >= Date.parse(ca.validTo)) throw new Error();
    } catch { throw new Error("The configured CA certificate is missing, invalid, or outside its validity dates."); }
  }
  try { await lookup(url.hostname); }
  catch { throw new Error(`DNS cannot resolve ${url.hostname}. Check the Aiven service status and connection hostname; no database connection was attempted.`); }
  // Keep diagnostic requests bounded without changing the application's pool.
  url.searchParams.set("connect_timeout", "10");
  url.searchParams.set("socket_timeout", "15");
  url.searchParams.set("connection_limit", "1");
  const { createDatabaseClient } = require("../lib/mysql-config.cjs");
  const prisma = createDatabaseClient(url.toString());
  try {
    const [tls, tables] = await prisma.$transaction([
      prisma.$queryRawUnsafe("SHOW SESSION STATUS LIKE 'Ssl_cipher'"),
      prisma.$queryRaw`SELECT COUNT(*) AS table_count, SUM(TABLE_NAME = '_prisma_migrations') AS history_count FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE()`,
    ]);
    if (hosted && !tls[0]?.Value) throw new Error("No encrypted session was reported.");
    console.log(`Connected to ${url.hostname}:${url.port || "3306"}.`);
    console.log(`TLS: ${tls[0]?.Value || "local unencrypted connection"}`);
    console.log(`Tables found: ${Number(tables[0]?.table_count || 0)}. Prisma migration history: ${Number(tables[0]?.history_count || 0) > 0 ? "present" : "absent"}.`);
    const committed = readdirSync(path.resolve("prisma/migrations")).filter(name => /^\d{14}_/.test(name));
    const history = Number(tables[0]?.history_count || 0) > 0
      ? await prisma.$queryRawUnsafe("SELECT migration_name, finished_at, rolled_back_at FROM _prisma_migrations") : [];
    const applied = new Set(history.filter(row => row.finished_at && !row.rolled_back_at).map(row => row.migration_name));
    const pending = committed.filter(name => !applied.has(name));
    if (pending.length) {
      console.error(`Database schema is behind this application: ${pending.join(", ")}. Run prisma migrate deploy with this database environment before releasing the app.`);
      process.exitCode = 1;
    } else console.log("All committed database migrations are applied.");
    console.log("Read-only check complete. No application records or schema were changed.");
  } catch (error) {
    // Prisma error messages can contain connection details; do not print them.
    const message = String(error.message || "");
    const hint = /certificate|tls|ssl/i.test(message) ? "Check the CA certificate and TLS settings."
      : /authentication|access denied|P1000/i.test(message) ? "Check the saved database username and password."
      : "Check that the service is running and its port is reachable from this network.";
    throw new Error(`MySQL connection check failed. ${hint}`);
  } finally { await prisma.$disconnect(); }
}

main().catch(error => { console.error(error.message); process.exitCode = 1; });
