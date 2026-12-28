import { redirect, notFound } from "next/navigation";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
export default async function CurrentWeek({
  params,
}: {
  params: Promise<{ challengeId: string }>;
}) {
  const s = await getSession();
  if (!s) redirect("/login");
  const { challengeId } = await params;
  const c = await prisma.challenge.findFirst({
    where: { id: challengeId, participants: { some: { userId: s.userId } } },
    select: {
      id: true,
      weeks: {
        where: { startDate: { lte: new Date() }, endDate: { gte: new Date() } },
        select: { id: true },
        take: 1,
      },
    },
  });
  if (!c) notFound();
  redirect(
    "/challenges/" + c.id + (c.weeks.length ? "/weeks/" + c.weeks[0].id : ""),
  );
}
