import { test } from "node:test";
import assert from "node:assert/strict";
import {
  generateWeeks,
  getCurrentWeekIndex,
  weekLabel,
  isOpen,
  nextMonday,
} from "../lib/weeks";
import { standings, splitPrize, track } from "../lib/standings";
import { goal, settings, taskList, schedule } from "../lib/season";
import { calculateWinner } from "../lib/side-challenges";
const start = new Date("2027-01-04");
test("New Year's competition starts Monday in New York and ends after DST", () => {
  const weeks = generateWeeks(start, 10, start);
  assert.equal(nextMonday(new Date("2026-12-28T13:00Z")), "2027-01-04");
  assert.equal(weeks[0].startDate.toISOString(), "2027-01-04T05:00:00.000Z");
  assert.equal(weeks[9].endDate.toISOString(), "2027-03-15T03:59:59.999Z");
  assert.equal(
    weekLabel(weeks[0].startDate, weeks[0].endDate),
    "Jan 4 – Jan 10",
  );
  assert.equal(
    weekLabel(new Date("2026-01-05"), new Date("2026-01-11T23:59:59Z")),
    "Jan 5 – Jan 11",
  );
});
test("No gaps through spring and fall. Deadline works independently of cron", () => {
  const weeks = generateWeeks(start, 52, start);
  for (const [i, w] of weeks.entries()) {
    if (i > 0) assert.equal(+w.startDate, +weeks[i - 1].endDate + 1);
    assert.equal(getCurrentWeekIndex(start, 52, w.startDate), i);
    assert.equal(getCurrentWeekIndex(start, 52, w.endDate), i);
    assert.ok(isOpen(w, w.startDate) && isOpen(w, w.endDate));
    assert.ok(!isOpen(w, new Date(+w.endDate + 1)));
    assert.ok(!isOpen({ ...w, status: "LOCKED" }, w.startDate));
  }
  assert.equal(getCurrentWeekIndex(start, 52, start), null);
});
test("Goal weeks beat one big week. Classic seasons still use points", () => {
  const players = ["a", "b"].map((userId) => ({
    userId,
    user: { displayName: userId },
  }));
  const scores = [
    { userId: "a", weekId: "1", taskTemplate: { points: 4 } },
    { userId: "b", weekId: "1", taskTemplate: { points: 1 } },
    { userId: "b", weekId: "2", taskTemplate: { points: 1 } },
  ];
  assert.equal(standings(players, scores, 1)[0].userId, "b");
  assert.equal(standings(players, scores, null)[0].userId, "a");
  assert.equal(standings(players, scores.slice(0, 2), 1)[0].userId, "a");
});
test("No unearned prizes. Ties split to the cent", () => {
  const players = ["c", "a", "b"].map((userId) => ({
    userId,
    user: { displayName: userId },
  }));
  assert.deepEqual(splitPrize(standings(players, [], null), 35), []);
  const results = standings(
    players,
    players.map((p) => ({ ...p, weekId: "1", taskTemplate: { points: 5 } })),
    1,
  );
  assert.deepEqual(
    results.map((p) => p.rank),
    [1, 1, 1],
  );
  assert.deepEqual(
    splitPrize(results, 35).map((p) => p.prizeAmount),
    [11.67, 11.67, 11.66],
  );
});
test("An unfinished current week does not break a streak", () => {
  const now = new Date("2027-01-25T12:00Z");
  const w = generateWeeks(start, 5, now).map((week, i) => ({
    ...week,
    completions: i === 1 || i === 2 ? [1, 2] : [],
  }));
  assert.deepEqual(track(w, 2, now), {
    cells: ["miss", "hit", "hit", "current", "future"],
    streak: 2,
    hits: 2,
  });
});
test("Setup rejects impossible dates, prizes and goals", () => {
  assert.throws(() => schedule("2027-02-30", 10));
  assert.throws(() => schedule("2099-02-01", 2.5));
  assert.throws(() =>
    settings(
      { name: "Winter", weeklyPrizePercent: 6, grandPrizePercent: 50 },
      10,
    ),
  );
  assert.throws(() => settings({ name: "Winter", buyInAmount: -1 }, 10));
  assert.throws(() => taskList([{ name: "Run", points: 0 }]));
  assert.throws(() => goal(6, 5));
  assert.equal(goal(null, 5), null);
});
test("Side challenge metric handling", () => {
  assert.equal(
    calculateWinner("TARGET_THRESHOLD", 0.2, 0.1, 0.3, "a", "b").winnerId,
    "tie",
  );
  assert.equal(
    calculateWinner("LOWER_WINS", null, 30, 40, "a", "b").winnerUserId,
    "a",
  );
  assert.equal(
    calculateWinner("HIGHER_WINS", null, 30, 40, "a", "b").winnerUserId,
    "b",
  );
});
import { calendar } from "../lib/calendar";
test("Calendar entries stick to 6 pm ET across spring DST", () => {
  const events = calendar("test", generateWeeks(start, 10, start), start);
  assert.match(events, /DTSTART:20270110T230000Z/);
  assert.match(events, /DTSTART:20270314T220000Z/);
  assert.equal(events.match(/BEGIN:VEVENT/g)?.length, 10);
});
