// Run only against a disposable local database and a local Next server using it.
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import bcrypt from "bcryptjs";
import { prisma } from "../lib/prisma";
import { issueReset } from "../lib/credentials";
import { addDays, easternDay, dateKey } from "../lib/weeks";
import { tick } from "../lib/lifecycle";

const db = new URL(process.env.DATABASE_URL!);
assert.equal(db.hostname, "127.0.0.1");
assert.equal(db.pathname, "/friendlyfit");
const base = "http://127.0.0.1:3317";
const nonce = randomUUID();
const email = nonce + "@example.test",
  guest = "guest-" + email;
const pw = "Local integration test only.";
after(() => prisma.$disconnect());

function client() {
  let cookie = "";
  return async function call(
    path: string,
    body?: object,
    expect = 200,
    method = body ? "POST" : "GET",
  ) {
    const r = await fetch(base + "/api/" + path, {
      method,
      headers: { cookie, origin: base, "Content-Type": "application/json" },
      body: body ? JSON.stringify(body) : undefined,
      redirect: "manual",
    });
    const set = r.headers.get("set-cookie");
    if (set) cookie = set.split(";")[0];
    assert.equal(
      r.status,
      expect,
      path + " returned " + r.status + " instead of " + expect,
    );
    return r.status === 303 ? {} : await r.json();
  };
}
test("Returning PIN, password change, backup code, assisted reset, one-time use and session revocation", async () => {
  const legacy = await prisma.user.create({
    data: {
      email,
      displayName: "Host",
      pinHash: await bcrypt.hash("0412", 10),
    },
  });
  const host = client(),
    old = client();
  await old("auth/login", { email, pin: "0412" });
  await host("auth/login", { email: email.toUpperCase(), password: "0412" });
  const { recovery } = await host("auth/change", {
    current: "0412",
    password: pw,
  });
  await old("auth/me", undefined, 401);
  await old("auth/login", { email, pin: "0412" }, 401);
  assert.equal((await host("auth/me")).user.id, legacy.id);
  const attempt = () =>
    client()("auth/reset", { email, code: recovery, password: pw + " new" });
  await attempt();
  await host("auth/me", undefined, 401);
  await client()("auth/reset", { email, code: recovery, password: pw }, 400);
  const user = await prisma.user.findUniqueOrThrow({ where: { email } });
  const code = await issueReset(user.id, user.sessionVersion);
  await client()("auth/reset", { email, code, password: pw });
  await client()("auth/reset", { email, code, password: pw }, 400);
  await host("auth/login", { email, password: pw });
  assert.equal((await host("auth/me")).user.id, legacy.id);
  await host("auth/logout", {}, 303);
  await host("auth/me", undefined, 401);
});
test("Roster, check-ins, award corrections, stakes and rollover survive retries", async () => {
  const host = client(),
    player = client();
  await host("auth/login", { email, password: pw });
  const hostId = (await host("auth/me")).user.id;
  await player(
    "auth/register",
    { email: guest, displayName: "Player", password: pw },
    201,
  );
  const opponentUserId = (await player("auth/me")).user.id;
  const plan = {
    name: "Local QA",
    startDate: dateKey(addDays(easternDay(), 7)),
    numberOfWeeks: 2,
    weeklyGoal: 1,
    buyInAmount: 100,
    grandPrizePercent: 50,
    tasks: [{ name: "Run" }, { name: "Lift" }],
  };
  const { challenge } = await host("challenges", plan, 201);
  const path = "challenges/" + challenge.id;
  await host(path, { ...plan, startDate: dateKey(easternDay()) }, 200, "PATCH");
  const { challenge: c } = await host(path);
  const tasks = c.taskTemplates;
  const w = path + "/weeks/" + c.weeks[0].id;
  const inv = await host(path + "/invite", {});
  const next = await host(path + "/invite", {});
  await player(path + "/join", inv, 403);
  await player(path + "/join", next);
  await player(path + "/join", next);
  assert.equal((await host(path)).challenge.participants.length, 2);
  await host(path + "/invite", {}, 200, "DELETE");
  await player(path + "/join", next, 403);
  await player(w + "/admin/lock", { action: "lock" }, 403);
  for (const task of tasks)
    for (const actor of [host, player])
      await actor(w + "/completions", {
        taskTemplateId: task.id,
        completed: true,
      });
  await host(path + "/tasks", { name: "Change rules" }, 400);
  await Promise.all([
    host(w + "/admin/lock", { action: "lock" }),
    host(w + "/admin/lock", { action: "lock" }),
  ]);
  assert.equal((await host(path + "/tokens/balance")).balance, 1);
  assert.equal((await host(path + "/leaderboard")).winners.length, 0);
  const edit = { taskTemplateId: tasks[0].id, userId: hostId };
  await host(w + "/admin/completions", { ...edit, completed: false });
  assert.equal((await host(path + "/tokens/balance")).balance, 0);
  await host(w + "/admin/completions", { ...edit, completed: true });
  await host(w + "/admin/recalculate-tokens", {});
  assert.equal((await host(path + "/tokens/balance")).balance, 1);
  // Simulate a missed opening job. The stored instants still govern writes.
  const now = Date.now();
  await prisma.week.update({
    where: { id: c.weeks[0].id },
    data: {
      startDate: new Date(now - 10 * 86400000),
      endDate: new Date(now - 3 * 86400000),
    },
  });
  await prisma.week.update({
    where: { id: c.weeks[1].id },
    data: {
      startDate: new Date(now - 10000),
      endDate: new Date(now + 86400000),
    },
  });
  const w2 = path + "/weeks/" + c.weeks[1].id;
  await host(w2 + "/completions", { ...edit, completed: true });
  const duels = w2 + "/side-challenges";
  const { sideChallenge: d } = await host(
    duels,
    {
      opponentUserId,
      title: "Steps",
      rules: "Most steps",
      unit: "steps",
      metricType: "HIGHER_WINS",
      stakeTokens: 1,
    },
    201,
  );
  const duel = duels + "/" + d.id;
  await player(duel + "/accept", {});
  await Promise.all([
    host(duel + "/submit", { valueNumber: 30 }),
    player(duel + "/submit", { valueNumber: 20 }),
  ]);
  assert.equal((await host(path + "/tokens/balance")).balance, 2);
  assert.equal((await player(path + "/tokens/balance")).balance, 0);
  await host(
    duels,
    {
      opponentUserId,
      title: "Hike",
      rules: "Most miles",
      unit: "miles",
      metricType: "HIGHER_WINS",
      stakeTokens: 1,
    },
    201,
  );
  await prisma.week.update({
    where: { id: c.weeks[1].id },
    data: { endDate: new Date(now - 1) },
  });
  await host(w2 + "/completions", { ...edit, completed: false }, 409);
  assert.equal((await tick()).failed, 0);
  assert.equal((await tick()).failed, 0);
  assert.equal((await host(path + "/tokens/balance")).balance, 2);
  assert.equal((await host(path)).challenge.status, "COMPLETED");
  const board = await host(path + "/leaderboard");
  assert.equal(board.winners[0].userId, hostId);
  assert.equal(board.winners[0].prizeAmount, 100);
  assert.equal(board.leaderboard[0].weeksMet, 2);
});
