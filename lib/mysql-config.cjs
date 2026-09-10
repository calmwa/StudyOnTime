const { readFileSync } = require("node:fs");
const path = require("node:path");

/** Translate Prisma 6 URL options into the Node driver without weakening TLS. */
function mysqlOptions(connectionUrl, root = process.cwd()) {
  const url = new URL(connectionUrl);
  if (url.protocol !== "mysql:") throw new Error("Expected a MySQL database URL");
  const local = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  const certificate = url.searchParams.get("sslcert");
  if ((!local || certificate) && url.searchParams.get("sslaccept") !== "strict") {
    throw new Error("MySQL TLS requires sslaccept=strict");
  }
  const numberOption = (key, fallback) => {
    const raw = url.searchParams.get(key);
    const value = raw === null ? fallback : Number(raw);
    if (!Number.isInteger(value) || value <= 0) throw new Error(`Invalid MySQL ${key}`);
    return value;
  };
  const ca = certificate ? readFileSync(path.resolve(/* turbopackIgnore: true */ root, "prisma", certificate), "utf8") : undefined;
  return {
    host: url.hostname.replace(/^\[|\]$/g, ""),
    port: Number(url.port || 3306),
    user: decodeURIComponent(url.username),
    password: decodeURIComponent(url.password),
    database: decodeURIComponent(url.pathname.slice(1)),
    connectionLimit: numberOption("connection_limit", 2),
    connectTimeout: numberOption("connect_timeout", 10) * 1000,
    acquireTimeout: numberOption("pool_timeout", 10) * 1000,
    socketTimeout: numberOption("socket_timeout", 30) * 1000,
    timezone: "+00:00",
    ...(!local || certificate || url.searchParams.get("sslaccept") === "strict"
      ? { ssl: { ...(ca ? { ca } : {}), rejectUnauthorized: true, servername: url.hostname } } : {}),
  };
}

function createDatabaseClient(connectionUrl = process.env.DATABASE_URL) {
  const { PrismaClient } = require("@prisma/client");
  if (!connectionUrl?.startsWith("mysql://")) return new PrismaClient();
  const { PrismaMariaDb } = require("@prisma/adapter-mariadb");
  return new PrismaClient({ adapter: new PrismaMariaDb(mysqlOptions(connectionUrl)) });
}

module.exports = { mysqlOptions, createDatabaseClient };
