"use client";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useEffect, useState } from "react";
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
  const [previousPassword, setPreviousPassword] = useState(false);
  return (
    <div className="field">
      <label htmlFor={name}>
        {previousPassword ? "Previous password" : label}
      </label>
      <div className="secret">
        <input
          id={name}
          name={name}
          required
          type={visible ? "text" : "password"}
          autoComplete={fresh ? "off" : "current-password"}
          inputMode={previousPassword ? "text" : "numeric"}
          pattern={fresh ? "[0-9]{6}" : undefined}
          title={fresh ? "Use exactly 6 digits" : undefined}
          minLength={fresh ? 6 : 4}
          maxLength={fresh ? 6 : 72}
        />
        <button
          type="button"
          aria-label={(visible ? "Hide " : "Show ") + label}
          onClick={() => set(!visible)}
        >
          {visible ? <EyeOff size={19} /> : <Eye size={19} />}
        </button>
      </div>
      {fresh ? (
        label === "New PIN" && <small>Choose 6 digits.</small>
      ) : (
        <button
          type="button"
          className="textlink mt-2"
          onClick={() => {
            setPreviousPassword(!previousPassword);
            set(false);
          }}
        >
          {previousPassword ? "Use a PIN" : "Use a previous password"}
        </button>
      )}
    </div>
  );
}
function returnQuery(back: string) {
  return back === "/dashboard" ? "" : "?redirect=" + encodeURIComponent(back);
}
async function submit(action: string, data: object) {
  const response = await fetch("/api/auth/" + action, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
  if (!response.ok) {
    const result = await response.json().catch(() => null);
    throw new Error(result?.error || "Please try again.");
  }
}

type Mode = "login" | "register" | "change" | "name";
const titles = {
  login: "Welcome back",
  register: "Create your account",
  change: "Change PIN",
  name: "Profile",
};
const actions = {
  login: "Sign in",
  register: "Create account",
  change: "Save PIN",
  name: "Save profile",
};
export default function Access({
  mode,
  back = "/dashboard",
  name = "",
  message = "",
}: {
  mode: Mode;
  back?: string;
  name?: string;
  message?: string;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false),
    [notice, setNotice] = useState(message),
    [error, setError] = useState("");
  const query = returnQuery(back);
  const profile = mode === "change" || mode === "name";
  const login = mode === "login";
  async function send(form: HTMLFormElement) {
    if (busy) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await submit(
        profile ? "change" : mode,
        Object.fromEntries(new FormData(form)),
      );
      if (!profile) {
        router.push(back);
        return;
      }
      if (mode === "name") {
        setNotice("Name saved.");
        return;
      }
      form.reset();
      setNotice("PIN updated. Your other devices have been signed out.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Try again.");
    } finally {
      setBusy(false);
    }
  }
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
      {mode === "change" && <Secret name="current" label="Current PIN" />}
      {mode !== "name" && (
        <Secret
          name="pin"
          label={
            login
              ? "PIN"
              : mode === "register"
                ? "Choose a 6-digit PIN"
                : "New PIN"
          }
          fresh={!login}
        />
      )}
      {login && (
        <Link className="textlink" href={"/recover" + query}>
          Forgot PIN?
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
          {login ? "New here? Create an account" : "Already a member? Sign in"}
        </Link>
      )}
    </form>
  );
}

export function Recovery({
  back,
  mail,
  minutes,
}: {
  back: string;
  mail: boolean;
  minutes: number;
}) {
  const router = useRouter();
  const query = returnQuery(back);
  const [step, setStep] = useState<"request" | "sent" | "manual">(
    mail ? "request" : "manual",
  );
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [seconds, setSeconds] = useState(0);
  const [resend, setResend] = useState(false);
  const request = step === "request";

  useEffect(() => {
    if (!seconds) return;
    const timer = setTimeout(() => setSeconds(seconds - 1), 1000);
    return () => clearTimeout(timer);
  }, [seconds]);

  async function send(action: "forgot" | "reset", form: HTMLFormElement) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      if (action === "forgot") {
        await submit("forgot", { email });
        setResend(!request);
        setStep("sent");
        setSeconds(60);
        const input = form.elements.namedItem(
          "code",
        ) as HTMLInputElement | null;
        if (input) {
          input.value = "";
          input.focus();
        }
      } else {
        await submit("reset", Object.fromEntries(new FormData(form)));
        router.replace(
          "/login?reset=success" + (query ? "&" + query.slice(1) : ""),
        );
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form
      className="panel stack"
      onSubmit={(e) => {
        e.preventDefault();
        send(request ? "forgot" : "reset", e.currentTarget);
      }}
    >
      <h2>{step === "sent" ? "Check your email" : "Reset your PIN"}</h2>
      {step === "sent" ? (
        <div className="stack tight">
          <p role="status" className="muted">
            If <strong className="break-all">{email}</strong> matches an
            account, you’ll get {resend ? "a new" : "a"} 6-digit code. It
            expires in {minutes} minutes.
          </p>
          <input
            name="email"
            type="hidden"
            value={email}
            autoComplete="username"
          />
          <button
            className="textlink self-start"
            type="button"
            disabled={busy}
            onClick={() => {
              setStep("request");
              setError("");
            }}
          >
            Change email
          </button>
        </div>
      ) : (
        <>
          <p className="muted">
            {request
              ? "Enter your account email and we’ll send you a 6-digit code."
              : mail
                ? "Enter your email and the code you already have."
                : "Ask your host for a 6-digit code in a private message. A previously saved recovery code also works."}
          </p>
          <label>
            Email
            <input
              type="email"
              name="email"
              autoComplete="email"
              autoCapitalize="none"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              readOnly={busy}
              required
            />
          </label>
        </>
      )}
      {!request && (
        <>
          <label>
            {step === "sent" ? "6-digit code" : "Recovery code"}
            <input
              type="text"
              name="code"
              inputMode={step === "sent" ? "numeric" : "text"}
              autoComplete="one-time-code"
              autoFocus={step === "sent"}
              maxLength={step === "sent" ? 6 : 32}
              spellCheck={false}
              autoCapitalize="none"
              required
            />
          </label>
          <Secret name="pin" label="New PIN" fresh />
        </>
      )}
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      <button className="btn" disabled={busy}>
        {busy ? "Please wait…" : request ? "Email me a code" : "Reset PIN"}
      </button>
      {step === "sent" ? (
        <div className="stack tight center">
          <p className="muted">No email? Check your spam folder.</p>
          <button
            className="textlink"
            type="button"
            disabled={busy || seconds > 0}
            onClick={(e) => send("forgot", e.currentTarget.form!)}
          >
            {seconds ? "Resend code in " + seconds + "s" : "Resend code"}
          </button>
        </div>
      ) : (
        mail && (
          <button
            className="textlink"
            type="button"
            disabled={busy}
            onClick={() => {
              setStep(request ? "manual" : "request");
              setError("");
            }}
          >
            {request ? "I already have a code" : "Request a code by email"}
          </button>
        )
      )}
      <Link className="textlink center" href={"/login" + query}>
        Back to sign in
      </Link>
    </form>
  );
}
