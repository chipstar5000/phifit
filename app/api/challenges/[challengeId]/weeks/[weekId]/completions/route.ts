import { weekAction } from "@/lib/checkins";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";

// GET /api/challenges/[challengeId]/weeks/[weekId]/completions
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ challengeId: string; weekId: string }> },
) {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { challengeId, weekId } = await params;

    // Verify access
    const participant = await prisma.participant.findUnique({
      where: {
        challengeId_userId: {
          challengeId,
          userId: session.userId,
        },
      },
    });

    if (!participant) {
      return NextResponse.json({ error: "Access denied" }, { status: 403 });
    }

    // Get completions for this week
    const completions = await prisma.completion.findMany({
      where: {
        challengeId,
        weekId,
      },
      include: {
        user: {
          select: {
            id: true,
            displayName: true,
          },
        },
        taskTemplate: {
          select: {
            id: true,
            name: true,
            points: true,
          },
        },
        editedBy: {
          select: {
            displayName: true,
          },
        },
      },
    });

    return NextResponse.json({ completions });
  } catch (error) {
    console.error("Get completions error:", error);
    return NextResponse.json(
      { error: "Failed to fetch completions" },
      { status: 500 },
    );
  }
}

export const POST = weekAction("check");
