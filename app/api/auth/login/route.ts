import { compare } from "bcryptjs";
import { setSessionCookie } from "@/lib/auth";
import { emailAddress } from "@/lib/credentials";
import { ensureConnected, prisma } from "@/lib/prisma";
import { limit, clearLimit } from "@/lib/rate-limit";
import { failure, requireValue } from "@/lib/http";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const email = emailAddress(body.email),
      password = body.password ?? body.pin;
    requireValue(
      typeof password === "string" &&
        password.length &&
        Buffer.byteLength(password) <= 72,
      "Enter your password or PIN.",
    );
    await ensureConnected();
    await limit("login:" + email);
    const user = await prisma.user.findUnique({ where: { email } });
    const valid = await compare(
      password,
      user?.pinHash ??
        "$2b$12$JH3U3.187Ox5eW66T3QT8uknW9ZJNBaTFeu9w4EMO5psnaZOuB8hW",
    );
    requireValue(user && valid, "Check your email and password or PIN.", 401);
    await prisma.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date() },
    });
    await clearLimit("login:" + email);
    await setSessionCookie(user);
    return Response.json({ success: true, legacy: password.length <= 6 });
  } catch (e) {
    return failure(e);
  }
}
