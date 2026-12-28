import { emailRecoveryEnabled } from "@/lib/recovery";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import Access from "@/components/access";
import { Header } from "@/components/shell";
import { redirect } from "next/navigation";
export default async function Account() {
  const s = await getSession();
  if (!s) redirect("/login");
  const u = await prisma.user.findUniqueOrThrow({
    where: { id: s.userId },
    select: { displayName: true },
  });
  return (
    <>
      <Header />
      <main className="frame narrow stack">
        <p className="tag">Account</p>
        <h1>{s.email}</h1>
        {emailRecoveryEnabled() && (
          <p className="muted">
            We’ll send a code to this address if you forget your PIN.
          </p>
        )}
        <Access mode="name" name={u.displayName} />
        <Access mode="change" />
        <form method="post" action="/api/auth/logout">
          <button className="btn ghost">Sign out</button>
        </form>
      </main>
    </>
  );
}
