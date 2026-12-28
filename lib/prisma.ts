import { PrismaClient, Prisma } from "@prisma/client";

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };
function createClient() {
  const url = process.env.DATABASE_URL;
  if (!url) return new PrismaClient();
  const db = new URL(url);
  if (!db.searchParams.has("connect_timeout"))
    db.searchParams.set("connect_timeout", "15");
  return new PrismaClient({ datasourceUrl: db.toString() });
}
export const prisma = globalForPrisma.prisma ?? createClient();
if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = prisma;

// Retry a cold database connection, never replay a mutation.
export async function ensureConnected() {
  try {
    await prisma.$connect();
  } catch (e) {
    if (!(e instanceof Prisma.PrismaClientInitializationError)) throw e;
    await new Promise((resolve) => setTimeout(resolve, 600));
    await prisma.$connect();
  }
}

// Serialize scoring, roster and week changes per competition.
export function withSeason<T>(
  id: string,
  run: (tx: Prisma.TransactionClient) => Promise<T>,
) {
  return prisma.$transaction(
    async (tx) => {
      await tx.$queryRaw`SELECT id FROM "Challenge" WHERE id=${id} FOR UPDATE`;
      return run(tx);
    },
    { timeout: 20000, maxWait: 10000 },
  );
}
