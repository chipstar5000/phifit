import { changeTask } from "@/lib/tasks";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";

// GET /api/challenges/[challengeId]/tasks - Get task templates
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

    // Check access
    const challenge = await prisma.challenge.findUnique({
      where: { id: challengeId },
      select: {
        organizerUserId: true,
        participants: {
          where: { userId: session.userId },
          select: { userId: true },
        },
      },
    });

    if (!challenge) {
      return NextResponse.json(
        { error: "Challenge not found" },
        { status: 404 },
      );
    }

    const hasAccess =
      challenge.organizerUserId === session.userId ||
      challenge.participants.length > 0;

    if (!hasAccess) {
      return NextResponse.json({ error: "Access denied" }, { status: 403 });
    }

    // Get tasks
    const tasks = await prisma.taskTemplate.findMany({
      where: { challengeId },
      orderBy: { order: "asc" },
    });

    return NextResponse.json({ tasks });
  } catch (error) {
    console.error("Get tasks error:", error);
    return NextResponse.json(
      { error: "Failed to fetch tasks" },
      { status: 500 },
    );
  }
}

export const POST = changeTask;
