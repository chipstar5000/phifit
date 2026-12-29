import { getSession } from "@/lib/auth";
import { notFound, redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import Link from "next/link";
import { weekDates } from "@/lib/workouts";
import { publicLog } from "@/lib/workout-data";
import WorkoutLog from "@/components/workout-log";
import { isOpen, dateKey, easternDay } from "@/lib/weeks";
import { Header } from "@/components/shell";
import WeekView from "@/components/week-view";
import WeeklyLeaderboard from "@/components/weekly-leaderboard";
import SideChallengeList from "@/components/side-challenge-list";

export default async function Week({
  params,
}: {
  params: Promise<{ challengeId: string; weekId: string }>;
}) {
  const s = await getSession();
  if (!s) redirect("/login");
  const { challengeId, weekId } = await params;
  const c = await prisma.challenge.findFirst({
    where: { id: challengeId, participants: { some: { userId: s.userId } } },
    include: {
      taskTemplates: { where: { active: true }, orderBy: { order: "asc" } },
      weeks: { orderBy: { weekIndex: "asc" } },
    },
  });
  const w = c?.weeks.find((w) => w.id === weekId);
  if (!c || !w) notFound();
  const host = c.organizerUserId === s.userId,
    here = "/challenges/" + c.id;
  const logs = c.workoutMode
    ? await prisma.workoutDay.findMany({
        where: { weekId, userId: s.userId },
        orderBy: { day: "asc" },
      })
    : [];
  const checks = c.workoutMode
    ? []
    : await prisma.completion.findMany({
        where: { weekId, userId: s.userId },
        select: {
          taskTemplateId: true,
          source: true,
          editedBy: { select: { displayName: true } },
        },
      });
  const open = c.status === "ACTIVE" && isOpen(w);
  return (
    <>
      <Header />
      <main className="frame stack">
        <div className="row">
          <Link className="textlink" href={here}>
            ← {c.name}
          </Link>
          <div className="line">
            {host && (
              <Link
                className="textlink"
                href={here + "/weeks/" + w.id + "/admin"}
              >
                Admin
              </Link>
            )}
            <Link className="textlink" href={here + "/leaderboard"}>
              Standings
            </Link>
          </div>
        </div>
        <nav aria-label="Weeks" className="weeknav">
          {c.weeks.map((week, i) => (
            <Link
              aria-label={"Week " + (i + 1)}
              aria-current={week.id === w.id ? "page" : undefined}
              key={week.id}
              href={here + "/weeks/" + week.id}
            >
              {i + 1}
            </Link>
          ))}
        </nav>
        <div className="gridfit">
          {c.workoutMode ? (
            <WorkoutLog
              key={weekId}
              base={"/api" + here + "/weeks/" + weekId}
              weekIndex={w.weekIndex}
              dates={weekDates(w.startDate)}
              today={dateKey(easternDay())}
              initial={logs.map(publicLog)}
              open={open}
              locked={w.status === "LOCKED"}
            />
          ) : (
            <WeekView
              key={w.id}
              challengeId={c.id}
              weekId={w.id}
              weekIndex={w.weekIndex}
              goal={c.weeklyGoal}
              open={open}
              locked={w.status === "LOCKED"}
              startDate={w.startDate}
              endDate={w.endDate}
              tasks={c.taskTemplates}
              userCompletions={checks}
            />
          )}
          <div className="stack">
            <WeeklyLeaderboard
              challengeId={c.id}
              weekId={w.id}
              currentUserId={s.userId}
              isLocked={w.status === "LOCKED"}
            />
            <SideChallengeList
              key={w.id}
              challengeId={c.id}
              weekId={w.id}
              currentUserId={s.userId}
              isOrganizer={host}
              open={open}
            />
          </div>
        </div>
      </main>
    </>
  );
}
