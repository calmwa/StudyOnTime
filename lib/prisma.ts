import { PrismaClient } from "@prisma/client";
import { createDatabaseClient } from "./mysql-config.cjs";

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

/** Shared Prisma client for the MySQL adapter. The SQLite adapter remains the local-demo default. */
export const prisma: PrismaClient = globalForPrisma.prisma ?? createDatabaseClient();

export const isMysqlConfigured = () => process.env.DATABASE_URL?.startsWith("mysql://") === true;

export async function ensurePrismaTenantUser(userId: string): Promise<void> {
  if (!userId || userId.length > 177 || userId === "user-default-001") throw new Error("Invalid authenticated tenant");
  // Native single-statement upserts avoid nested transaction pool starvation
  // when several first-login requests arrive together on a small serverless pool.
  await prisma.$executeRaw`INSERT INTO users (id, email) VALUES (${userId}, ${`${userId}@local.invalid`})
    ON DUPLICATE KEY UPDATE id = id`;
  await prisma.$executeRaw`INSERT INTO user_settings (user_id, app_mode, updated_at) VALUES (${userId}, 'live', CURRENT_TIMESTAMP(3))
    ON DUPLICATE KEY UPDATE user_id = user_id`;
}

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = prisma;
