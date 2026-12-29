import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { dateKey, nextMonday } from "@/lib/weeks";
import { Header } from "./shell";
import SeasonForm from "./season-form";

export default async function Setup({
  id,
  edit = false,
}: {
  id?: string;
  edit?: boolean;
}) {
  const session = await getSession();
  if (!session) redirect("/login");
  const src = id
    ? await prisma.challenge.findFirst({
        where: { id, organizerUserId: session.userId },
        include: {
          taskTemplates: { where: { active: true }, orderBy: { order: "asc" } },
          _count: { select: { participants: true } },
          weeks: { orderBy: { weekIndex: "asc" }, take: 1 },
        },
      })
    : null;
  if (id && !src) notFound();
  const tasks = src?.taskTemplates.length
    ? src.taskTemplates.map(({ name, description, points }) => ({
        name,
        description,
        points,
      }))
    : [
        "Run 2 miles",
        "200 push-ups",
        "No drinks",
        "Lift 2 × 30 min",
        "Bike 10 miles",
      ].map((name) => ({ name, description: "", points: 1 }));
  const startDate = edit && src ? dateKey(src.startDate) : nextMonday();
  const seed = {
    name: src
      ? edit
        ? src.name
        : src.name.replace(/ 20\d\d$/, "") + " " + startDate.slice(0, 4)
      : "",
    description: src?.description ?? "",
    numberOfWeeks: src?.numberOfWeeks ?? 10,
    startDate,
    tasks,
    workoutMode: src ? src.workoutMode : true,
    weeklyGoal: src ? src.weeklyGoal : 3,
    participants: src?._count.participants ?? 7,
    buyInAmount: Number(src?.buyInAmount ?? 0),
    weeklyPrizePercent: Number(src?.weeklyPrizePercent ?? 0),
    grandPrizePercent: Number(src?.grandPrizePercent ?? 0),
    tokenChampPrizePercent: Number(src?.tokenChampPrizePercent ?? 0),
  };
  return (
    <>
      <Header />
      <main className="frame narrow stack">
        <Link
          className="textlink"
          href={id ? "/challenges/" + id : "/dashboard"}
        >
          ← Back
        </Link>
        <h1>{edit ? "Edit season" : src ? "Run it again" : "New season"}</h1>
        {!edit && src && (
          <p className="notice">
            Copied the season rules. Players and results stay in the original
            season. Invite players after you save.
          </p>
        )}
        <SeasonForm
          seed={seed}
          id={edit ? id : undefined}
          started={edit && !!src && src.weeks[0].startDate <= new Date()}
        />
      </main>
    </>
  );
}
