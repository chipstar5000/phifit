import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { Header, Lanes } from "@/components/shell";
import { standings, splitPrize } from "@/lib/standings";
import TokenLeaderboard from "@/components/token-leaderboard";
import { isOpen } from "@/lib/weeks";

export default async function Board({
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
      participants: {
        select: { userId: true, user: { select: { displayName: true } } },
      },
      weeks: {
        orderBy: { weekIndex: "asc" },
        select: {
          id: true,
          weekIndex: true,
          startDate: true,
          endDate: true,
          status: true,
          workoutDays: {
            where: { qualified: true },
            select: { userId: true, weekId: true, qualified: true },
          },
          completions: {
            select: {
              userId: true,
              weekId: true,
              taskTemplate: { select: { points: true } },
            },
          },
        },
      },
    },
  });
  if (!c) notFound();
  const locked = c.weeks.filter((w) => w.status === "LOCKED");
  const scores = standings(
    c.participants,
    c.workoutMode
      ? locked.flatMap((w) => w.workoutDays)
      : locked.flatMap((w) => w.completions),
    c.weeklyGoal,
  );
  const finished = locked.length === c.numberOfWeeks;
  const pool = Number(c.buyInAmount) * scores.length;
  const share = (n: unknown) => (pool * Number(n)) / 100;
  const grand = share(c.grandPrizePercent);
  const winners = finished && grand ? splitPrize(scores, grand) : [];
  const goal = c.weeklyGoal;
  const now = new Date();
  const here = "/challenges/" + id;
  return (
    <>
      <Header />
      <main className="frame stack">
        <div className="row">
          <Link className="textlink" href={here}>
            ← {c.name}
          </Link>
          {c.weeks.some((w) => isOpen(w, now)) && (
            <Link href={here + "/week"} className="btn slim ghost">
              Check in
            </Link>
          )}
        </div>
        <section className="banner stack">
          <Lanes />
          <p className="tag">
            {locked.length} of {c.numberOfWeeks} weeks final
          </p>
          <h1>{finished ? "Final standings" : "Season standings"}</h1>
          <p>
            {c.workoutMode
              ? "Three workout days put a week on target. Five earn a token. Total points break ties, up to five per week."
              : goal
                ? "Each week with " +
                  goal +
                  " or more tasks counts once. Total points break ties."
                : "Most total points wins."}{" "}
            Only locked weeks count.
          </p>
          {!!winners.length && (
            <div className="line">
              {winners.map((w) => (
                <span key={w.userId} className="pill">
                  {w.displayName} · ${w.prizeAmount.toFixed(2)} grand prize
                </span>
              ))}
            </div>
          )}
        </section>
        <div className="gridfit">
          <section className="panel stack">
            <h2>{goal ? "Weeks on target" : "Total points"}</h2>
            {!locked.length && (
              <p className="muted">
                Rankings begin after the first week closes.
              </p>
            )}
            {scores.map((entry) => (
              <div key={entry.userId} className="stack tight">
                <div className="row">
                  <div className="line">
                    {locked.length > 0 && (
                      <span className="pill">
                        #{entry.rank}
                        {entry.tied ? " · tie" : ""}
                      </span>
                    )}
                    <strong>
                      {entry.displayName}
                      {s.userId === entry.userId && " (you)"}
                    </strong>
                  </div>
                  <b>
                    {goal ? entry.weeksMet + " wk · " : ""}
                    {entry.points} pts
                  </b>
                </div>
                {goal && (
                  <div className="history">
                    {c.weeks.map((w) => {
                      const n = (
                        c.workoutMode ? w.workoutDays : w.completions
                      ).filter((check) => check.userId === entry.userId).length;
                      const status =
                        w.status === "LOCKED"
                          ? n >= goal
                            ? "met"
                            : "missed"
                          : isOpen(w, now)
                            ? "live"
                            : "waiting";
                      const label =
                        "Week " +
                        (w.weekIndex + 1) +
                        " · " +
                        n +
                        (c.workoutMode ? " days · goal " : " of ") +
                        goal +
                        " · " +
                        status;
                      return (
                        <Link
                          key={w.id}
                          title={label}
                          aria-label={label}
                          className={status}
                          href={here + "/weeks/" + w.id}
                        >
                          {status === "waiting" ? "·" : n}
                        </Link>
                      );
                    })}
                  </div>
                )}
              </div>
            ))}
            {goal && (
              <p className="muted">
                Each box shows{" "}
                {c.workoutMode
                  ? "workout days, including days beyond five"
                  : "one week’s task count"}
                . Green means the goal was met. The outlined week is still open.
              </p>
            )}
          </section>
          <div className="stack">
            <TokenLeaderboard
              challengeId={id}
              currentUserId={s.userId}
              tokenChampPrizeAmount={
                share(c.tokenChampPrizePercent) || undefined
              }
            />
            {pool > 0 && (
              <section className="panel stack tight">
                <h2>Prize pool · ${pool.toFixed(2)}</h2>
                <p>
                  ${share(c.weeklyPrizePercent).toFixed(2)} each week · $
                  {grand.toFixed(2)} overall · $
                  {share(c.tokenChampPrizePercent).toFixed(2)} for tokens
                </p>
                <p className="muted">
                  {scores.length} players. Payments are handled outside
                  FriendlyFit.
                </p>
              </section>
            )}
          </div>
        </div>
      </main>
    </>
  );
}
