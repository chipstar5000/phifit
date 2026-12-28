import { getSession } from "@/lib/auth";
import { redirect } from "next/navigation";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { Header, Lanes } from "@/components/shell";
import Demo from "@/components/demo";
export default async function Home() {
  if (await getSession()) redirect("/dashboard");
  return (
    <>
      <Header guest />
      <main className="frame landing">
        <div>
          <p className="tag">Fitness challenges with friends</p>
          <h1 className="display">
            Make it a<br />
            <em>weekly</em> thing.
          </h1>
          <p className="intro">
            Pick a few habits with your friends. Check them off as you go and
            see how many weeks you can hit your goal together.
          </p>
          <div className="line">
            <Link className="btn" href="/register">
              Get started <ArrowUpRight size={19} />
            </Link>
            <Link className="navlink" href="/login">
              Sign in
            </Link>
          </div>
          <p className="muted">
            Played PhiFit last year? Your email and PIN still work.
          </p>
        </div>
        <div className="poster">
          <Lanes />
          <Demo />
        </div>
      </main>
    </>
  );
}
