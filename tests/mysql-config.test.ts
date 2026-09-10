import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const { mysqlOptions } = createRequire(import.meta.url)("../lib/mysql-config.cjs");

test("hosted MySQL cannot disable certificate/hostname verification", () => {
  assert.throws(() => mysqlOptions("mysql://user:pass@db.example.com/app"), /sslaccept=strict/);
  assert.throws(() => mysqlOptions("mysql://user:pass@db.example.com/app?sslaccept=accept_invalid_certs"), /sslaccept=strict/);
  const options = mysqlOptions("mysql://user:pass@db.example.com/app?sslaccept=strict&sslcert=certs/aiven-ca.pem");
  assert.equal(options.ssl.rejectUnauthorized, true);
  assert.equal(options.ssl.servername, "db.example.com");
  assert.match(options.ssl.ca, /BEGIN CERTIFICATE/);
});

test("MySQL driver decodes credentials and bounds pool/timeout options", () => {
  const options = mysqlOptions("mysql://user%40school:p%23ss%3Aword@127.0.0.1:3307/app?connection_limit=2&connect_timeout=3");
  assert.equal(options.user, "user@school");
  assert.equal(options.password, "p#ss:word");
  assert.equal(options.connectionLimit, 2);
  assert.equal(options.connectTimeout, 3000);
  assert.equal(options.ssl, undefined);
  assert.throws(() => mysqlOptions("mysql://user:pass@localhost/app?connection_limit=0"), /Invalid MySQL/);
});
