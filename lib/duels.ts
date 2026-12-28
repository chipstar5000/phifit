import { Prisma, SideChallenge } from "@prisma/client";
import { withSeason } from "./prisma";
import { failure, requireValue } from "./http";
import { getSession } from "./auth";
import {
  calculateWinner,
  resolveSideChallengeTokens,
  voidSideChallengeTokens,
  stakeSideChallengeTokens,
} from "./side-challenges";
import { isOpen } from "./weeks";

type Tx = Prisma.TransactionClient;
type Action = "propose" | "accept" | "decline" | "void" | "submit";
type Context = {
  params: Promise<{
    challengeId: string;
    weekId: string;
    sideChallengeId?: string;
  }>;
};
const live = ["PROPOSED", "ACCEPTED", "OPEN", "PENDING_REVIEW"] as const;
async function stake(tx: Tx, c: SideChallenge, userId: string) {
  // Existing stakes already appear as debits in the ledger.
  const { _sum } = await tx.tokenLedger.aggregate({
    where: { challengeId: c.challengeId, userId },
    _sum: { delta: true },
  });
  requireValue(
    (_sum.delta ?? 0) >= c.stakeTokens,
    "Not enough available tokens.",
  );
  await stakeSideChallengeTokens(
    tx,
    c.challengeId,
    c.weekId,
    c.id,
    userId,
    c.stakeTokens,
  );
}
async function refund(
  tx: Tx,
  c: SideChallenge,
  reason: string,
  status: "DECLINED" | "VOID" = "VOID",
) {
  await voidSideChallengeTokens(
    tx,
    c.challengeId,
    c.weekId,
    c.id,
    c.createdByUserId,
    c.opponentUserId,
    c.stakeTokens,
    c.status !== "PROPOSED",
  );
  return tx.sideChallenge.update({
    where: { id: c.id },
    data: { status, resolutionNote: reason, resolvedAt: new Date() },
  });
}
async function settle(tx: Tx, c: SideChallenge, closing: boolean) {
  const entries = await tx.sideChallengeSubmission.findMany({
    where: { sideChallengeId: c.id },
  });
  const a = entries.find((s) => s.userId === c.createdByUserId),
    b = entries.find((s) => s.userId === c.opponentUserId);
  if (!a || !b) {
    if (closing) await refund(tx, c, "Incomplete at the weekly deadline");
    return null;
  }
  const result = calculateWinner(
    c.metricType,
    c.targetValue === null ? null : Number(c.targetValue),
    Number(a.valueNumber),
    Number(b.valueNumber),
    c.createdByUserId,
    c.opponentUserId,
  );
  await tx.sideChallenge.update({
    where: { id: c.id },
    data: {
      status: "RESOLVED",
      winnerUserId: result.winnerUserId,
      resolvedAt: new Date(),
      resolutionNote: result.reason,
    },
  });
  await resolveSideChallengeTokens(
    tx,
    c.challengeId,
    c.weekId,
    c.id,
    result.winnerUserId,
    c.createdByUserId,
    c.opponentUserId,
    c.stakeTokens,
  );
  return result;
}
export async function closeDuels(tx: Tx, weekId: string) {
  const pending = await tx.sideChallenge.findMany({
    where: { weekId, status: { in: [...live] } },
  });
  for (const c of pending) await settle(tx, c, true);
}
export async function expireProposals(tx: Tx, challengeId: string, now: Date) {
  const expired = await tx.sideChallenge.findMany({
    where: { challengeId, status: "PROPOSED", expiresAt: { lte: now } },
  });
  for (const c of expired) await refund(tx, c, "Proposal expired");
}
const validNumber = (v: unknown) =>
  typeof v === "number" &&
  Number.isFinite(v) &&
  v >= 0 &&
  v < 1e8 &&
  Math.abs(Math.round(v * 100) - v * 100) < 0.00001;
export function duelAction(action: Action) {
  return async function (request: Request, { params }: Context) {
    try {
      const session = await getSession();
      requireValue(session, "Sign in first.", 401);
      const userId = session.userId;
      const { challengeId, weekId, sideChallengeId } = await params;
      const input = ["accept", "decline"].includes(action)
        ? {}
        : await request.json();
      const result = await withSeason(challengeId, async (tx) => {
        const week = await tx.week.findFirst({
          where: {
            id: weekId,
            challengeId,
            challenge: { status: "ACTIVE", participants: { some: { userId } } },
          },
          include: { challenge: { select: { organizerUserId: true } } },
        });
        requireValue(week && isOpen(week), "This week is unavailable.", 403);
        const now = new Date();
        await expireProposals(tx, challengeId, now);
        if (action === "propose") {
          const {
            opponentUserId,
            title,
            rules,
            metricType,
            unit,
            stakeTokens,
            targetValue,
          } = input;
          requireValue(
            [title, rules, unit].every(
              (x) => typeof x === "string" && x.trim() && x.length <= 1000,
            ) &&
              Number.isSafeInteger(stakeTokens) &&
              stakeTokens > 0 &&
              stakeTokens <= 10000,
            "Enter rules and a positive whole-token stake.",
          );
          requireValue(
            ["HIGHER_WINS", "LOWER_WINS", "TARGET_THRESHOLD"].includes(
              metricType,
            ) &&
              (metricType !== "TARGET_THRESHOLD" || validNumber(targetValue)),
            "Invalid metric or target.",
          );
          requireValue(
            typeof opponentUserId === "string" &&
              opponentUserId !== userId &&
              (await tx.participant.findFirst({
                where: { challengeId, userId: opponentUserId },
              })),
            "Choose another participant.",
          );
          const pair = [userId, opponentUserId];
          const duplicate = await tx.sideChallenge.findFirst({
            where: {
              weekId,
              createdByUserId: { in: pair },
              opponentUserId: { in: pair },
              status: { in: [...live] },
            },
          });
          requireValue(
            !duplicate,
            "You already have a challenge together this week.",
          );
          const c = await tx.sideChallenge.create({
            data: {
              challengeId,
              weekId,
              createdByUserId: userId,
              opponentUserId,
              title,
              rules,
              metricType,
              unit,
              stakeTokens,
              targetValue:
                metricType === "TARGET_THRESHOLD" ? targetValue : null,
              expiresAt: new Date(Math.min(+now + 48 * 3600000, +week.endDate)),
            },
          });
          await stake(tx, c, userId);
          return { sideChallenge: c };
        }
        requireValue(sideChallengeId, "Missing challenge.");
        const c = await tx.sideChallenge.findFirst({
          where: {
            id: sideChallengeId,
            challengeId,
            weekId,
            status: { in: [...live] },
          },
        });
        requireValue(c, "Challenge has ended or does not exist.", 404);
        if (action === "void") {
          requireValue(
            week.challenge.organizerUserId === userId,
            "Organizer only.",
            403,
          );
          requireValue(
            typeof input.reason === "string" && input.reason.trim(),
            "Give a reason.",
          );
          return { sideChallenge: await refund(tx, c, input.reason) };
        }
        if (action === "submit") {
          requireValue(
            [c.opponentUserId, c.createdByUserId].includes(userId) &&
              c.status === "ACCEPTED",
            "Submission unavailable.",
            403,
          );
          const { valueNumber, valueDisplay, note } = input;
          requireValue(
            validNumber(valueNumber),
            "Enter a nonnegative value with up to two decimals.",
          );
          requireValue(
            !(await tx.sideChallengeSubmission.findFirst({
              where: { sideChallengeId, userId },
            })),
            "Already submitted.",
            409,
          );
          const submission = await tx.sideChallengeSubmission.create({
            data: {
              sideChallengeId,
              userId,
              valueNumber,
              valueDisplay: valueDisplay || String(valueNumber) + " " + c.unit,
              note: note || null,
            },
          });
          const resolution = await settle(tx, c, false);
          return { submission, resolution, resolved: !!resolution };
        }
        requireValue(
          c.opponentUserId === userId && c.status === "PROPOSED",
          "Proposal unavailable.",
          403,
        );
        if (action === "decline")
          return { sideChallenge: await refund(tx, c, "Declined", "DECLINED") };
        await stake(tx, c, userId);
        return {
          sideChallenge: await tx.sideChallenge.update({
            where: { id: c.id },
            data: { status: "ACCEPTED", acceptedAt: now },
          }),
        };
      });
      return Response.json(result, {
        status: action === "propose" ? 201 : 200,
      });
    } catch (e) {
      return failure(e);
    }
  };
}
