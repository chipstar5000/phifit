import { getSession } from "./auth";
import { requireValue, failure } from "./http";
import { withSeason } from "./prisma";
import { taskList } from "./season";
export async function changeTask(
  request: Request,
  { params }: { params: Promise<{ challengeId: string; taskId?: string }> },
) {
  try {
    const session = await getSession();
    requireValue(session, "Sign in first.", 401);
    const { challengeId, taskId } = await params;
    const input =
      request.method === "DELETE" ? { active: false } : await request.json();
    const task = await withSeason(challengeId, async (tx) => {
      const c = await tx.challenge.findUnique({
        where: { id: challengeId },
        include: {
          taskTemplates: true,
          weeks: { orderBy: { weekIndex: "asc" }, take: 1 },
        },
      });
      requireValue(
        c && c.organizerUserId === session.userId,
        "Organizer only.",
        403,
      );
      requireValue(
        !c.workoutMode,
        "Workout days use the activity guide instead of tasks.",
        409,
      );
      const old = c.taskTemplates.find((t) => t.id === taskId);
      requireValue(!taskId || old, "Task not found.", 404);
      const [fields] = taskList([{ ...old, ...input }]);
      const active = input.active ?? old?.active ?? true;
      requireValue(typeof active === "boolean", "Invalid task.");
      const count =
        c.taskTemplates.filter((t) => t.active && t.id !== taskId).length +
        Number(active);
      requireValue(
        count >= (c.weeklyGoal ?? 0) && count <= 50,
        "Keep enough active tasks for your weekly goal.",
      );
      requireValue(
        c.weeks[0].startDate > new Date() ||
          (!(await tx.completion.count({ where: { challengeId } })) &&
            !(await tx.week.count({
              where: { challengeId, status: "LOCKED" },
            }))),
        "Tasks are fixed after scoring starts.",
      );
      const data = {
        ...fields,
        active,
        order: old?.order ?? c.taskTemplates.length,
      };
      return old
        ? tx.taskTemplate.update({ where: { id: old.id }, data })
        : tx.taskTemplate.create({ data: { challengeId, ...data } });
    });
    return Response.json({ task });
  } catch (e) {
    return failure(e);
  }
}
