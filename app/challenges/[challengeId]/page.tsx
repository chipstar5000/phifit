import WorkoutGuide from "@/components/workout-guide";
import { rules } from "@/lib/workouts";
import { getSession } from "@/lib/auth";
import { notFound, redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import Link from "next/link";
import { calculateEndDate, formatDay, isOpen, weekLabel } from "@/lib/weeks";
import { Header, Lanes } from "@/components/shell";
import TaskManager from "@/components/task-manager";
import ParticipantManager from "@/components/participant-manager";
import TokenBalance from "@/components/token-balance";
import DeleteChallengeButton from "@/components/delete-challenge-button";
import Invite from "@/components/invite";

export default async function Season({
  params,
}: {
  params: Promise<{ challengeId: string }>;
}) {
  const s = await getSession();
  if (!s) redirect("/login");
  const { challengeId: id } = await params;
  const c = await prisma.challenge.findFirst({
    where: { id, participants: { some: { userId: s.userId } } },
    include: {
      invite: { select: { expiresAt: true } },
      participants: {
        include: {
          user: { select: { id: true, displayName: true, email: true } },
        },
        orderBy: { joinedAt: "asc" },
      },
      weeks: { orderBy: { weekIndex: "asc" } },
      taskTemplates: { orderBy: { order: "asc" } },
      _count: { select: { completions: true } },
    },
  });
  if (!c) notFound();
  const host = s.userId === c.organizerUserId,
    here = "/challenges/" + id,
    now = new Date();
  const current = c.weeks.find((w) => isOpen(w, now)),
    started = c.weeks[0].startDate <= now;
  const ended =
    c.status !== "ACTIVE" ||
    c.weeks.every((w) => now > w.endDate || w.status === "LOCKED");
  const pool = Number(c.buyInAmount) * c.participants.length;
  const share = (percent: unknown) =>
    "$" + ((pool * Number(percent)) / 100).toFixed(2);
  return (
    <>
      <Header />
      <main className="frame stack">
        <div className="row">
          <Link href="/dashboard" className="textlink">
            ← Seasons
          </Link>
          {host && (
            <div className="line">
              {!ended && (
                <Link className="textlink" href={here + "/edit"}>
                  Edit season
                </Link>
              )}
              <Link
                className="btn slim ghost"
                href={"/challenges/new?copy=" + id}
              >
                Run it again
              </Link>
            </div>
          )}
        </div>
        <section className="banner stack">
          <Lanes />
          <p className="tag">
            {ended
              ? "Past season"
              : current
                ? "Week " + (current.weekIndex + 1)
                : "Upcoming"}{" "}
            · {formatDay(c.startDate)} –{" "}
            {formatDay(calculateEndDate(c.startDate, c.numberOfWeeks), true)}
          </p>
          <h1>{c.name}</h1>
          {c.description && <p>{c.description}</p>}
          <p>
            {c.workoutMode
              ? rules +
                " Most weeks on target wins. Total workout points break ties."
              : c.weeklyGoal
                ? "Hit " +
                  c.weeklyGoal +
                  " tasks in as many weeks as possible. Points break ties."
                : "Highest total points wins."}{" "}
            {!c.workoutMode && "Perfect weeks earn one token."}
          </p>
          <div className="line">
            {current && (
              <Link className="btn bright" href={here + "/week"}>
                {c.workoutMode ? "Log workout" : "Check in"}
              </Link>
            )}
            <Link className="textlink" href={here + "/leaderboard"}>
              Season standings
            </Link>
            <TokenBalance challengeId={id} />
          </div>
        </section>
        {!ended &&
          c.weeks.some(
            (w) => w.status !== "LOCKED" && +w.endDate + 1 - 6 * 3600000 > +now,
          ) && (
            <div className="row">
              <p className="muted">
                Get a 6 pm Eastern reminder on the last day of each week.
              </p>
              <a
                download
                className="textlink"
                href={"/api/challenges/" + id + "/calendar"}
              >
                Add to calendar (.ics)
              </a>
            </div>
          )}
        <div className="gridfit">
          <div className="stack">
            <section className="panel">
              {c.workoutMode ? (
                <WorkoutGuide />
              ) : (
                <TaskManager
                  isOrganizer={
                    host &&
                    !ended &&
                    !c._count.completions &&
                    !c.weeks.some((w) => w.status === "LOCKED")
                  }
                  initialTasks={c.taskTemplates.map(
                    ({ name, description, points, active, id, order }) => ({
                      name,
                      description,
                      points,
                      active,
                      id,
                      order,
                    }),
                  )}
                  challengeId={id}
                />
              )}
            </section>
            {pool > 0 && (
              <section className="panel stack tight">
                <p className="tag">Prize pool · display only</p>
                <h2>${pool.toFixed(2)}</h2>
                <p>
                  ${Number(c.buyInAmount).toFixed(2)} per player ·{" "}
                  {share(c.weeklyPrizePercent)} each week ·{" "}
                  {share(c.grandPrizePercent)} overall ·{" "}
                  {share(c.tokenChampPrizePercent)} for tokens
                </p>
              </section>
            )}
            <section className="panel stack">
              {host && !ended && (
                <Invite
                  id={id}
                  active={!!c.invite && c.invite.expiresAt > now}
                />
              )}
              <ParticipantManager
                challengeId={id}
                initialParticipants={c.participants.map((p) => ({
                  id: p.id,
                  userId: p.userId,
                  user: { ...p.user, email: host ? p.user.email : "" },
                }))}
                organizerUserId={c.organizerUserId}
                currentUserId={s.userId}
                started={started}
                ended={ended}
              />
            </section>
          </div>
          <section className="panel stack">
            <h2>Weekly schedule</h2>
            <p className="muted">
              {c.weeks[0].startDate.getUTCHours() === 0
                ? "Original UTC schedule"
                : c.workoutMode
                  ? "Log workouts by 11:59 pm Eastern on the last day. Each day counts once, up to five points per week."
                  : "Complete tasks before midnight Eastern on the final day."}
            </p>
            {c.weeks.map((w) => {
              const url = here + "/weeks/" + w.id;
              return (
                <div key={w.id} className="seasonRow">
                  <Link href={url}>
                    <strong>Week {w.weekIndex + 1}</strong>
                    <p className="muted">{weekLabel(w.startDate, w.endDate)}</p>
                  </Link>
                  <div className="line">
                    <Link className="pill" href={url}>
                      {w.status === "LOCKED"
                        ? "Results"
                        : w.startDate > now
                          ? "Preview"
                          : now > w.endDate
                            ? "Closing"
                            : "Open"}
                    </Link>
                    {host && (
                      <Link className="textlink" href={url + "/admin"}>
                        Admin
                      </Link>
                    )}
                  </div>
                </div>
              );
            })}
          </section>
        </div>
        {host && !started && (
          <details>
            <summary>Delete this season</summary>
            <DeleteChallengeButton challengeId={id} challengeName={c.name} />
          </details>
        )}
      </main>
    </>
  );
}
