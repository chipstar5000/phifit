import { withSeason } from "@/lib/prisma";
import { schedule, settings, goal } from "@/lib/season";
import { dateKey } from "@/lib/weeks";
import { requireValue, failure } from "@/lib/http";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";

// GET /api/challenges/[challengeId] - Get challenge details
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ challengeId: string }> },
) {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { challengeId } = await params;

    const challenge = await prisma.challenge.findUnique({
      where: { id: challengeId },
      include: {
        organizer: {
          select: {
            id: true,
            displayName: true,
          },
        },
        participants: {
          include: {
            user: {
              select: {
                id: true,
                displayName: true,
              },
            },
          },
          orderBy: {
            joinedAt: "asc",
          },
        },
        taskTemplates: {
          where: { active: true },
          orderBy: { order: "asc" },
        },
        weeks: {
          orderBy: { weekIndex: "asc" },
        },
      },
    });

    if (!challenge) {
      return NextResponse.json(
        { error: "Challenge not found" },
        { status: 404 },
      );
    }

    // Check if user has access
    const hasAccess =
      challenge.organizerUserId === session.userId ||
      challenge.participants.some(
        (p: { userId: string }) => p.userId === session.userId,
      );

    if (!hasAccess) {
      return NextResponse.json({ error: "Access denied" }, { status: 403 });
    }

    return NextResponse.json({
      challenge: {
        ...challenge,
        status:
          challenge.status === "ACTIVE" &&
          challenge.weeks.every((w) => w.status === "LOCKED")
            ? "COMPLETED"
            : challenge.status,
      },
    });
  } catch (error) {
    console.error("Get challenge error:", error);
    return NextResponse.json(
      { error: "Failed to fetch challenge" },
      { status: 500 },
    );
  }
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ challengeId: string }> },
) {
  try {
    const session = await getSession();
    requireValue(session, "Sign in first.", 401);
    const b = await request.json(),
      { challengeId } = await params;
    const challenge = await withSeason(challengeId, async (tx) => {
      const old = await tx.challenge.findUnique({
        where: { id: challengeId },
        include: {
          weeks: { orderBy: { weekIndex: "asc" } },
          taskTemplates: { where: { active: true } },
        },
      });
      requireValue(
        old && old.organizerUserId === session.userId,
        "Organizer only.",
        403,
      );
      const data = settings({ ...old, ...b }, old.numberOfWeeks);
      const changeDate =
        b.startDate !== undefined && b.startDate !== dateKey(old.startDate);
      requireValue(
        b.workoutMode === undefined || b.workoutMode === old.workoutMode,
        "Choose the scoring format when creating a season.",
      );
      requireValue(
        !old.workoutMode ||
          b.weeklyGoal === undefined ||
          b.weeklyGoal === old.weeklyGoal,
        "Workout seasons use a three-day goal.",
      );
      const weeklyGoal = old.workoutMode
        ? old.weeklyGoal
        : goal(
            b.weeklyGoal === undefined ? old.weeklyGoal : b.weeklyGoal,
            old.taskTemplates.length,
          );
      const started = old.weeks[0].startDate <= new Date();
      requireValue(
        !started ||
          (!changeDate &&
            weeklyGoal === old.weeklyGoal &&
            data.buyInAmount === Number(old.buyInAmount) &&
            data.weeklyPrizePercent === Number(old.weeklyPrizePercent) &&
            data.grandPrizePercent === Number(old.grandPrizePercent) &&
            data.tokenChampPrizePercent === Number(old.tokenChampPrizePercent)),
        "Dates, scoring and prize rules are fixed once play starts.",
      );
      let startDate;
      if (changeDate) {
        const next = schedule(b.startDate, old.numberOfWeeks);
        startDate = next.startDate;
        for (const week of old.weeks)
          await tx.week.update({
            where: { id: week.id },
            data: next.weeks[week.weekIndex],
          });
      }
      return tx.challenge.update({
        where: { id: challengeId },
        data: { ...data, weeklyGoal, startDate },
      });
    });
    return Response.json({ challenge });
  } catch (e) {
    return failure(e);
  }
}
// DELETE /api/challenges/[challengeId] - Delete challenge
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ challengeId: string }> },
) {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { challengeId } = await params;

    // Check if user is organizer
    const challenge = await prisma.challenge.findUnique({
      where: { id: challengeId },
      select: {
        organizerUserId: true,
        name: true,
      },
    });

    if (!challenge) {
      return NextResponse.json(
        { error: "Challenge not found" },
        { status: 404 },
      );
    }

    if (challenge.organizerUserId !== session.userId) {
      return NextResponse.json(
        { error: "Only organizer can delete challenge" },
        { status: 403 },
      );
    }

    const { count } = await prisma.challenge.deleteMany({
      where: {
        id: challengeId,
        organizerUserId: session.userId,
        weeks: { none: { startDate: { lte: new Date() } } },
      },
    });
    if (!count)
      return NextResponse.json(
        { error: "Only unstarted seasons may be deleted." },
        { status: 409 },
      );

    return NextResponse.json({
      success: true,
      message: `Challenge "${challenge.name}" deleted successfully`,
    });
  } catch (error) {
    console.error("Delete challenge error:", error);
    return NextResponse.json(
      { error: "Failed to delete challenge" },
      { status: 500 },
    );
  }
}
