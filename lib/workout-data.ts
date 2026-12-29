import { randomUUID } from "node:crypto";
import type { Prisma, WorkoutDay } from "@prisma/client";
import { requireValue } from "./http";
import {
  byId,
  validAmount,
  progress,
  weekDates,
  type Amounts,
  type Log,
} from "./workouts";
import { dateKey, easternDay } from "./weeks";
export function readAmounts(raw: unknown): Amounts {
  requireValue(
    raw && typeof raw === "object" && !Array.isArray(raw),
    "Enter the activity totals for this day.",
  );
  const amounts: Amounts = {};
  for (const [id, amount] of Object.entries(raw)) {
    const activity = byId.get(id);
    requireValue(
      activity && typeof amount === "number" && validAmount(activity, amount),
      "Check the activity and quantity. Use whole numbers for reps, holes and pool or rowing distances.",
    );
    amounts[id] = amount;
  }
  return amounts;
}
export function publicLog({
  day,
  amounts,
  revision,
  qualified,
  organizerEdit,
}: WorkoutDay): Log {
  return {
    day,
    amounts: amounts as Amounts,
    revision,
    qualified,
    organizerEdit,
  };
}

// Replace the daily totals in one write under the season lock. A stale tab
// must reload before it can overwrite another device or an organizer edit.
export async function saveWorkout(
  tx: Prisma.TransactionClient,
  week: { id: string; startDate: Date },
  userId: string,
  body: Record<string, unknown>,
  admin: boolean,
  now: Date,
) {
  const day = body.day;
  requireValue(
    typeof day === "number" && Number.isInteger(day) && day >= 0 && day <= 6,
    "Choose a day in this week.",
  );
  const date = weekDates(week.startDate)[day];
  requireValue(
    date === body.date && date <= dateKey(easternDay(now)),
    "Choose today or an earlier date in this week.",
  );
  const amounts = readAmounts(body.amounts);
  const fields = { userId, weekId: week.id, day };
  const where = { weekId_userId_day: fields };
  const current = await tx.workoutDay.findUnique({ where });
  requireValue(
    (current?.revision ?? null) === body.revision,
    "This day changed elsewhere. Reload the page before editing.",
    409,
  );
  if (!Object.keys(amounts).length) {
    if (current) await tx.workoutDay.delete({ where });
    return null;
  }
  const data = {
    amounts,
    qualified: progress(amounts).qualified,
    organizerEdit: admin,
    revision: randomUUID(),
  };
  return publicLog(
    await tx.workoutDay.upsert({
      where,
      create: { ...fields, ...data },
      update: data,
    }),
  );
}
