"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Check } from "lucide-react";
import { weekLabel } from "@/lib/weeks";
type Props = {
  challengeId: string;
  weekId: string;
  weekIndex: number;
  goal: number | null;
  open: boolean;
  locked: boolean;
  startDate: Date;
  endDate: Date;
  tasks: { id: string; name: string; points: number; description: string }[];
  userCompletions: {
    taskTemplateId: string;
    source: string;
    editedBy: { displayName: string } | null;
  }[];
};
export default function WeekView({
  challengeId,
  weekId,
  weekIndex,
  goal,
  open,
  locked,
  startDate,
  endDate,
  tasks,
  userCompletions,
}: Props) {
  const router = useRouter(),
    [checks, set] = useState(
      () => new Set(userCompletions.map((c) => c.taskTemplateId)),
    ),
    [error, fail] = useState(""),
    [busy, wait] = useState(false);
  const points = tasks
    .filter((t) => checks.has(t.id))
    .reduce((n, t) => n + t.points, 0);
  const target = goal ?? tasks.length;
  async function toggle(taskTemplateId: string) {
    if (busy || !open) return;
    wait(true);
    fail("");
    const completed = !checks.has(taskTemplateId);
    try {
      const r = await fetch(
        "/api/challenges/" + challengeId + "/weeks/" + weekId + "/completions",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ taskTemplateId, completed }),
        },
      );
      const data = await r.json();
      if (!r.ok) throw new Error(data.error);
      const next = new Set(checks);
      if (completed) next.add(taskTemplateId);
      else next.delete(taskTemplateId);
      set(next);
      router.refresh();
    } catch (e) {
      fail(e instanceof Error ? e.message : "Couldn’t save. Please retry.");
    } finally {
      wait(false);
    }
  }
  return (
    <section className="panel stack">
      <div className="row">
        <p className="tag">
          Week {weekIndex + 1} · {weekLabel(startDate, endDate)}
        </p>
        <span className="pill">
          {locked ? "Final" : open ? "Open" : "Closed"}
        </span>
      </div>
      <h1 aria-live="polite">
        {goal && checks.size >= goal
          ? "Goal reached"
          : checks.size + " / " + target + (goal ? " to goal" : " tasks")}
      </h1>
      <div className="progress">
        <span
          style={{
            width:
              Math.min(100, (checks.size * 100) / Math.max(1, target)) + "%",
          }}
        />
      </div>
      <p className="muted" role="status">
        {checks.size} of {tasks.length} done · {points}{" "}
        {points === 1 ? "point" : "points"} ·{" "}
        {!tasks.length
          ? "No tasks yet"
          : checks.size === tasks.length
            ? "Perfect week!"
            : checks.size >= target
              ? "Goal reached! Finish the list for a token."
              : open
                ? "Check in by 11:59 pm Eastern on the final day."
                : locked
                  ? "Week locked"
                  : "Check-ins are closed."}
      </p>
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      <div>
        {tasks.map((t) => {
          const edit = userCompletions.find(
            (c) => c.taskTemplateId === t.id,
          )?.editedBy;
          return (
            <button
              type="button"
              className="checkrow"
              key={t.id}
              aria-pressed={checks.has(t.id)}
              disabled={!open || busy}
              onClick={() => toggle(t.id)}
            >
              <span>
                {t.name}
                <small>
                  {t.points} {t.points === 1 ? "point" : "points"}
                  {t.description && " · " + t.description}
                  {edit && " · Updated by " + edit.displayName}
                </small>
              </span>
              <span className="tick">
                {checks.has(t.id) && <Check size={17} strokeWidth={3} />}
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
