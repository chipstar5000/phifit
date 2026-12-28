import { Brand } from "./shell";
import Access from "./access";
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
      <Access
        mode={mode}
        back={back}
        message={
          q.reset
            ? "Password updated. Sign in and save a new recovery code in Account."
            : q.logout
              ? "Signed out."
              : ""
        }
        mail={!!(process.env.RESEND_API_KEY && process.env.EMAIL_FROM)}
      />
    </main>
  );
}
