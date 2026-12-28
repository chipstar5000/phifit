import { Brand } from "./shell";
import Access, { Recovery } from "./access";
import { emailRecoveryEnabled, lifetimeMinutes } from "@/lib/recovery";
import { getSession } from "@/lib/auth";
import { redirect } from "next/navigation";
export type Query = Promise<{
  redirect?: string;
  reset?: string;
  logout?: string;
}>;
export async function Entry({
  mode,
  query,
}: {
  mode: "login" | "register" | "reset";
  query: Query;
}) {
  const q = await query;
  const back =
    typeof q.redirect === "string" &&
    /^\/(join|challenges)\/[A-Za-z0-9_/-]+$/.test(q.redirect)
      ? q.redirect
      : "/dashboard";
  if (mode !== "reset" && (await getSession())) redirect(back);
  return (
    <main className="entry stack">
      <Brand href="/" />
      {mode === "reset" ? (
        <Recovery
          back={back}
          mail={emailRecoveryEnabled()}
          minutes={lifetimeMinutes}
        />
      ) : (
        <Access
          mode={mode}
          back={back}
          message={
            q.reset === "success"
              ? "PIN updated. Sign in with your new PIN."
              : q.logout
                ? "Signed out."
                : ""
          }
        />
      )}
    </main>
  );
}
