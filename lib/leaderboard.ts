import { prisma } from "./prisma";
import { standings, splitPrize } from "./standings";
export type ParticipantScore = ReturnType<typeof standings>[number];
export type WeeklyWinner = ReturnType<typeof splitPrize>[number];
export interface PayoutSummary {
  totalPot: number;
  weeklyPayoutTotal: number;
  grandPrize: number;
  weeklyPrize: number;
  participantCount: number;
}

async function scores(challengeId: string, weekId?: string) {
  const c = await prisma.challenge.findUniqueOrThrow({
    where: { id: challengeId },
    select: {
      weeklyGoal: true,
      workoutMode: true,
      participants: {
        select: { userId: true, user: { select: { displayName: true } } },
      },
      completions: {
        where: weekId ? { weekId } : { week: { status: "LOCKED" } },
        select: {
          userId: true,
          weekId: true,
          taskTemplate: { select: { points: true } },
        },
      },
    },
  });
  const entries = c.workoutMode
    ? await prisma.workoutDay.findMany({
        where: {
          week: {
            challengeId,
            ...(weekId ? { id: weekId } : { status: "LOCKED" }),
          },
          qualified: true,
        },
        select: { weekId: true, userId: true, qualified: true },
      })
    : c.completions;
  return standings(c.participants, entries, weekId ? null : c.weeklyGoal);
}
export function getWeeklyLeaderboard(challengeId: string, weekId: string) {
  return scores(challengeId, weekId);
}
export function getOverallLeaderboard(challengeId: string) {
  return scores(challengeId);
}
export async function getWeeklyWinners(
  challengeId: string,
  weekId: string,
  amount: number,
) {
  return splitPrize(await scores(challengeId, weekId), amount);
}
export async function getOverallWinners(challengeId: string, amount: number) {
  if (
    await prisma.week.count({
      where: { challengeId, status: { not: "LOCKED" } },
    })
  )
    return [];
  return splitPrize(await scores(challengeId), amount);
}
export async function getPayoutSummary(
  challengeId: string,
): Promise<PayoutSummary> {
  const challenge = await prisma.challenge.findUnique({
    where: { id: challengeId },
    include: {
      _count: {
        select: { participants: true },
      },
    },
  });

  if (!challenge) {
    throw new Error("Challenge not found");
  }

  const buyIn = Number(challenge.buyInAmount);
  const participantCount = challenge._count.participants;
  const totalPot = buyIn * participantCount;

  const weeklyPrizePercent = Number(challenge.weeklyPrizePercent);
  const grandPrizePercent = Number(challenge.grandPrizePercent);

  const weeklyPrize = totalPot * (weeklyPrizePercent / 100);
  const weeklyPayoutTotal = weeklyPrize * challenge.numberOfWeeks;
  const grandPrize = totalPot * (grandPrizePercent / 100);

  return {
    totalPot,
    weeklyPayoutTotal,
    grandPrize,
    weeklyPrize,
    participantCount,
  };
}
