"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { CopyButton } from "./access";
export default function Invite({
  id,
  active = false,
  code,
}: {
  id: string;
  active?: boolean;
  code?: string;
}) {
  const router = useRouter();
  const [link, setLink] = useState(""),
    [error, fail] = useState(""),
    [exists, set] = useState(active),
    [busy, wait] = useState(false);
  async function act(revoke = false) {
    if (
      exists &&
      !confirm(
        revoke
          ? "Disable this invitation?"
          : "Replace the current invite link? The old one will stop working.",
      )
    )
      return;
    wait(true);
    fail("");
    try {
      const response = await fetch(
        "/api/challenges/" + id + (code ? "/join" : "/invite"),
        {
          method: revoke ? "DELETE" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ code }),
        },
      );
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      if (code) {
        router.push("/challenges/" + id);
        return;
      }
      setLink(data.code ? location.origin + "/join/" + data.code : "");
      set(!revoke);
    } catch (e) {
      fail(e instanceof Error ? e.message : "Try again.");
    } finally {
      wait(false);
    }
  }
  return (
    <div className="stack tight">
      {!code && (
        <p className="muted">
          Anyone with this link can join for 14 days or until the season ends.
          Share it privately.
        </p>
      )}
      {link && (
        <input
          aria-label="Join link"
          readOnly
          value={link}
          onFocus={(e) => e.target.select()}
        />
      )}
      <div className="line">
        {link && <CopyButton text={link} />}
        <button className="btn slim" disabled={busy} onClick={() => act()}>
          {code
            ? "Join season"
            : exists
              ? "Replace link"
              : "Create invite link"}
        </button>
        {exists && (
          <button
            className="textlink"
            disabled={busy}
            onClick={() => act(true)}
          >
            Disable link
          </button>
        )}
      </div>
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
    </div>
  );
}
