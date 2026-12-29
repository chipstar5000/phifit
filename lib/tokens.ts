import { PERFECT_DAYS, weekTotals } from "./workouts";
import type { Prisma } from "@prisma/client";
import { prisma } from "./prisma";

/**
 * Token utility functions for PhiFit token system
 * Handles token balance calculation, ledger retrieval, and perfect week detection
 */

export interface TokenBalance {
  userId: string;
  balance: number;
}

export interface TokenLedgerEntry {
  id: string;
  delta: number;
  reason: string;
  createdAt: Date;
  weekIndex?: number;
  relatedEntityId?: string | null;
}

export interface PerfectWeekResult {
  userId: string;
  completedTaskCount: number;
}

/**
 * Get token balance for a specific user in a challenge
 */
export async function getTokenBalance(
  challengeId: string,
  userId: string,
): Promise<number> {
  const result = await prisma.tokenLedger.aggregate({
    where: {
      challengeId,
      userId,
    },
    _sum: {
      delta: true,
    },
  });

  return result._sum.delta ?? 0;
}

/**
 * Get token balances for all participants in a challenge
 */
export async function getTokenBalances(
  challengeId: string,
): Promise<Map<string, number>> {
  const grouped = await prisma.tokenLedger.groupBy({
    by: ["userId"],
    where: { challengeId },
    _sum: { delta: true },
  });

  const balanceMap = new Map<string, number>();
  grouped.forEach((entry) => {
    balanceMap.set(entry.userId, entry._sum.delta ?? 0);
  });

  // Also include participants with 0 tokens
  const allParticipants = await prisma.participant.findMany({
    where: { challengeId },
    select: { userId: true },
  });

  allParticipants.forEach((p) => {
    if (!balanceMap.has(p.userId)) {
      balanceMap.set(p.userId, 0);
    }
  });

  return balanceMap;
}

/**
 * Get token transaction ledger for a user in a challenge
 */
export async function getTokenLedger(
  challengeId: string,
  userId: string,
): Promise<TokenLedgerEntry[]> {
  const entries = await prisma.tokenLedger.findMany({
    where: {
      challengeId,
      userId,
    },
    include: {
      week: {
        select: {
          weekIndex: true,
        },
      },
    },
    orderBy: {
      createdAt: "desc",
    },
  });

  return entries.map((entry) => ({
    id: entry.id,
    delta: entry.delta,
    reason: entry.reason,
    createdAt: entry.createdAt,
    weekIndex: entry.week?.weekIndex,
    relatedEntityId: entry.relatedEntityId,
  }));
}

/**
 * Detect which participants achieved a perfect week (completed all tasks)
 * Returns list of userIds who completed all active tasks
 */
export async function detectPerfectWeeks(
  challengeId: string,
  weekId: string,
  db: Prisma.TransactionClient = prisma,
): Promise<string[]> {
  const season = await db.challenge.findUniqueOrThrow({
    where: { id: challengeId },
    select: { workoutMode: true },
  });
  if (season.workoutMode) {
    const days = await db.workoutDay.findMany({
      where: { weekId, week: { challengeId }, qualified: true },
      select: { userId: true, qualified: true },
    });
    return [...weekTotals(days)]
      .filter(([, n]) => n >= PERFECT_DAYS)
      .map(([id]) => id);
  }
  // Get count of active tasks
  const activeTasks = await db.taskTemplate.findMany({
    where: { challengeId, active: true },
    select: { id: true },
  });

  const activeTaskCount = activeTasks.length;

  // If no tasks, no perfect weeks
  if (activeTaskCount === 0) {
    return [];
  }

  // Get all participants
  const participants = await db.participant.findMany({
    where: { challengeId },
    select: { userId: true },
  });

  // Get completions for this week
  const completions = await db.completion.findMany({
    where: { weekId, challengeId, taskTemplate: { active: true } },
    select: { userId: true, taskTemplateId: true },
  });

  // Build map of completions by user
  const completionsByUser = new Map<string, Set<string>>();
  completions.forEach((c) => {
    if (!completionsByUser.has(c.userId)) {
      completionsByUser.set(c.userId, new Set());
    }
    completionsByUser.get(c.userId)!.add(c.taskTemplateId);
  });

  // Find users who completed all tasks
  const perfectWeekUserIds: string[] = [];
  for (const participant of participants) {
    const userCompletions = completionsByUser.get(participant.userId);
    if (userCompletions && userCompletions.size === activeTaskCount) {
      perfectWeekUserIds.push(participant.userId);
    }
  }

  return perfectWeekUserIds;
}

/**
 * Get top token holders for a challenge (for leaderboard)
 */
export async function getTopTokenHolders(
  challengeId: string,
  limit: number = 10,
): Promise<
  Array<{ userId: string; displayName: string; balance: number; rank: number }>
> {
  const balances = await getTokenBalances(challengeId);

  // Get user info for all participants with balances
  const userIds = Array.from(balances.keys());
  const users = await prisma.user.findMany({
    where: { id: { in: userIds } },
    select: { id: true, displayName: true },
  });

  // Create leaderboard entries
  const leaderboard = users.map((user) => ({
    userId: user.id,
    displayName: user.displayName,
    balance: balances.get(user.id) ?? 0,
    rank: 0, // Will be assigned below
  }));

  // Sort by balance descending
  leaderboard.sort((a, b) => b.balance - a.balance);

  // Assign ranks (handle ties)
  let currentRank = 1;
  for (let i = 0; i < leaderboard.length; i++) {
    if (i > 0 && leaderboard[i].balance < leaderboard[i - 1].balance) {
      currentRank = i + 1;
    }
    leaderboard[i].rank = currentRank;
  }

  return leaderboard.slice(0, limit);
}

// Called under the season row lock, in the same transaction as the edit or lock.
export async function reconcile(
  tx: Prisma.TransactionClient,
  challengeId: string,
  weekId: string,
  onlyUser?: string,
) {
  const eligible = new Set(
    (await detectPerfectWeeks(challengeId, weekId, tx)).filter(
      (id) => !onlyUser || id === onlyUser,
    ),
  );
  const reason = "PERFECT_WEEK_EARNED";
  const existing = await tx.tokenLedger.findMany({
    where: { challengeId, weekId, reason, userId: onlyUser },
    select: { id: true, userId: true },
  });
  const revoke = existing.filter((row) => !eligible.delete(row.userId));
  if (revoke.length)
    await tx.tokenLedger.deleteMany({
      where: { id: { in: revoke.map((row) => row.id) } },
    });
  if (eligible.size)
    await tx.tokenLedger.createMany({
      data: [...eligible].map((userId) => ({
        challengeId,
        weekId,
        userId,
        delta: 1,
        reason,
      })),
    });
  return {
    awarded: eligible.size,
    revoked: revoke.length,
    unchanged: existing.length - revoke.length,
  };
}
