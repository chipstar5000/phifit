"use client";
import WorkoutGuide from "./workout-guide";
import { rules } from "@/lib/workouts";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Plus, X } from "lucide-react";
import { addDays, formatDay } from "@/lib/weeks";
type Task = { name: string; description: string; points: number };
type Seed = {
  name: string;
  description: string;
  startDate: string;
  numberOfWeeks: number;
  workoutMode: boolean;
  weeklyGoal: number | null;
  tasks: Task[];
  buyInAmount: number;
  weeklyPrizePercent: number;
  grandPrizePercent: number;
  tokenChampPrizePercent: number;
  participants: number;
};
const money = [
  ["buyInAmount", "Buy-in ($)"],
  ["weeklyPrizePercent", "Each week (%)"],
  ["grandPrizePercent", "Season (%)"],
  ["tokenChampPrizePercent", "Token champion (%)"],
] as const;
export default function SeasonForm({
  seed,
  id,
  started = false,
}: {
  seed: Seed;
  id?: string;
  started?: boolean;
}) {
  const router = useRouter();
  const [form, set] = useState(seed),
    [busy, wait] = useState(false),
    [error, fail] = useState("");
  const [prizes, toggle] = useState(seed.buyInAmount > 0);
  const { tasks, weeklyGoal, numberOfWeeks, startDate } = form;
  function update(change: Partial<Seed>) {
    set({ ...form, ...change });
    fail("");
  }
  function task(index: number, change: Partial<Task>) {
    update({
      tasks: tasks.map((t, i) => (i === index ? { ...t, ...change } : t)),
    });
  }
  const pool = form.participants * form.buyInAmount;
  const total =
    Math.round(
      (form.weeklyPrizePercent * numberOfWeeks +
        form.grandPrizePercent +
        form.tokenChampPrizePercent) *
        100,
    ) / 100;
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    wait(true);
    fail("");
    try {
      const r = await fetch("/api/challenges" + (id ? "/" + id : ""), {
        method: id ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          ...(!prizes
            ? {
                buyInAmount: 0,
                weeklyPrizePercent: 0,
                grandPrizePercent: 0,
                tokenChampPrizePercent: 0,
              }
            : {}),
        }),
      });
      const data = await r.json();
      if (!r.ok) throw new Error(data.error);
      router.push("/challenges/" + data.challenge.id);
    } catch (err) {
      fail(err instanceof Error ? err.message : "Try again.");
      wait(false);
    }
  }
  return (
    <form onSubmit={submit} className="stack">
      <section className="panel stack">
        <label>
          Season name
          <input
            value={form.name}
            onChange={(e) => update({ name: e.target.value })}
            placeholder="Winter Challenge 2027"
            required
            minLength={3}
            maxLength={100}
          />
        </label>
        <label>
          Group notes (optional)
          <textarea
            value={form.description}
            maxLength={2000}
            onChange={(e) => update({ description: e.target.value })}
            placeholder="House rules, meeting times or encouragement"
            rows={2}
          />
        </label>
        <div className="grid grid-cols-[minmax(0,2fr)_minmax(0,1fr)] gap-3">
          <label>
            First day
            <input
              type="date"
              required
              value={startDate}
              disabled={started}
              onChange={(e) => update({ startDate: e.target.value })}
            />
          </label>
          <label>
            Weeks
            <input
              type="number"
              min={1}
              max={52}
              disabled={!!id}
              required
              value={numberOfWeeks || ""}
              onChange={(e) =>
                update({ numberOfWeeks: Number(e.target.value) })
              }
            />
          </label>
        </div>
        {startDate && numberOfWeeks > 0 && numberOfWeeks <= 52 && (
          <p className="muted">
            Ends{" "}
            {formatDay(
              addDays(new Date(startDate), 7 * numberOfWeeks - 1),
              true,
            )}
            . Weeks close at 11:59 pm Eastern.
          </p>
        )}
        {started && (
          <p className="notice">
            Scoring, dates and prizes are fixed once the season begins.
          </p>
        )}
      </section>
      {!id && (
        <section className="panel stack tight">
          <h2>What counts?</h2>
          <label>
            Weekly format
            <select
              value={form.workoutMode ? "days" : "tasks"}
              onChange={(e) =>
                update({ workoutMode: e.target.value === "days" })
              }
            >
              <option value="days">
                Workout days · repeat or mix activities
              </option>
              <option value="tasks">Checklist · custom weekly tasks</option>
            </select>
          </label>
        </section>
      )}
      {!id && !form.workoutMode && (
        <section className="panel stack tight">
          <h2>Weekly tasks</h2>
          <p className="muted">
            Repeat the same list each week. Edit these examples to fit your
            group.
          </p>
          {tasks.map((t, i) => (
            <div key={i}>
              <div className="taskline">
                <label>
                  {i === 0 && "Task"}
                  <input
                    aria-label={"Task " + (i + 1)}
                    value={t.name}
                    onChange={(e) => task(i, { name: e.target.value })}
                    minLength={2}
                    maxLength={100}
                    required
                  />
                </label>
                <label>
                  {i === 0 && "Points"}
                  <input
                    aria-label={"Points " + (i + 1)}
                    value={t.points || ""}
                    type="number"
                    min={1}
                    max={9999}
                    onChange={(e) =>
                      task(i, { points: Number(e.target.value) })
                    }
                    required
                  />
                </label>
                <button
                  type="button"
                  aria-label={"Remove task " + (i + 1)}
                  disabled={tasks.length === 1}
                  onClick={() =>
                    update({
                      tasks: tasks.filter((_, j) => i !== j),
                      weeklyGoal: weeklyGoal
                        ? Math.min(weeklyGoal, tasks.length - 1)
                        : null,
                    })
                  }
                >
                  <X size={20} />
                </button>
              </div>
              {t.description && (
                <input
                  aria-label={"Instructions " + (i + 1)}
                  value={t.description}
                  onChange={(e) => task(i, { description: e.target.value })}
                />
              )}
            </div>
          ))}
          <button
            type="button"
            className="btn ghost slim"
            disabled={tasks.length >= 50}
            onClick={() =>
              update({
                tasks: [...tasks, { name: "", description: "", points: 1 }],
              })
            }
          >
            <Plus size={16} />
            Add task
          </button>
        </section>
      )}
      <section className="panel stack">
        <h2>How to win</h2>
        {form.workoutMode ? (
          <>
            <p>
              {rules} One point per qualifying day, up to five points per week.
            </p>
            <p className="muted">
              Most weeks on target wins. Total points break ties. Weekly prizes
              go to the highest score that week.
            </p>
            <details>
              <summary>Activity guide</summary>
              <WorkoutGuide />
            </details>
          </>
        ) : (
          <>
            <label>
              Season scoring
              <select
                value={weeklyGoal ? "goal" : "points"}
                disabled={started || !tasks.length}
                onChange={(e) =>
                  update({
                    weeklyGoal:
                      e.target.value === "points"
                        ? null
                        : Math.min(3, tasks.length),
                  })
                }
              >
                <option value="goal">Consistency · most weeks on target</option>
                <option value="points">Classic · most points</option>
              </select>
            </label>
            {weeklyGoal && (
              <label>
                Weekly target
                <select
                  value={weeklyGoal}
                  disabled={started}
                  onChange={(e) =>
                    update({ weeklyGoal: Number(e.target.value) })
                  }
                >
                  {tasks.map((_, i) => (
                    <option key={i} value={i + 1}>
                      {i + 1} of {tasks.length} tasks
                    </option>
                  ))}
                </select>
              </label>
            )}
            <p className="muted">
              {weeklyGoal
                ? "Each week you hit the target counts once. Total points break ties. Missing a week never costs you earlier wins."
                : "Every completed task adds its points to your total."}{" "}
              Weekly prizes go to the highest point total. Finish every task to
              earn a token.
            </p>
          </>
        )}
        <label>
          <input
            type="checkbox"
            checked={prizes}
            disabled={started}
            onChange={(e) => toggle(e.target.checked)}
          />
          Include prizes
        </label>
        {prizes && (
          <>
            <div className="grid grid-cols-2 gap-3">
              {money.map(([key, label]) => (
                <label key={key}>
                  {label}
                  <input
                    type="number"
                    min="0"
                    max={key === "buyInAmount" ? 99999999 : 100}
                    step=".01"
                    value={form[key] || ""}
                    placeholder="0"
                    disabled={started}
                    onChange={(e) => update({ [key]: Number(e.target.value) })}
                  />
                </label>
              ))}
            </div>
            <label>
              Players for estimate
              <input
                type="number"
                min={1}
                value={form.participants || ""}
                onChange={(e) =>
                  update({ participants: Number(e.target.value) })
                }
              />
            </label>
            <p className={total > 100 ? "error" : "notice"}>
              {total}% of estimated ${pool.toFixed(2)} allocated · $
              {((pool * form.weeklyPrizePercent) / 100).toFixed(2)} per week · $
              {((pool * form.grandPrizePercent) / 100).toFixed(2)} overall · $
              {((pool * form.tokenChampPrizePercent) / 100).toFixed(2)} for
              tokens.
            </p>
            <p className="muted">
              Actual amounts use the joined roster. Handle payments outside
              FriendlyFit.
            </p>
          </>
        )}
      </section>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <button className="btn" disabled={busy || (prizes && total > 100)}>
        {busy ? "Saving…" : id ? "Save changes" : "Create season"}
      </button>
    </form>
  );
}
