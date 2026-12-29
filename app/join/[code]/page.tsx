import Link from "next/link";
import { Brand } from "@/components/shell";
import { getSession } from "@/lib/auth";
import { digest } from "@/lib/credentials";
import { prisma } from "@/lib/prisma";
import Invite from "@/components/invite";
export default async function Page({
  params,
}: {
  params: Promise<{ code: string }>;
}) {
  const { code } = await params,
    s = await getSession();
  const invitation = await prisma.invite.findFirst({
    where: {
      digest: digest(code),
      expiresAt: { gt: new Date() },
      challenge: { status: "ACTIVE" },
    },
    select: {
      challenge: {
        select: {
          id: true,
          name: true,
          buyInAmount: true,
          numberOfWeeks: true,
          weeklyGoal: true,
          workoutMode: true,
          taskTemplates: { where: { active: true }, select: { name: true } },
          organizer: { select: { displayName: true } },
        },
      },
    },
  });
  const c = invitation?.challenge;
  const query = "?redirect=" + encodeURIComponent("/join/" + code);
  return (
    <main className="entry stack">
      <Brand href="/" />
      <section className="stack panel">
        {c ? (
          <>
            <p className="tag">Invitation from {c.organizer.displayName}</p>
            <h2>{c.name}</h2>
            <p>
              {c.numberOfWeeks} weeks ·{" "}
              {c.workoutMode
                ? "3 workout days a week"
                : c.weeklyGoal
                  ? "Aim for " + c.weeklyGoal + " tasks a week"
                  : "Most points wins"}{" "}
              ·{" "}
              {Number(c.buyInAmount)
                ? "$" + c.buyInAmount + " buy-in"
                : "No buy-in"}
            </p>
            <p className="muted">
              {c.workoutMode
                ? "Repeat a favorite or mix activities to reach 100% each day. Five days make a perfect week and earn one token."
                : c.taskTemplates.map((t) => t.name).join(" · ")}
            </p>
            {s ? (
              <>
                <p>Joining as {s.email}</p>
                <Invite id={c.id} code={code} />
              </>
            ) : (
              <>
                <Link href={"/register" + query} className="btn">
                  Create an account
                </Link>
                <Link href={"/login" + query} className="btn ghost">
                  Sign in
                </Link>
              </>
            )}
          </>
        ) : (
          <p>This link is no longer active. Ask the organizer for a new one.</p>
        )}
      </section>
    </main>
  );
}
