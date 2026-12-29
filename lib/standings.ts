import { PERFECT_DAYS } from "./workouts";
type Player = { userId: string; user: { displayName: string } };
type Check = {
  userId: string;
  weekId: string;
} & ({ taskTemplate: { points: number } } | { qualified: boolean });
export function standings(
  players: Player[],
  checks: Check[],
  goal: number | null,
) {
  const sorted = players
    .map(({ userId, user }) => {
      let points = 0;
      const counts = new Map<string, number>();
      for (const entry of checks) {
        if (entry.userId !== userId) continue;
        const prior = counts.get(entry.weekId) ?? 0;
        if ("qualified" in entry) {
          if (!entry.qualified || prior >= PERFECT_DAYS) continue;
          points++;
        } else points += entry.taskTemplate.points;
        counts.set(entry.weekId, prior + 1);
      }
      const weeksMet = goal
        ? [...counts.values()].filter((count) => count >= goal).length
        : 0;
      return {
        userId,
        displayName: user.displayName,
        points,
        weeksMet,
        rank: 0,
        tied: false,
      };
    })
    .sort(
      (a, b) =>
        b.weeksMet - a.weeksMet ||
        b.points - a.points ||
        a.userId.localeCompare(b.userId),
    );
  sorted.forEach((s, i) => {
    const prev = sorted[i - 1];
    if (prev && prev.weeksMet === s.weeksMet && prev.points === s.points) {
      s.rank = prev.rank;
      prev.tied = s.tied = true;
    } else s.rank = i + 1;
  });
  return sorted;
}
export function splitPrize(
  scores: ReturnType<typeof standings>,
  amount: number,
) {
  const first = scores.filter((p) => p.rank === 1 && p.points > 0);
  const cents = Math.round(amount * 100);
  return first.map(({ userId, displayName, points }, i) => ({
    userId,
    displayName,
    points,
    prizeAmount:
      (Math.floor(cents / first.length) + (i < cents % first.length ? 1 : 0)) /
      100,
  }));
}
export function track(
  weeks: {
    status: string;
    completions: unknown[];
    startDate: Date;
    endDate: Date;
  }[],
  goal: number,
  now = new Date(),
) {
  let streak = 0,
    hits = 0;
  const cells = weeks.map((w) => {
    if (w.startDate > now) return "future";
    if (goal > 0 && w.completions.length >= goal) {
      hits++;
      streak++;
      return "hit";
    }
    if (w.status === "LOCKED" || now > w.endDate) {
      streak = 0;
      return "miss";
    }
    return "current";
  });
  return { cells, hits, streak };
}
