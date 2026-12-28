import { compare } from "bcryptjs";
import { getSession, setSessionCookie } from "@/lib/auth";
import { passwordHash, newCode, digest } from "@/lib/credentials";
import { prisma } from "@/lib/prisma";
import { limit, clearLimit } from "@/lib/rate-limit";
import { failure, requireValue } from "@/lib/http";
export async function POST(request: Request) {
  try {
    const session = await getSession();
    requireValue(session, "Please sign in.", 401);
    const { current, password, rotate, displayName } = await request.json();
    const where = { id: session.userId, sessionVersion: session.version };
    if (displayName !== undefined) {
      requireValue(
        typeof displayName === "string" &&
          displayName.trim().length >= 2 &&
          displayName.trim().length <= 50,
        "Use 2–50 characters.",
      );
      await prisma.user.update({
        where,
        data: { displayName: displayName.trim() },
      });
      return Response.json({ success: true });
    }
    await limit("change:" + session.userId);
    const user = await prisma.user.findUnique({ where });
    requireValue(
      user &&
        typeof current === "string" &&
        Buffer.byteLength(current) <= 72 &&
        (await compare(current, user.pinHash)),
      "Check your current password or PIN.",
      400,
    );
    const pinHash = rotate === true ? undefined : await passwordHash(password);
    const recovery = newCode();
    const updated = await prisma.$transaction(async (tx) => {
      const result = await tx.user.update({
        where,
        data: {
          pinHash,
          sessionVersion: { increment: 1 },
          recoveryHash: digest(recovery),
        },
      });
      await tx.passwordReset.deleteMany({ where: { userId: user.id } });
      return result;
    });
    await clearLimit("change:" + session.userId);
    await setSessionCookie(updated);
    return Response.json(
      { recovery },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (e) {
    return failure(e);
  }
}
