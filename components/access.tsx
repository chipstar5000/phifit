"use client";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useState } from "react";
import { Eye, EyeOff, Copy, Check } from "lucide-react";

export function CopyButton({ text }: { text: string }) {
  const [state, set] = useState("");
  return (
    <button
      type="button"
      className="btn ghost"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          set("Copied");
        } catch {
          set("Select and copy the text above");
        }
      }}
    >
      {state === "Copied" ? <Check size={17} /> : <Copy size={17} />}
      {state || "Copy"}
    </button>
  );
}
function Secret({
  name,
  label,
  fresh = false,
}: {
  name: string;
  label: string;
  fresh?: boolean;
}) {
  const [visible, set] = useState(false);
  return (
    <div className="field">
      <label htmlFor={name}>{label}</label>
      <div className="secret">
        <input
          id={name}
          name={name}
          required
          type={visible ? "text" : "password"}
          autoComplete={fresh ? "new-password" : "current-password"}
          minLength={fresh ? 12 : 4}
          maxLength={72}
        />
        <button
          type="button"
          aria-label={(visible ? "Hide " : "Show ") + label}
          onClick={() => set(!visible)}
        >
          {visible ? <EyeOff size={19} /> : <Eye size={19} />}
        </button>
      </div>
      {fresh && (
        <small>Use at least 12 characters. A few words work well.</small>
      )}
    </div>
  );
}
type Mode = "login" | "register" | "reset" | "change" | "name" | "rotate";
const titles = {
  login: "Welcome back",
  register: "Create your account",
  reset: "Recover your account",
  change: "Change password",
  name: "Profile",
  rotate: "Replace recovery code",
};
const actions = {
  login: "Sign in",
  register: "Create account",
  reset: "Reset password",
  change: "Save password",
  name: "Save profile",
  rotate: "Generate new code",
};
export default function Access({
  mode,
  back = "/dashboard",
  mail = false,
  name = "",
  message = "",
}: {
  mode: Mode;
  back?: string;
  mail?: boolean;
  name?: string;
  message?: string;
}) {
  const router = useRouter();
  const [code, setCode] = useState(""),
    [busy, setBusy] = useState(false),
    [notice, setNotice] = useState(message),
    [error, setError] = useState("");
  const query =
    back === "/dashboard" ? "" : "?redirect=" + encodeURIComponent(back);
  const profile = ["change", "rotate", "name"].includes(mode);
  const login = mode === "login",
    reset = mode === "reset";
  async function send(form: HTMLFormElement, forgot = false) {
    if (busy) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const data = Object.fromEntries(new FormData(form));
      const response = await fetch(
        "/api/auth/" + (forgot ? "forgot" : profile ? "change" : mode),
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(
            forgot
              ? { email: data.email }
              : { ...data, rotate: mode === "rotate" },
          ),
        },
      );
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Please try again.");
      if (forgot) {
        setNotice(
          "If you have an account, check your inbox for a code. It expires in 30 minutes.",
        );
        return;
      }
      if (login) {
        router.push(back);
        return;
      }
      if (reset) {
        router.push(
          "/login?reset=success" + (query ? "&" + query.slice(1) : ""),
        );
        return;
      }
      if (mode === "name") {
        setNotice("Name saved.");
        return;
      }
      form.reset();
      setCode(result.recovery);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Try again.");
    } finally {
      setBusy(false);
    }
  }
  if (code)
    return (
      <section className="panel stack">
        <p className="tag">
          {mode === "register"
            ? "Account created"
            : mode === "rotate"
              ? "Code replaced"
              : "Password updated"}
        </p>
        <h2>Save this recovery code</h2>
        <p>
          Keep this in your password manager. It works once if you forget your
          password. Any previous code has expired.
        </p>
        <code>{code}</code>
        <CopyButton text={code} />
        <a className="btn" href={profile ? "/account" : back}>
          Continue
        </a>
      </section>
    );
  return (
    <form
      className="panel stack"
      onSubmit={(e) => {
        e.preventDefault();
        send(e.currentTarget);
      }}
    >
      <h2>{titles[mode]}</h2>
      {login && (
        <p className="muted">
          Returning from PhiFit? Use your existing email and PIN.
        </p>
      )}
      {reset && (
        <p>
          Use the recovery code you saved
          {mail
            ? " or request one by email"
            : ". If you never saved one, ask the host to verify your identity privately and issue a 30-minute code"}
          .
        </p>
      )}
      {mode === "rotate" && (
        <p>Replace a lost code. This signs out other devices.</p>
      )}
      {(mode === "register" || mode === "name") && (
        <label>
          Display name
          <input
            autoComplete="nickname"
            name="displayName"
            defaultValue={name}
            required
            minLength={2}
            maxLength={50}
          />
        </label>
      )}
      {!profile && (
        <label>
          Email
          <input
            type="email"
            name="email"
            autoComplete="email"
            autoCapitalize="none"
            required
          />
        </label>
      )}
      {reset && mail && (
        <button
          className="btn ghost"
          type="button"
          disabled={busy}
          onClick={(e) => {
            const f = e.currentTarget.form!;
            if (
              (
                f.elements.namedItem("email") as HTMLInputElement
              ).reportValidity()
            )
              send(f, true);
          }}
        >
          Email me a code
        </button>
      )}
      {reset && (
        <label>
          Recovery code
          <input
            name="code"
            autoComplete="one-time-code"
            spellCheck={false}
            autoCapitalize="none"
            required
          />
        </label>
      )}
      {profile && mode !== "name" && (
        <Secret name="current" label="Current password or PIN" />
      )}
      {mode !== "name" && mode !== "rotate" && (
        <Secret
          name="password"
          label={
            login
              ? "Password or PIN"
              : mode === "register"
                ? "Password"
                : "New password"
          }
          fresh={!login}
        />
      )}
      {login && (
        <Link className="textlink" href={"/recover" + query}>
          Forgot password or PIN?
        </Link>
      )}
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      {notice && (
        <p role="status" className="notice">
          {notice}
        </p>
      )}
      <button className="btn" disabled={busy}>
        {busy ? "Please wait…" : actions[mode]}
      </button>
      {!profile && (
        <Link
          className="textlink center"
          href={(login ? "/register" : "/login") + query}
        >
          {login
            ? "New here? Create an account"
            : reset
              ? "Back to sign in"
              : "Already a member? Sign in"}
        </Link>
      )}
    </form>
  );
}
