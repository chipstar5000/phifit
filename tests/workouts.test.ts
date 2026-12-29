import test from "node:test";
import assert from "node:assert/strict";
import {
  activities,
  byId,
  suggestedAmount,
  progress,
  weekDates,
} from "../lib/workouts";
import { readAmounts } from "../lib/workout-data";
import { standings } from "../lib/standings";
import { generateWeeks } from "../lib/weeks";

test("All activity targets count, and mixed days use the actual fraction", () => {
  assert.equal(suggestedAmount(byId.get("push")!, { run: 1 }), 50);
  assert.equal(suggestedAmount(byId.get("golf")!, { run: 1 }), 6);
  assert.equal(suggestedAmount(byId.get("bike")!, { push: 25, run: 0.5 }), 3.5);
  for (const a of activities)
    assert.equal(progress(readAmounts({ [a.id]: a.target })).qualified, true);
  assert.equal(new Set(activities.map((a) => a.id)).size, activities.length);
  assert.deepEqual(progress({ push: 50, squat: 50, sit: 25 }), {
    percent: 100,
    qualified: true,
  });
  assert.deepEqual(progress({ run: 1, bike: 3.5 }), {
    percent: 100,
    qualified: true,
  });
  assert.deepEqual(progress({ run: 0.5 }), { percent: 25, qualified: false });
  assert.deepEqual(progress({ swim: 999 }), { percent: 99, qualified: false });
  assert.equal(progress({ run: 10, lift: 50 }).percent, 100);
  for (const bad of [
    null,
    [],
    { fake: 5 },
    { push: -1 },
    { lift: Infinity },
    { golf: 1.1 },
    { sit: "50" },
    { bike: 1.111 },
    { run: 0 },
  ])
    assert.throws(() => readAmounts(bad));
});
test("Cycling, brisk walking and walking golf earn partial or full credit", () => {
  for (const [id, oldTarget, target, step] of [
    ["bike", 5, 7, 0.01],
    ["walk", 3, 4, 0.01],
    ["golf", 9, 12, 1],
  ] as const) {
    assert.equal(progress({ [id]: oldTarget }).qualified, false);
    assert.equal(progress({ [id]: target - step }).qualified, false);
    assert.equal(progress({ [id]: target }).qualified, true);
  }
  assert.deepEqual(progress({ golf: 9 }), { percent: 75, qualified: false });
  assert.equal(suggestedAmount(byId.get("push")!, { golf: 9 }), 25);
  assert.equal(progress({ golf: 9, push: 25 }).qualified, true);
  assert.equal(progress({ bike: 3.5, walk: 2 }).qualified, true);
  assert.equal(progress({ golf: 18 }).percent, 100);
});
test("Calendar slots use New York dates through daylight saving", () => {
  const week = generateWeeks(new Date("2027-03-08"), 2);
  assert.deepEqual(
    weekDates(week[0].startDate),
    Array.from(
      { length: 7 },
      (_, i) => "2027-03-" + String(i + 8).padStart(2, "0"),
    ),
  );
  assert.equal(weekDates(week[1].startDate)[0], "2027-03-15");
});
test("Three dates make a hit and the points cap resets each week", () => {
  const players = ["a", "b", "c"].map((userId) => ({
    userId,
    user: { displayName: userId },
  }));
  const days = (userId: string, weekId: string, n: number) =>
    Array.from({ length: 7 }, (_, i) => ({ weekId, userId, qualified: i < n }));
  const scores = standings(
    players,
    [
      ...days("a", "first", 7),
      ...days("a", "second", 2),
      ...days("b", "first", 3),
      ...days("b", "second", 3),
      ...days("c", "first", 5),
      ...days("c", "second", 2),
    ],
    3,
  );
  assert.deepEqual(
    scores.map(({ userId, points, weeksMet, rank }) => [
      userId,
      points,
      weeksMet,
      rank,
    ]),
    [
      ["b", 6, 2, 1],
      ["a", 7, 1, 2],
      ["c", 7, 1, 2],
    ],
  );
});
