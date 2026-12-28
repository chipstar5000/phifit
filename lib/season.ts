import { requireValue } from "./http";
import { generateWeeks, dateKey } from "./weeks";

export function schedule(input: unknown, n: unknown) {
  requireValue(
    typeof input === "string" && /^20\d\d-\d\d-\d\d$/.test(input),
    "Choose a start date.",
  );
  const startDate = new Date(input);
  requireValue(
    Number.isFinite(+startDate) && dateKey(startDate) === input,
    "Choose a valid date.",
  );
  requireValue(
    Number.isInteger(n) && Number(n) >= 1 && Number(n) <= 52,
    "Choose 1 to 52 weeks.",
  );
  const weeks = generateWeeks(startDate, Number(n));
  requireValue(
    weeks[0].status !== "LOCKED",
    "Start in the current or a future week.",
  );
  return { weeks, startDate };
}
export function settings(b: Record<string, unknown>, weeks: number) {
  requireValue(
    typeof b.name === "string" &&
      b.name.trim().length >= 3 &&
      b.name.length <= 100,
    "Use a title of 3–100 characters.",
  );
  const amount = (key: string, max = 100) => {
    const v = Number(b[key] ?? 0);
    requireValue(
      Number.isFinite(v) &&
        v >= 0 &&
        v <= max &&
        Math.abs(v * 100 - Math.round(v * 100)) < 0.00001,
      "Check amounts and percentages. Use up to two decimals.",
    );
    return v;
  };
  const weeklyPrizePercent = amount("weeklyPrizePercent"),
    grandPrizePercent = amount("grandPrizePercent"),
    tokenChampPrizePercent = amount("tokenChampPrizePercent");
  requireValue(
    Math.round(weeklyPrizePercent * 100) * weeks +
      Math.round(grandPrizePercent * 100) +
      Math.round(tokenChampPrizePercent * 100) <=
      10000,
    "Prize shares exceed 100%.",
  );
  return {
    name: b.name.trim(),
    description: String(b.description ?? "")
      .trim()
      .slice(0, 2000),
    buyInAmount: amount("buyInAmount", 99999999),
    weeklyPrizePercent,
    grandPrizePercent,
    tokenChampPrizePercent,
  };
}
export function taskList(input: unknown) {
  requireValue(
    Array.isArray(input) && input.length <= 50,
    "Use up to 50 weekly tasks.",
  );
  return input.map((t, order) => {
    requireValue(
      typeof t?.name === "string" &&
        t.name.trim().length >= 2 &&
        t.name.trim().length <= 100,
      "Enter a name for every task.",
    );
    const points = t.points ?? 1;
    requireValue(
      Number.isInteger(points) && points > 0 && points < 10000,
      "Use a positive whole number of points.",
    );
    return {
      name: t.name.trim(),
      description: String(t.description ?? "").slice(0, 1000),
      points,
      order,
    };
  });
}
export function goal(value: unknown, count: number) {
  if (value == null) return null;
  requireValue(
    typeof value === "number" &&
      Number.isInteger(value) &&
      value >= 1 &&
      value <= count,
    "Weekly goal must fit the task list.",
  );
  return value;
}
