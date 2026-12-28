import { getSession } from "./auth";
import { digest, newCode, emailAddress } from "./credentials";
import { withSeason } from "./prisma";
import { requireValue, failure } from "./http";

type Context = { params: Promise<{ challengeId: string }> };
export function roster(action: "issue" | "revoke" | "join" | "add" | "remove") {
  return async function (request: Request, { params }: Context) {
    try {
      const session = await getSession();
      requireValue(session, "Sign in first.", 401);
      const { challengeId } = await params;
      const body =
        action === "join" || action === "add" ? await request.json() : {};
      const result = await withSeason(challengeId, async (tx) => {
        const c = await tx.challenge.findUnique({
          where: { id: challengeId },
          include: { weeks: { orderBy: { weekIndex: "desc" }, take: 1 } },
        });
        requireValue(c, "No such competition.", 404);
        const host = c.organizerUserId === session.userId;
        const now = new Date();
        if (action === "remove") {
          const userId = new URL(request.url).searchParams.get("userId");
          requireValue(
            userId &&
              (host || userId === session.userId) &&
              userId !== c.organizerUserId,
            "Cannot remove this participant.",
            403,
          );
          requireValue(
            !(await tx.week.count({
              where: { challengeId, startDate: { lte: now } },
            })),
            "The roster is locked after kickoff.",
          );
          await tx.participant.deleteMany({ where: { challengeId, userId } });
          return { success: true };
        }
        requireValue(host || action === "join", "Organizer only.", 403);
        if (action === "revoke") {
          await tx.invite.deleteMany({ where: { challengeId } });
          return { success: true };
        }
        requireValue(
          c.status === "ACTIVE" && c.weeks[0]?.endDate >= now,
          "This season has ended.",
        );
        if (action === "issue") {
          const code = newCode();
          const data = {
            digest: digest(code),
            expiresAt: new Date(
              Math.min(+now + 14 * 86400000, +c.weeks[0].endDate),
            ),
          };
          await tx.invite.upsert({
            where: { challengeId },
            create: { challengeId, ...data },
            update: data,
          });
          return { code, expiresAt: data.expiresAt };
        }
        let userId = session.userId;
        if (action === "join") {
          requireValue(
            typeof body.code === "string" &&
              (await tx.invite.findFirst({
                where: {
                  challengeId,
                  digest: digest(body.code),
                  expiresAt: { gt: now },
                },
              })),
            "This invitation is invalid or expired.",
            403,
          );
        } else {
          const user = await tx.user.findUnique({
            where: { email: emailAddress(body.email) },
            select: { id: true },
          });
          requireValue(user, "No account yet. Share a join link instead.", 404);
          userId = user.id;
        }
        const existing = await tx.participant.findFirst({
          where: { challengeId, userId },
        });
        requireValue(
          !existing || action === "join",
          "Already on the roster.",
          409,
        );
        if (existing) return { success: true };
        const participant = await tx.participant.create({
          data: { challengeId, userId },
          include: {
            user: { select: { id: true, displayName: true, email: true } },
          },
        });
        return { participant };
      });
      return Response.json(result, {
        headers: { "Cache-Control": "no-store" },
      });
    } catch (e) {
      return failure(e);
    }
  };
}
