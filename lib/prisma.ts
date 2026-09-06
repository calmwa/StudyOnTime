import { PrismaClient } from "@prisma/client";

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

/** Shared Prisma client for the MySQL adapter. The SQLite adapter remains the local-demo default. */
export const prisma = globalForPrisma.prisma ?? new PrismaClient();

export const isMysqlConfigured = () => process.env.DATABASE_URL?.startsWith("mysql://") === true;

export async function ensurePrismaTenantUser(userId: string): Promise<void> {
  if (!userId || userId === "user-default-001") throw new Error("Invalid authenticated tenant");
  await prisma.user.upsert({ where: { id: userId }, update: {}, create: { id: userId, email: `${userId}@local.invalid`, settings: { create: { appMode: "live" } } } });
}

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = prisma;
