import type { Prisma } from "@prisma/client";
import { prisma } from "./prisma";

/**
 * Side challenge business logic and token transaction management
 * Handles proposals, acceptance, submissions, and resolution with atomic token operations
 */

export interface SideChallengeWithDetails {
  id: string;
  challengeId: string;
  weekId: string;
  createdByUserId: string;
  opponentUserId: string;
  status: string;
  title: string;
  rules: string;
  metricType: string;
  unit: string;
  targetValue: number | null;
  stakeTokens: number;
  createdAt: Date;
  acceptedAt: Date | null;
  expiresAt: Date;
  resolvedAt: Date | null;
  winnerUserId: string | null;
  resolutionNote: string | null;
  createdBy: { id: string; displayName: string };
  opponent: { id: string; displayName: string };
  submissions: Array<{
    id: string;
    userId: string;
    valueNumber: number;
    valueDisplay: string;
    note: string | null;
    submittedAt: Date;
    user: { displayName: string };
  }>;
}

export interface WinnerCalculation {
  winnerId: "creator" | "opponent" | "tie";
  reason: string;
  winnerUserId: string | null;
}

/**
 * Stake tokens for a side challenge (used within transaction)
 */
export async function stakeSideChallengeTokens(
  tx: Prisma.TransactionClient,
  challengeId: string,
  weekId: string,
  sideChallengeId: string,
  userId: string,
  amount: number,
): Promise<void> {
  await tx.tokenLedger.create({
    data: {
      challengeId,
      userId,
      weekId,
      delta: -amount,
      reason: "SIDE_CHALLENGE_STAKE",
      relatedEntityId: sideChallengeId,
    },
  });
}

/**
 * Calculate winner based on metric type and submission values
 */
export function calculateWinner(
  metricType: string,
  targetValue: number | null,
  creatorValue: number,
  opponentValue: number,
  creatorUserId: string,
  opponentUserId: string,
): WinnerCalculation {
  let winnerId: "creator" | "opponent" | "tie";
  let reason: string;
  let winnerUserId: string | null = null;

  if (metricType === "HIGHER_WINS") {
    if (creatorValue > opponentValue) {
      winnerId = "creator";
      winnerUserId = creatorUserId;
      reason = `Higher value wins: ${creatorValue} > ${opponentValue}`;
    } else if (opponentValue > creatorValue) {
      winnerId = "opponent";
      winnerUserId = opponentUserId;
      reason = `Higher value wins: ${opponentValue} > ${creatorValue}`;
    } else {
      winnerId = "tie";
      reason = `Tie: Both achieved ${creatorValue}`;
    }
  } else if (metricType === "LOWER_WINS") {
    if (creatorValue < opponentValue) {
      winnerId = "creator";
      winnerUserId = creatorUserId;
      reason = `Lower value wins: ${creatorValue} < ${opponentValue}`;
    } else if (opponentValue < creatorValue) {
      winnerId = "opponent";
      winnerUserId = opponentUserId;
      reason = `Lower value wins: ${opponentValue} < ${creatorValue}`;
    } else {
      winnerId = "tie";
      reason = `Tie: Both achieved ${creatorValue}`;
    }
  } else if (metricType === "TARGET_THRESHOLD") {
    if (targetValue === null) {
      throw new Error("Target value required for TARGET_THRESHOLD metric type");
    }

    const creatorDistance =
      Math.abs(Math.round(creatorValue * 100) - Math.round(targetValue * 100)) /
      100;
    const opponentDistance =
      Math.abs(
        Math.round(opponentValue * 100) - Math.round(targetValue * 100),
      ) / 100;

    if (creatorDistance < opponentDistance) {
      winnerId = "creator";
      winnerUserId = creatorUserId;
      reason = `Closest to target ${targetValue}: Creator ${creatorValue} (distance ${creatorDistance}) vs Opponent ${opponentValue} (distance ${opponentDistance})`;
    } else if (opponentDistance < creatorDistance) {
      winnerId = "opponent";
      winnerUserId = opponentUserId;
      reason = `Closest to target ${targetValue}: Opponent ${opponentValue} (distance ${opponentDistance}) vs Creator ${creatorValue} (distance ${creatorDistance})`;
    } else {
      winnerId = "tie";
      reason = `Tie: Both equally distant from target ${targetValue}`;
    }
  } else {
    throw new Error(`Unknown metric type: ${metricType}`);
  }

  return { winnerId, reason, winnerUserId };
}

/**
 * Resolve side challenge tokens (used within transaction)
 * Awards winner or refunds on tie
 */
export async function resolveSideChallengeTokens(
  tx: Prisma.TransactionClient,
  challengeId: string,
  weekId: string,
  sideChallengeId: string,
  winnerId: string | null,
  creatorUserId: string,
  opponentUserId: string,
  stakeAmount: number,
): Promise<void> {
  if (winnerId === null) {
    // Tie - refund both participants
    await tx.tokenLedger.createMany({
      data: [
        {
          challengeId,
          userId: creatorUserId,
          weekId,
          delta: stakeAmount,
          reason: "SIDE_CHALLENGE_TIE_REFUND",
          relatedEntityId: sideChallengeId,
        },
        {
          challengeId,
          userId: opponentUserId,
          weekId,
          delta: stakeAmount,
          reason: "SIDE_CHALLENGE_TIE_REFUND",
          relatedEntityId: sideChallengeId,
        },
      ],
    });
  } else {
    // Winner takes all
    await tx.tokenLedger.create({
      data: {
        challengeId,
        userId: winnerId,
        weekId,
        delta: stakeAmount * 2,
        reason: "SIDE_CHALLENGE_WIN",
        relatedEntityId: sideChallengeId,
      },
    });
  }
}

/**
 * Void side challenge and refund staked tokens (used within transaction)
 */
export async function voidSideChallengeTokens(
  tx: Prisma.TransactionClient,
  challengeId: string,
  weekId: string,
  sideChallengeId: string,
  creatorUserId: string,
  opponentUserId: string,
  stakeAmount: number,
  wasAccepted: boolean,
): Promise<void> {
  const refunds = [
    {
      challengeId,
      userId: creatorUserId,
      weekId,
      delta: stakeAmount,
      reason: "SIDE_CHALLENGE_VOID_REFUND" as const,
      relatedEntityId: sideChallengeId,
    },
  ];

  // Refund opponent only if challenge was accepted
  if (wasAccepted) {
    refunds.push({
      challengeId,
      userId: opponentUserId,
      weekId,
      delta: stakeAmount,
      reason: "SIDE_CHALLENGE_VOID_REFUND" as const,
      relatedEntityId: sideChallengeId,
    });
  }

  await tx.tokenLedger.createMany({ data: refunds });
}

/**
 * Get side challenges for a week
 */
export async function getSideChallengesForWeek(
  challengeId: string,
  weekId: string,
  userId?: string,
): Promise<SideChallengeWithDetails[]> {
  const where: Prisma.SideChallengeWhereInput = {
    challengeId,
    weekId,
  };

  if (userId) {
    where.OR = [{ createdByUserId: userId }, { opponentUserId: userId }];
  }

  const challenges = await prisma.sideChallenge.findMany({
    where,
    include: {
      createdBy: {
        select: { id: true, displayName: true },
      },
      opponent: {
        select: { id: true, displayName: true },
      },
      submissions: {
        include: {
          user: {
            select: { displayName: true },
          },
        },
        orderBy: { submittedAt: "asc" },
      },
    },
    orderBy: { createdAt: "desc" },
  });

  return challenges.map((c) => ({
    ...c,
    targetValue: c.targetValue ? Number(c.targetValue) : null,
    submissions: c.submissions.map((s) => ({
      ...s,
      valueNumber: Number(s.valueNumber),
    })),
  }));
}
