import { saveWorkout } from "./workout-data";
import { getSession } from "./auth";
import { failure, requireValue } from "./http";
import { withSeason } from "./prisma";
import { reconcile } from "./tokens";
import { closeWeek } from "./lifecycle";
import { isOpen } from "./weeks";
type Action = "check" | "correct" | "lock" | "recalculate";
export function weekAction(action: Action) {
  return async function (
    request: Request,
    { params }: { params: Promise<{ challengeId: string; weekId: string }> },
  ) {
    try {
      const session = await getSession();
      requireValue(session, "Sign in first.", 401);
      const { challengeId, weekId } = await params;
      const body = action === "recalculate" ? {} : await request.json();
      const result = await withSeason(challengeId, async (tx) => {
        const week = await tx.week.findFirst({
          where: { id: weekId, challengeId },
          include: {
            challenge: {
              select: {
                organizerUserId: true,
                status: true,
                workoutMode: true,
              },
            },
          },
        });
        requireValue(week, "Week not found.", 404);
        const admin = action !== "check";
        requireValue(
          !admin || week.challenge.organizerUserId === session.userId,
          "Organizer only.",
          403,
        );
        const now = new Date();
        if (action === "lock") {
          if (body.action === "lock")
            return { week: await closeWeek(tx, challengeId, weekId, now) };
          requireValue(
            body.action === "unlock" &&
              week.status === "LOCKED" &&
              now >= week.startDate &&
              now <= week.endDate,
            "Only this week can be reopened. Use the admin grid for past corrections.",
          );
          await tx.challenge.update({
            where: { id: challengeId },
            data: { status: "ACTIVE" },
          });
          return {
            week: await tx.week.update({
              where: { id: weekId },
              data: { status: "OPEN", lockedAt: null, finalizedAt: null },
            }),
          };
        }
        if (action === "recalculate") {
          requireValue(week.status === "LOCKED", "Lock the week first.");
          return reconcile(tx, challengeId, weekId);
        }
        requireValue(
          admin
            ? now >= week.startDate
            : week.challenge.status === "ACTIVE" && isOpen(week, now),
          "This week isn’t open.",
          409,
        );
        const userId = admin ? body.userId : session.userId;
        requireValue(typeof userId === "string", "Choose a player.");
        requireValue(
          await tx.participant.findFirst({ where: { challengeId, userId } }),
          "Not a participant.",
          403,
        );
        let result;
        if (week.challenge.workoutMode) {
          const log = await saveWorkout(tx, week, userId, body, admin, now);
          result = { success: true, log };
        } else {
          const { taskTemplateId, completed } = body;
          requireValue(
            typeof completed === "boolean" &&
              typeof taskTemplateId === "string",
            "Invalid completion.",
          );
          requireValue(
            await tx.taskTemplate.findFirst({
              where: { id: taskTemplateId, challengeId, active: true },
            }),
            "Task not found.",
            404,
          );
          const fields = { challengeId, userId, weekId, taskTemplateId };
          let completion;
          if (completed) {
            const edit = admin
              ? {
                  source: "ORGANIZER_EDIT" as const,
                  editedByUserId: session.userId,
                  editedAt: now,
                  note: body.note || null,
                }
              : {};
            completion = await tx.completion.upsert({
              where: {
                weekId_taskTemplateId_userId: {
                  userId,
                  weekId,
                  taskTemplateId,
                },
              },
              create: { ...fields, ...edit },
              update: edit,
              include: {
                editedBy: { select: { displayName: true } },
                user: { select: { id: true, displayName: true } },
                taskTemplate: {
                  select: { id: true, name: true, points: true },
                },
              },
            });
          } else await tx.completion.deleteMany({ where: fields });
          result = { success: true, completed, completion };
        }
        if (week.status === "LOCKED")
          await reconcile(tx, challengeId, weekId, userId);
        else if (week.status === "UPCOMING")
          await tx.week.update({
            where: { id: weekId },
            data: { status: "OPEN" },
          });
        return result;
      });
      return Response.json(result);
    } catch (e) {
      return failure(e);
    }
  };
}
