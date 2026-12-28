import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowRight, Plus, Repeat2 } from "lucide-react";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { formatDay, isOpen } from "@/lib/weeks";
import { track } from "@/lib/standings";
import { Header, Lanes } from "@/components/shell";

export default async function Dashboard() {
  const s = await getSession();
  if (!s) redirect("/login");
  const userId = s.userId,
    now = new Date();
  const [user, seasons] = await Promise.all([
    prisma.user.findUniqueOrThrow({
      where: { id: userId },
      select: { displayName: true, recoveryHash: true },
    }),
    prisma.challenge.findMany({
      where: { participants: { some: { userId } } },
      orderBy: { startDate: "desc" },
      include: {
        weeks: {
          orderBy: { weekIndex: "asc" },
          select: {
            startDate: true,
            endDate: true,
            weekIndex: true,
            status: true,
            completions: { where: { userId }, select: { id: true } },
          },
        },
        _count: {
          select: {
            participants: true,
            taskTemplates: { where: { active: true } },
          },
        },
      },
    }),
  ]);
  const archived = (c: (typeof seasons)[number]) =>
    c.status !== "ACTIVE" ||
    c.weeks.every((w) => w.endDate < now || w.status === "LOCKED");
  const past = seasons.filter(archived),
    active = seasons.filter((c) => !archived(c));
  return (
    <>
      <Header />
      <main className="frame stack">
        <div className="row">
          <div>
            <p className="tag">Your seasons</p>
            <h1>Hey, {user.displayName.split(" ")[0]}</h1>
          </div>
          <Link href="/challenges/new" className="btn slim">
            <Plus size={18} />
            New season
          </Link>
        </div>
        {active.map((c) => {
          const here = "/challenges/" + c.id;
          const current = c.weeks.find((w) => isOpen(w, now));
          const goal = c.weeklyGoal ?? c._count.taskTemplates;
          const { cells, streak, hits } = track(c.weeks, goal, now);
          return (
            <section key={c.id} className="banner stack">
              <Lanes />
              <p className="tag">
                {current
                  ? "Week " + (current.weekIndex + 1) + " of " + c.numberOfWeeks
                  : "Starts " + formatDay(c.startDate, true)}{" "}
                · {c._count.participants}{" "}
                {c._count.participants === 1 ? "player" : "players"}
              </p>
              <h2>{c.name}</h2>
              {current && (
                <>
                  <div className="score">
                    {current.completions.length}
                    <small>
                      {" "}
                      / {goal}{" "}
                      {c.weeklyGoal
                        ? current.completions.length >= goal
                          ? "goal met"
                          : "to hit goal"
                        : "tasks"}
                    </small>
                  </div>
                  <div>
                    <div className="tile" aria-label="Weekly progress">
                      {cells.map((cell, i) => (
                        <span
                          key={i}
                          className={cell}
                          title={"Week " + (i + 1) + " · " + cell}
                        />
                      ))}
                    </div>
                    <p>
                      {hits}{" "}
                      {c.weeklyGoal ? "weeks on target" : "perfect weeks"} ·{" "}
                      {streak} in a row
                    </p>
                  </div>
                </>
              )}
              <div className="line">
                <Link
                  className="btn bright"
                  href={here + (current ? "/week" : "")}
                >
                  {current ? "Check in" : "Season details"}{" "}
                  <ArrowRight size={19} />
                </Link>
                {current && (
                  <Link className="textlink" href={here}>
                    Season details
                  </Link>
                )}
                <Link className="textlink" href={here + "/leaderboard"}>
                  Standings
                </Link>
              </div>
            </section>
          );
        })}
        {!active.length && (
          <section className="banner stack">
            <Lanes />
            <p className="tag">Next up</p>
            <h2>
              {past.length
                ? "Ready for another season?"
                : "Start a challenge with friends"}
            </h2>
            <p>
              Open a link from your organizer to join, or set a weekly goal for
              a new group.
            </p>
            <Link href="/challenges/new" className="btn bright">
              Set up a season <ArrowRight size={18} />
            </Link>
          </section>
        )}
        {!user.recoveryHash && (
          <p className="notice">
            Keep your account accessible.{" "}
            <Link className="textlink" href="/account">
              Set a password or save a recovery code
            </Link>
          </p>
        )}
        {!!past.length && (
          <section className="panel stack">
            <h2>Past seasons</h2>
            {past.map((c) => (
              <div className="seasonRow" key={c.id}>
                <div>
                  <Link href={"/challenges/" + c.id}>
                    <strong>{c.name}</strong>
                  </Link>
                  <p className="muted">
                    {formatDay(c.startDate, true)} · {c.numberOfWeeks} weeks ·{" "}
                    {c._count.participants}{" "}
                    {c._count.participants === 1 ? "player" : "players"}
                  </p>
                </div>
                <div className="line">
                  <Link
                    className="textlink"
                    href={"/challenges/" + c.id + "/leaderboard"}
                  >
                    Standings
                  </Link>
                  {c.organizerUserId === userId && (
                    <Link
                      className="btn slim ghost"
                      href={"/challenges/new?copy=" + c.id}
                    >
                      <Repeat2 size={17} />
                      Run it again
                    </Link>
                  )}
                </div>
              </div>
            ))}
          </section>
        )}
      </main>
    </>
  );
}
