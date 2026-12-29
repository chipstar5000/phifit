// Run only against a disposable local database and a local Next server using it.
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import bcrypt from "bcryptjs";
import { prisma } from "../lib/prisma";
import { digest, newCode } from "../lib/credentials";
import { emailReset, issueReset } from "../lib/recovery";
import { addDays, easternDay, dateKey } from "../lib/weeks";
import { tick } from "../lib/lifecycle";

const db = new URL(process.env.DATABASE_URL!);
assert.equal(db.hostname, "127.0.0.1");
assert.equal(db.pathname, "/friendlyfit");
const base = "http://127.0.0.1:3317";
const nonce = randomUUID();
const email = nonce + "@example.test",
  guest = "guest-" + email;
const pin = "015924";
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
test("Returning PIN, PIN change, old backup code, one-time use and session revocation", async () => {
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
  const changed = await host("auth/change", {
    current: "0412",
    pin,
  });
  await old("auth/me", undefined, 401);
  await old("auth/login", { email, pin: "0412" }, 401);
  assert.equal((await host("auth/me")).user.id, legacy.id);
  assert.deepEqual(changed, { success: true });
  const recovery = newCode();
  await prisma.user.update({
    where: { email },
    data: { recoveryHash: digest(recovery) },
  });
  const attempt = () =>
    client()("auth/reset", { email, code: recovery, pin: "456748" });
  await attempt();
  await host("auth/me", undefined, 401);
  await client()("auth/reset", { email, code: recovery, pin }, 400);
  const user = await prisma.user.findUniqueOrThrow({ where: { email } });
  const code = await issueReset(user.id, user.sessionVersion);
  await client()("auth/reset", { email, code, pin });
  await client()("auth/reset", { email, code, pin }, 400);
  await host("auth/login", { email, pin });
  assert.equal((await host("auth/me")).user.id, legacy.id);
  await host("auth/logout", {}, 303);
  await host("auth/me", undefined, 401);
});
test("New credentials require six digits. Existing passwords can be exchanged for a PIN.", async () => {
  const account = "password-" + email;
  const data = { email: account, displayName: "Legacy" };
  for (const invalid of [
    "1234",
    "12345a",
    "1234567",
    "password with words",
    123456,
  ]) {
    await client()("auth/register", { ...data, pin: invalid }, 400);
  }
  const password = "an existing password";
  await prisma.user.create({
    data: { ...data, pinHash: await bcrypt.hash(password, 10) },
  });
  const user = client();
  await user("auth/login", { email: account, pin: password });
  await user("auth/change", { current: password, pin: "abcdef" }, 400);
  await user("auth/change", { current: password, pin });
  await client()("auth/login", { email: account, pin });
  await client()("auth/login", { email: account, password }, 401);
});
test("Email codes expire, are account-bound, survive no replay and revoke sessions", async () => {
  const account = "codes-" + email;
  const user = client();
  await user(
    "auth/register",
    { email: account, displayName: "Code tester", pin },
    201,
  );
  const { id, sessionVersion } = await prisma.user.findUniqueOrThrow({
    where: { email: account },
  });
  const original = process.env.RESEND_API_KEY,
    from = process.env.EMAIL_FROM;
  try {
    process.env.RESEND_API_KEY = "re_local_test";
    process.env.EMAIL_FROM = "FriendlyFit <test@example.test>";
    const inbox: string[] = [];
    const mock: typeof fetch = async (url, init) => {
      assert.equal(url, "https://api.resend.com/emails");
      const message = JSON.parse(String(init?.body));
      assert.deepEqual(message.to, [account]);
      const code = message.text.match(/\b[0-9]{6}\b/)?.[0];
      assert.ok(code && message.html.includes(code));
      inbox.push(code);
      return Response.json({ id: "mock" });
    };
    await emailReset("unknown-" + email, mock);
    assert.equal(inbox.length, 0);
    await assert.rejects(
      emailReset(account, async () => {
        throw new Error("offline");
      }),
    );
    assert.equal(
      await prisma.passwordReset.count({ where: { userId: id } }),
      0,
    );
    await emailReset(account, mock);
    const reset = (code: string, status: number, address = account) =>
      client()("auth/reset", { email: address, code, pin: "085213" }, status);
    await prisma.passwordReset.updateMany({
      where: { userId: id },
      data: { expiresAt: new Date(0) },
    });
    await reset(inbox[0], 400);
    await emailReset(account, mock);
    await emailReset(account, mock);
    assert.equal(
      await prisma.passwordReset.count({ where: { userId: id } }),
      1,
    );
    if (inbox[1] !== inbox[2]) await reset(inbox[1], 400);
    await reset(inbox[2], 400, email);
    await reset(inbox[2], 200);
    await reset(inbox[2], 400);
    await user("auth/me", undefined, 401);
    await user("auth/login", { email: account, pin: "085213" });
    await assert.rejects(issueReset(id, sessionVersion), /Account changed/);
  } finally {
    if (original === undefined) delete process.env.RESEND_API_KEY;
    else process.env.RESEND_API_KEY = original;
    if (from === undefined) delete process.env.EMAIL_FROM;
    else process.env.EMAIL_FROM = from;
  }
});
test("Roster, check-ins, award corrections, stakes and rollover survive retries", async () => {
  const host = client(),
    player = client();
  await host("auth/login", { email, pin });
  const hostId = (await host("auth/me")).user.id;
  const registration = await player(
    "auth/register",
    { email: guest, displayName: "Player", pin },
    201,
  );
  assert.deepEqual(registration, { success: true });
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

test("Daily workouts count repeat dates once, allow mixes and correct capped awards", async () => {
  const host = client(),
    player = client();
  await host("auth/login", { email, pin });
  await player("auth/login", { email: guest, pin });
  const hostId = (await host("auth/me")).user.id;
  const start = addDays(easternDay(), -6);
  const plan = {
    name: "Record workouts",
    workoutMode: true,
    startDate: dateKey(start),
    numberOfWeeks: 2,
    weeklyGoal: 1,
    tasks: [{ name: "Ignore me" }],
  };
  const { challenge } = await host("challenges", plan, 201);
  const path = "challenges/" + challenge.id;
  const { challenge: c } = await host(path);
  assert.equal(c.weeklyGoal, 3);
  assert.equal(c.taskTemplates.length, 0);
  const w = path + "/weeks/" + c.weeks[0].id;
  const send = w + "/completions",
    edit = w + "/admin/completions";
  const entry = (
    day: number,
    amounts: object,
    revision: string | null = null,
  ) => ({ day, date: dateKey(addDays(start, day)), amounts, revision });
  await player(send, entry(0, { run: 2 }), 403);
  await player(path + "/join", await host(path + "/invite", {}));
  await player(edit, { ...entry(0, { run: 2 }), userId: hostId }, 403);
  await host(path + "/tasks", { name: "Bypass" }, 409);
  await host(path, { weeklyGoal: 1 }, 400, "PATCH");
  await host(send, { taskTemplateId: "old", completed: true }, 400);
  await host(send, entry(7, { run: 2 }), 400);
  await host(send, entry(1, { run: -2 }), 400);
  await host(send, { ...entry(1, { run: 2 }), date: dateKey(start) }, 400);
  await host(
    path + "/weeks/" + c.weeks[1].id + "/completions",
    entry(0, { run: 2 }),
    409,
  );
  const first = await host(send, entry(0, { run: 1 }));
  assert.equal(first.log.qualified, false);
  await host(send, entry(0, { run: 1, push: 50 }), 409);
  const updated = await host(
    send,
    entry(0, { run: 1, push: 50 }, first.log.revision),
  );
  assert.equal(updated.log.qualified, true);
  await host(send, entry(0, { lift: 40 }, first.log.revision), 409);
  assert.equal((await host(w)).pointsByUser[hostId], 1);
  const rows = [updated.log];
  for (let i = 1; i <= 6; i++) {
    const { log } = await host(send, entry(i, { run: 2 }));
    rows.push(log);
    const overview = await host(w + "/admin/overview");
    assert.equal(overview.stats.perfectWeeks, i >= 4 ? 1 : 0);
    assert.equal(overview.stats.averagePoints, Math.min(5, i + 1) / 2);
  }
  const other = await player(w);
  assert.equal(other.pointsByUser[hostId], 5);
  assert.equal(other.week.workoutDays[0].amounts, undefined);
  await player(send, entry(0, { bike: 7 }));
  await player(send, entry(1, { walk: 4 }));
  const nine = await player(send, entry(2, { golf: 9 }));
  assert.equal(nine.log.qualified, false);
  await player(send, entry(2, { golf: 9, push: 25 }, nine.log.revision));
  await host(w + "/admin/lock", { action: "lock" });
  await host(send, entry(1, { run: 2 }, rows[1].revision), 409);
  assert.equal((await host(path + "/tokens/balance")).balance, 1);
  assert.equal((await player(path + "/tokens/balance")).balance, 0);
  assert.deepEqual(
    (await host(path + "/leaderboard")).leaderboard.map(
      (p: { weeksMet: number; points: number }) => [p.weeksMet, p.points],
    ),
    [
      [1, 5],
      [1, 3],
    ],
  );
  for (let i = 6; i >= 4; i--) {
    await host(edit, { ...entry(i, {}, rows[i].revision), userId: hostId });
    assert.equal(
      (await host(path + "/tokens/balance")).balance,
      i >= 5 ? 1 : 0,
    );
  }
  await host(edit, { ...entry(4, { squat: 100, sit: 50 }), userId: hostId });
  await host(w + "/admin/recalculate-tokens", {});
  assert.equal((await host(path + "/tokens/balance")).balance, 1);
  const active = (
    await host("challenges", { ...plan, startDate: dateKey(easternDay()) }, 201)
  ).challenge;
  const current = (await host("challenges/" + active.id)).challenge.weeks[0];
  await host(
    "challenges/" + active.id + "/weeks/" + current.id + "/completions",
    { ...entry(1, { run: 2 }), date: dateKey(addDays(easternDay(), 1)) },
    400,
  );
});
