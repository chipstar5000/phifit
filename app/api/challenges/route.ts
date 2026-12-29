import { GOAL_DAYS } from "@/lib/workouts";
import { requireValue, failure } from "@/lib/http";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { schedule, settings, goal, taskList } from "@/lib/season";

// GET /api/challenges - List user's challenges
export async function GET() {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const challenges = await prisma.challenge.findMany({
      where: {
        OR: [
          { organizerUserId: session.userId },
          {
            participants: {
              some: {
                userId: session.userId,
              },
            },
          },
        ],
      },
      include: {
        organizer: {
          select: {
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
        },
        _count: {
          select: {
            participants: true,
            taskTemplates: true,
            weeks: { where: { status: { not: "LOCKED" } } },
          },
        },
      },
      orderBy: {
        startDate: "desc",
      },
    });

    return NextResponse.json({
      challenges: challenges.map((c) => ({
        ...c,
        status:
          c.status === "ACTIVE" && !c._count.weeks ? "COMPLETED" : c.status,
      })),
    });
  } catch (error) {
    console.error("Get challenges error:", error);
    return NextResponse.json(
      { error: "Failed to fetch challenges" },
      { status: 500 },
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const session = await getSession();
    requireValue(session, "Sign in first.", 401);
    const b = await request.json();
    const { weeks, startDate } = schedule(b.startDate, b.numberOfWeeks);
    const workoutMode = b.workoutMode === true;
    const tasks = workoutMode ? [] : taskList(b.tasks ?? []);
    const challenge = await prisma.challenge.create({
      data: {
        ...settings(b, weeks.length),
        numberOfWeeks: weeks.length,
        startDate,
        workoutMode,
        weeklyGoal: workoutMode ? GOAL_DAYS : goal(b.weeklyGoal, tasks.length),
        organizerUserId: session.userId,
        participants: { create: { userId: session.userId, buyInPaid: true } },
        weeks: { create: weeks },
        taskTemplates: { create: tasks },
      },
    });
    return Response.json({ challenge }, { status: 201 });
  } catch (e) {
    return failure(e);
  }
}
