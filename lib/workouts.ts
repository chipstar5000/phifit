import { addDays, dateKey, easternDay } from "./weeks";

export const GOAL_DAYS = 3;
export const PERFECT_DAYS = 5;
export const rules =
  "Three workout days hit the weekly goal. Five make a perfect week and earn a token when the week closes.";
export const workoutExample =
  "Run 1 mile and do 50 push-ups on the same day. Each is half a workout, so together they earn one point.";

export type Activity = {
  id: string;
  name: string;
  target: number;
  unit: string;
  group: string;
};
const catalog = [
  ["run", "Running", 2, "mi", "Favorites"],
  ["bike", "Cycling", 5, "mi", "Favorites"],
  ["ruck", "Rucking", 2, "mi", "Favorites"],
  ["push", "Push-ups", 100, "reps", "Favorites"],
  ["squat", "Air squats", 200, "reps", "Favorites"],
  ["swim", "Swimming", 1000, "yd or m", "Favorites"],
  ["golf", "Walking golf", 9, "holes", "Favorites"],
  ["sit", "Sit-ups", 100, "reps", "Favorites"],
  ["lift", "Lifting", 40, "min", "Favorites"],
  ["walk", "Brisk walking", 3, "mi", "Outdoors & cardio"],
  ["hike", "Hiking", 45, "min", "Outdoors & cardio"],
  ["row", "Rowing machine", 5000, "m", "Outdoors & cardio"],
  ["stairs", "Stair climber", 20, "min", "Outdoors & cardio"],
  ["elliptical", "Elliptical", 30, "min", "Outdoors & cardio"],
  ["ski", "Cross-country skiing", 30, "min", "Outdoors & cardio"],
  ["basketball", "Basketball", 30, "min", "Sports"],
  ["singles", "Singles tennis", 30, "min", "Sports"],
  ["doubles", "Doubles tennis", 45, "min", "Sports"],
  ["pickleball", "Pickleball", 45, "min", "Sports"],
  ["boxing", "Boxing or kickboxing", 25, "min", "Training"],
  ["yoga", "Power yoga", 45, "min", "Training"],
  ["rope", "Jump rope", 15, "min", "Training"],
  ["kettlebell", "Kettlebells", 25, "min", "Training"],
  ["hiit", "HIIT", 20, "min", "Training"],
  ["burpee", "Burpees", 50, "reps", "Training"],
  ["pull", "Pull-ups", 25, "reps", "Training"],
  ["dance", "Dance fitness", 40, "min", "Training"],
  ["moderate", "Other · moderate", 40, "min", "Other activities"],
  ["vigorous", "Other · vigorous", 20, "min", "Other activities"],
] as const;
export const activities: Activity[] = catalog.map(
  ([id, name, target, unit, group]) => ({ id, name, target, unit, group }),
);
export const groups = Array.from(new Set(activities.map((a) => a.group)));
export const byId = new Map(activities.map((a) => [a.id, a]));
export type Amounts = Record<string, number>;
export type Log = {
  day: number;
  amounts: Amounts;
  revision: string;
  qualified: boolean;
  organizerEdit: boolean;
};

export function amountScale(activity: Activity) {
  return activity.unit === "mi" || activity.unit === "min" ? 100 : 1;
}
export function validAmount(activity: Activity, amount: number) {
  const scale = amountScale(activity);
  return (
    Number.isFinite(amount) &&
    amount >= 1 / scale &&
    amount <= 100000 &&
    Math.abs(amount * scale - Math.round(amount * scale)) < 1e-8
  );
}
// Never round a near miss up to a full day. Allow only floating-point error.
function fractionDone(amounts: Amounts) {
  return Object.entries(amounts).reduce(
    (total, [id, n]) => total + n / byId.get(id)!.target,
    0,
  );
}
// Suggest the smallest allowed quantity that completes a partial day.
export function suggestedAmount(a: Activity, amounts: Amounts) {
  const remaining = 1 - fractionDone(amounts);
  if (remaining <= 1e-10) return a.target;
  const scale = amountScale(a);
  return Math.ceil(remaining * a.target * scale - 1e-8) / scale;
}
export function progress(amounts: Amounts) {
  const fraction = fractionDone(amounts);
  const qualified = fraction >= 1 - 1e-10;
  return {
    qualified,
    percent: qualified ? 100 : Math.floor(fraction * 100 + 1e-8),
  };
}
export function weekDates(startDate: Date) {
  const start = easternDay(startDate);
  return Array.from({ length: 7 }, (_, i) => dateKey(addDays(start, i)));
}
export function workoutPoints(days: number) {
  return Math.min(PERFECT_DAYS, days);
}
export function weekTotals(rows: { userId: string; qualified: boolean }[]) {
  const counts = new Map<string, number>();
  for (const row of rows)
    if (row.qualified)
      counts.set(row.userId, (counts.get(row.userId) ?? 0) + 1);
  return counts;
}
