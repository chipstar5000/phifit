import type { Prisma } from "@prisma/client";
import { prisma, withSeason, ensureConnected } from "./prisma";
import { closeDuels, expireProposals } from "./duels";
import { reconcile } from "./tokens";
import { requireValue } from "./http";

export async function closeWeek(
  tx: Prisma.TransactionClient,
  challengeId: string,
  weekId: string,
  now: Date,
) {
  const week = await tx.week.findFirst({ where: { id: weekId, challengeId } });
  requireValue(week, "No such week.", 404);
  if (week.status === "LOCKED") return week;
  requireValue(week.startDate <= now, "This week hasn’t started.");
  await reconcile(tx, challengeId, weekId);
  await closeDuels(tx, weekId);
  const updated = await tx.week.update({
    where: { id: weekId },
    data: { status: "LOCKED", lockedAt: now, finalizedAt: now },
  });
  if (
    !(await tx.week.count({
      where: { challengeId, status: { not: "LOCKED" } },
    }))
  ) {
    await tx.challenge.update({
      where: { id: challengeId },
      data: { status: "COMPLETED" },
    });
  }
  return updated;
}
export async function tick(now = new Date()) {
  await ensureConnected();
  const seasons = await prisma.challenge.findMany({
    where: {
      status: "ACTIVE",
      OR: [
        {
          weeks: {
            some: {
              OR: [
                { status: "UPCOMING", startDate: { lte: now } },
                { status: "OPEN", endDate: { lt: now } },
              ],
            },
          },
        },
        {
          sideChallenges: {
            some: { status: "PROPOSED", expiresAt: { lte: now } },
          },
        },
      ],
    },
    select: { id: true },
  });
  let failed = 0;
  for (const { id } of seasons) {
    try {
      await withSeason(id, async (tx) => {
        if (
          !(await tx.challenge.findFirst({ where: { id, status: "ACTIVE" } }))
        )
          return;
        await expireProposals(tx, id, now);
        const overdue = await tx.week.findMany({
          where: {
            challengeId: id,
            endDate: { lt: now },
            status: { not: "LOCKED" },
          },
          orderBy: { weekIndex: "asc" },
        });
        for (const w of overdue) await closeWeek(tx, id, w.id, now);
        await tx.week.updateMany({
          where: {
            challengeId: id,
            status: "UPCOMING",
            startDate: { lte: now },
            endDate: { gte: now },
          },
          data: { status: "OPEN" },
        });
      });
    } catch {
      failed++;
      console.error("Season rollover deferred", id);
    }
  }
  await prisma.attempt.deleteMany({ where: { expiresAt: { lte: now } } });
  await prisma.passwordReset.deleteMany({ where: { expiresAt: { lte: now } } });
  return { seasons: seasons.length, failed };
}
