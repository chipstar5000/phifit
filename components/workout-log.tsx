"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  Check,
  Plus,
  X,
  Trophy,
  Bike,
  Footprints,
  Dumbbell,
  Activity as Pulse,
} from "lucide-react";
import {
  activities,
  byId,
  amountScale,
  suggestedAmount,
  groups,
  progress,
  validAmount,
  workoutPoints,
  GOAL_DAYS,
  PERFECT_DAYS,
  type Log,
  type Amounts,
} from "@/lib/workouts";
import { formatDay } from "@/lib/weeks";
import WorkoutGuide from "./workout-guide";

type Props = {
  base: string;
  weekIndex: number;
  dates: string[];
  today: string;
  initial: Log[];
  open: boolean;
  locked: boolean;
  organizerFor?: string;
};

function editableAmounts(amounts: Amounts) {
  return Object.fromEntries(
    Object.entries(amounts).map(([id, n]) => [id, String(n)]),
  );
}
export default function WorkoutLog({
  base,
  weekIndex,
  dates,
  today,
  initial,
  open,
  locked,
  organizerFor,
}: Props) {
  const router = useRouter();
  const [logs, setLogs] = useState(initial);
  const [day, setDay] = useState(() =>
    dates.includes(today) ? dates.indexOf(today) : (initial[0]?.day ?? 0),
  );
  const [draft, setDraft] = useState<Record<string, string> | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const selected = logs.find((l) => l.day === day);
  const previous = logs
    .filter((log) => log.day < day && log.qualified)
    .sort((a, b) => b.day - a.day)[0];
  const fields = draft ?? editableAmounts(selected?.amounts ?? {});
  const amounts: Amounts = {};
  let valid = true;
  for (const [id, raw] of Object.entries(fields)) {
    const n = Number(raw);
    if (!validAmount(byId.get(id)!, n)) valid = false;
    else amounts[id] = n;
  }
  const count = logs.filter((l) => l.qualified).length,
    points = workoutPoints(count);
  const perfect = count >= PERFECT_DAYS;
  const { qualified, percent } = progress(amounts);
  const future = dates[0] > today;
  const editable = (open || Boolean(organizerFor)) && dates[day] <= today;
  const labels = dates.map((date) => {
    const d = new Date(date);
    return {
      short: d.toLocaleDateString("en-US", {
        weekday: "short",
        timeZone: "UTC",
      }),
      num: d.getUTCDate(),
      long: d.toLocaleDateString("en-US", {
        weekday: "long",
        month: "short",
        day: "numeric",
        timeZone: "UTC",
      }),
    };
  });
  function change(next: Record<string, string>) {
    setDraft(next);
    setError("");
    setNotice("");
  }
  function add(id: string) {
    if (!id || id in fields) return;
    change({
      ...fields,
      [id]: String(suggestedAmount(byId.get(id)!, amounts)),
    });
  }
  async function save() {
    if (!editable || busy || !valid || !draft) return;
    if (
      !Object.keys(amounts).length &&
      selected &&
      !window.confirm("Remove the saved workout for " + labels[day].long + "?")
    )
      return;
    setError("");
    setBusy(true);
    setNotice("");
    try {
      const res = await fetch(
        base + (organizerFor ? "/admin" : "") + "/completions",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            day,
            date: dates[day],
            amounts,
            revision: selected?.revision ?? null,
            userId: organizerFor,
          }),
        },
      );
      const response = await res.json();
      if (!res.ok)
        throw new Error(response.error || "Couldn’t save your workout.");
      const next = logs.filter((l) => l.day !== day);
      if (response.log) next.push(response.log);
      setLogs(next);
      setDraft(null);
      setNotice(
        !response.log
          ? "Workout removed."
          : qualified
            ? "Workout saved. This day counts!"
            : "Progress saved. Add more on this date to finish the day.",
      );
      router.refresh();
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Couldn’t save. Please try again.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="panel stack workout">
      <div className="row">
        <p className="tag">
          Week {weekIndex + 1} · {formatDay(new Date(dates[0]))} –{" "}
          {formatDay(new Date(dates[6]))}
        </p>
        <span className="pill">
          {locked ? "Final" : future ? "Preview" : open ? "Open" : "Closed"}
        </span>
      </div>
      <div className="stack tight">
        <div className="row">
          <h2 aria-live="polite">
            {perfect
              ? "Perfect week!"
              : count >= GOAL_DAYS
                ? "Goal reached!"
                : count + " of 3 workout days"}
          </h2>
          <span className="weekpoints">
            {perfect && <Trophy size={17} />} {points} / 5 pts
          </span>
        </div>
        <div className="daymeter" aria-hidden="true">
          {Array.from({ length: 5 }, (_, i) => (
            <span className={i < points ? "earned" : ""} key={i} />
          ))}
        </div>
        <p className="muted">
          {perfect
            ? (locked
                ? "One token earned."
                : "One token when the week closes.") +
              " Extra days stay in your log."
            : count >= GOAL_DAYS
              ? 5 -
                count +
                " more " +
                (count === 4 ? "day" : "days") +
                " for a perfect week."
              : "3 days hit the goal. 5 days earn a token at week’s end."}
        </p>
      </div>
      <div className="daystrip" aria-label="Select a workout date">
        {labels.map(({ short, num, long }, i) => {
          const log = logs.find((l) => l.day === i);
          const text = log?.qualified
            ? "complete"
            : log
              ? "in progress"
              : "no workout";
          return (
            <button
              type="button"
              key={i}
              disabled={busy || dates[i] > today}
              aria-label={long + ", " + text}
              aria-pressed={i === day}
              aria-current={today === dates[i] ? "date" : undefined}
              className={log?.qualified ? "done" : log ? "partial" : ""}
              onClick={() => {
                if (day === i) return;
                if (
                  draft &&
                  !window.confirm(
                    "Discard the unsaved changes for " + labels[day].long + "?",
                  )
                )
                  return;
                setDay(i);
                setDraft(null);
                setError("");
                setNotice("");
              }}
            >
              <span>{short}</span>
              <b>{num}</b>
              <i>
                {log?.qualified ? <Check size={13} strokeWidth={4} /> : null}
              </i>
            </button>
          );
        })}
      </div>
      {future ? (
        <div className="notice">
          Logging opens {labels[0].long} at midnight Eastern. You can repeat
          your favorites or mix activities each day.
        </div>
      ) : (
        <>
          <div className="stack tight">
            <div className="row">
              <strong>
                {today === dates[day] ? "Today · " : ""}
                {labels[day].long}
              </strong>
              <span className={qualified ? "pill" : "tag"}>
                {percent}%{" "}
                {draft ? " · Unsaved" : qualified ? " · Full day" : ""}
              </span>
            </div>
            <div
              className="progress"
              role="progressbar"
              aria-label="Daily progress"
              aria-valuenow={percent}
              aria-valuemin={0}
              aria-valuemax={100}
            >
              <span
                style={{
                  width: percent + "%",
                  background: qualified ? "#197367" : undefined,
                }}
              />
            </div>
            {selected?.organizerEdit && (
              <small>Last edited by the organizer.</small>
            )}
          </div>
          {editable ? (
            <form
              className="stack tight"
              onSubmit={(e) => {
                e.preventDefault();
                save();
              }}
            >
              <fieldset className="stack tight" disabled={busy}>
                {!Object.keys(fields).length && (
                  <>
                    <p className="muted">
                      Pick an activity, then adjust the amount. Combine
                      activities to reach 100% on this date.
                    </p>
                    {previous && !selected && (
                      <button
                        type="button"
                        className="btn ghost slim"
                        onClick={() =>
                          change(editableAmounts(previous.amounts))
                        }
                      >
                        Repeat workout from {labels[previous.day].short},{" "}
                        {formatDay(new Date(dates[previous.day]))}
                      </button>
                    )}
                    <div className="quickwork">
                      {(
                        [
                          ["run", Footprints],
                          ["bike", Bike],
                          ["push", Pulse],
                          ["lift", Dumbbell],
                        ] as const
                      ).map(([id, Icon]) => {
                        const a = byId.get(id)!;
                        return (
                          <button
                            type="button"
                            key={id}
                            onClick={() => add(id)}
                          >
                            <Icon size={18} />
                            <span>
                              {a.name}
                              <small>
                                {a.target} {a.unit}
                              </small>
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </>
                )}
                {Object.entries(fields).map(([id, value]) => {
                  const a = byId.get(id)!;
                  const decimal = amountScale(a) > 1;
                  return (
                    <div className="logrow" key={id}>
                      <label htmlFor={"total-" + id}>
                        {a.name}
                        <small>
                          {a.target} {a.unit} for 100%
                        </small>
                      </label>
                      <input
                        id={"total-" + id}
                        aria-label={a.name + " in " + a.unit}
                        type="number"
                        inputMode={decimal ? "decimal" : "numeric"}
                        step={decimal ? "0.01" : "1"}
                        min={decimal ? 0.01 : 1}
                        max={100000}
                        required
                        value={value}
                        onFocus={(e) => e.currentTarget.select()}
                        onChange={(e) =>
                          change({ ...fields, [id]: e.target.value })
                        }
                      />
                      <button
                        type="button"
                        aria-label={"Remove " + a.name}
                        onClick={() => {
                          const next = { ...fields };
                          delete next[id];
                          change(next);
                        }}
                      >
                        <X size={18} />
                      </button>
                    </div>
                  );
                })}
                {Object.keys(fields).length < activities.length && (
                  <div className="pickactivity">
                    <Plus size={18} />
                    <select
                      value=""
                      aria-label="Add activity"
                      onChange={(e) => add(e.target.value)}
                    >
                      <option value="" disabled>
                        {Object.keys(fields).length
                          ? "Add another activity"
                          : "All activities"}
                      </option>
                      {groups.map((group) => (
                        <optgroup label={group} key={group}>
                          {activities
                            .filter(
                              (a) => a.group === group && !(a.id in fields),
                            )
                            .map((a) => (
                              <option key={a.id} value={a.id}>
                                {a.name} · {a.target} {a.unit}
                              </option>
                            ))}
                        </optgroup>
                      ))}
                    </select>
                  </div>
                )}
                {draft && (
                  <>
                    {Object.keys(fields).length > 1 && (
                      <p className="muted">
                        We suggest the amount that fills the day. Adjust each
                        total to match what you did.
                      </p>
                    )}
                    {error && (
                      <p role="alert" className="error">
                        {error}
                      </p>
                    )}
                    <button
                      className="btn"
                      disabled={
                        busy || (!selected && !Object.keys(fields).length)
                      }
                    >
                      {busy
                        ? "Saving…"
                        : !Object.keys(fields).length
                          ? "Remove workout"
                          : !qualified
                            ? "Save progress"
                            : selected
                              ? "Save changes"
                              : "Save workout"}
                    </button>
                    <button
                      type="button"
                      className="textlink"
                      onClick={() => {
                        setDraft(null);
                        setError("");
                      }}
                    >
                      Cancel changes
                    </button>
                  </>
                )}
              </fieldset>
              {notice && (
                <p role="status" className="notice">
                  {notice}
                </p>
              )}
              <small>
                {organizerFor
                  ? "Organizer edits update the player’s score and any token for a closed week."
                  : "Enter daily totals. You can catch up on earlier days until 11:59 pm Eastern on the last day."}
              </small>
            </form>
          ) : (
            <div className="stack tight">
              {Object.keys(fields).length ? (
                Object.entries(fields).map(([id, n]) => (
                  <div className="row" key={id}>
                    <b>{byId.get(id)!.name}</b>
                    <span>
                      {n} {byId.get(id)!.unit}
                    </span>
                  </div>
                ))
              ) : (
                <p>No workout logged on this date.</p>
              )}
              <small>Check-ins are closed for this week.</small>
            </div>
          )}
        </>
      )}
      {future ? (
        <WorkoutGuide />
      ) : (
        <details>
          <summary>What counts? See all activities</summary>
          <WorkoutGuide />
        </details>
      )}
    </section>
  );
}
