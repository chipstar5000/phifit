import { getSession } from "@/lib/auth";
import { calendar } from "@/lib/calendar";
import { prisma } from "@/lib/prisma";
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ challengeId: string }> },
) {
  const s = await getSession();
  if (!s) return new Response(null, { status: 401 });
  const { challengeId: id } = await params;
  const c = await prisma.challenge.findFirst({
    where: { id, participants: { some: { userId: s.userId } } },
    select: { weeks: { orderBy: { weekIndex: "asc" } } },
  });
  if (!c) return new Response(null, { status: 404 });
  return new Response(calendar(id, c.weeks), {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": "attachment; filename=friendlyfit.ics",
      "Cache-Control": "private, no-store",
    },
  });
}
