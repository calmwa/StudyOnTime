# Aiven TLS certificate

`aiven-ca.pem` is the public project CA supplied by the service owner. It is not a private key or database credential. API deployment bundles explicitly include this file.

For this Prisma 6 application, use `sslcert=certs/aiven-ca.pem&sslaccept=strict` in the MySQL connection URL. Certificate paths are relative to the `prisma` folder. Keep the password in environment configuration, not this directory.

Run `npm run check:database` for the normal development environment, or `npm run check:database -- --production` for production env files. The check validates the certificate, resolves DNS, and performs read-only database checks. It never applies migrations.

On this Mac, the native Prisma migration engine rejects the Aiven CA while Node/OpenSSL and Linux verify it. Use `npm run db:deploy:docker` (optionally `-- --production`) to run standard Prisma migrations through Linux. Append `--status` for read-only migration status. Docker Desktop must be running. The application itself uses Prisma 6.19.3 with the MariaDB 3.5.4 Node driver and does not require Docker at runtime.
