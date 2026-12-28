import Link from "next/link";
import { CircleUserRound } from "lucide-react";
export function Brand({ href = "/dashboard" }: { href?: string }) {
  return (
    <Link className="brand" href={href}>
      <svg
        aria-hidden="true"
        width="36"
        height="32"
        viewBox="0 0 36 32"
        fill="currentColor"
      >
        <path d="M10 2h26l-3 7H16L7 30H0z" />
        <path d="M18 12h13l-3 7h-6l-5 11h-7z" fill="#ee572c" />
      </svg>
      FriendlyFit
    </Link>
  );
}
export function Header({ guest = false }: { guest?: boolean }) {
  return (
    <header className="mast">
      <div className="frame row">
        <Brand href={guest ? "/" : "/dashboard"} />
        {guest ? (
          <Link className="btn ghost" href="/login">
            Sign in
          </Link>
        ) : (
          <nav className="line">
            <Link href="/dashboard" className="navlink">
              Seasons
            </Link>
            <Link href="/account" className="line navlink" aria-label="Account">
              <CircleUserRound size={21} />
              <span className="wide">Account</span>
            </Link>
          </nav>
        )}
      </div>
    </header>
  );
}
export function Lanes() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 500 370"
      className="lanes"
      fill="none"
      preserveAspectRatio="xMidYMid slice"
    >
      {Array.from({ length: 13 }, (_, i) => (
        <rect
          key={i}
          x={150 - i * 17}
          y={75 - i * 17}
          width={480 + i * 34}
          height={155 + i * 34}
          rx={77 + i * 17}
          stroke="currentColor"
          strokeWidth={i === 7 ? 9 : 2}
          transform="rotate(-36 260 200)"
        />
      ))}
    </svg>
  );
}
