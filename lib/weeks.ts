import type { WeekStatus } from "@prisma/client";

export const ZONE = "America/New_York";
const calendar = new Intl.DateTimeFormat("en-CA", {
  timeZone: ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});
const hours = new Intl.DateTimeFormat("en-US", {
  timeZone: ZONE,
  hour: "2-digit",
  hourCycle: "h23",
});
export const dateKey = (d: Date) => d.toISOString().slice(0, 10);
export function easternDay(now = new Date()) {
  const parts = calendar.formatToParts(now);
  return new Date(
    ["year", "month", "day"]
      .map((k) => parts.find((p) => p.type === k)!.value)
      .join("-") + "T00:00:00Z",
  );
}
export function addDays(day: Date, n: number) {
  const next = new Date(day);
  next.setUTCDate(next.getUTCDate() + n);
  return next;
}
export function nextMonday(now = new Date()) {
  const day = easternDay(now);
  return dateKey(addDays(day, (8 - day.getUTCDay()) % 7 || 7));
}
// Challenge.startDate stores a calendar label at 00:00 UTC. Week boundaries
// are real instants. 06:00 UTC falls at 01:00 or 02:00 in New York, after
// midnight and before the spring jump. Compute both ends independently.
function midnight(day: Date) {
  const anchor = Date.parse(dateKey(day) + "T06:00:00Z");
  return new Date(anchor - Number(hours.format(anchor)) * 3600000);
}
export function generateWeeks(start: Date, length: number, now = new Date()) {
  return Array.from({ length }, (_, weekIndex) => {
    const startDate = midnight(addDays(start, 7 * weekIndex));
    const endDate = new Date(
      +midnight(addDays(start, 7 * (weekIndex + 1))) - 1,
    );
    const status: WeekStatus =
      now < startDate ? "UPCOMING" : now > endDate ? "LOCKED" : "OPEN";
    return { weekIndex, startDate, endDate, status };
  });
}
export function getCurrentWeekIndex(
  start: Date,
  length: number,
  now = new Date(),
) {
  const index = Math.floor(
    (+easternDay(now) - Date.parse(dateKey(start))) / 604800000,
  );
  return index < 0 || index >= length ? null : index;
}
export function calculateEndDate(start: Date, length: number) {
  return addDays(start, length * 7 - 1);
}
export function isOpen(
  w: { status: WeekStatus; startDate: Date; endDate: Date },
  now = new Date(),
) {
  return w.status !== "LOCKED" && now >= w.startDate && now <= w.endDate;
}
export function formatDay(d: Date, year = false) {
  return d.toLocaleDateString("en-US", {
    timeZone: "UTC",
    month: "short",
    day: "numeric",
    year: year ? "numeric" : undefined,
  });
}
export function weekLabel(start: Date, end: Date) {
  // The original seasons used UTC boundaries. Preserve those calendar labels.
  const zone = start.getUTCHours() === 0 ? "UTC" : ZONE;
  const fmt = new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    timeZone: zone,
  });
  return fmt.format(start) + " – " + fmt.format(end);
}
