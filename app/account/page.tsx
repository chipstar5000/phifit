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
    select: { displayName: true, recoveryHash: true },
  });
  return (
    <>
      <Header />
      <main className="frame narrow stack">
        <p className="tag">Account</p>
        <h1>{s.email}</h1>
        {!u.recoveryHash && (
          <p className="notice">
            You don’t have a recovery code. Set a password or generate a code
            below to keep access if you forget your login.
          </p>
        )}
        <Access mode="name" name={u.displayName} />
        <Access mode="change" />
        <details>
          <summary>Recovery code</summary>
          <Access mode="rotate" />
        </details>
        <form method="post" action="/api/auth/logout">
          <button className="btn ghost">Sign out</button>
        </form>
      </main>
    </>
  );
}
