import { createHash } from "node:crypto";
import { prisma } from "./prisma";
import { requireValue } from "./http";

const keyFor = (identifier: string) =>
  createHash("sha256").update(identifier).digest("hex");
export async function limit(identifier: string, max = 5, windowMs = 900000) {
  const key = keyFor(identifier);
  const now = new Date(),
    until = new Date(+now + windowMs);
  const [row] = await prisma.$queryRaw<{ count: number }[]>`
 INSERT INTO "Attempt" ("key","count","expiresAt") VALUES (${key},1,${until})
 ON CONFLICT ("key") DO UPDATE SET
 "count"=CASE WHEN "Attempt"."expiresAt"<=${now} THEN 1 ELSE "Attempt"."count"+1 END,
 "expiresAt"=CASE WHEN "Attempt"."expiresAt"<=${now} THEN ${until} ELSE "Attempt"."expiresAt" END
 RETURNING "count"`;
  requireValue(
    row.count <= max,
    windowMs === 60_000
      ? "Please wait a minute before requesting another code."
      : "Too many attempts. Please wait 15 minutes.",
    429,
  );
}
export function clearLimit(identifier: string) {
  return prisma.attempt.deleteMany({ where: { key: keyFor(identifier) } });
}
