import { clearSession } from "@/lib/auth";
import { resetDigest } from "@/lib/recovery";
import { emailAddress, hashPin } from "@/lib/credentials";
import { ensureConnected, prisma } from "@/lib/prisma";
import { limit, clearLimit } from "@/lib/rate-limit";
import { failure, requireValue } from "@/lib/http";
export async function POST(request: Request) {
  try {
    const body = await request.json(),
      email = emailAddress(body.email);
    const invalid =
      "That code is incorrect or expired. Use your latest code or request a new one.";
    const code = typeof body.code === "string" ? body.code.trim() : "";
    requireValue(/^(?:[0-9]{6}|[a-zA-Z0-9_-]{32})$/.test(code), invalid);
    await ensureConnected();
    await limit("reset:" + email, 5);
    const pinHash = await hashPin(body.pin);

    await prisma.$transaction(async (tx) => {
      const [user] = await tx.$queryRaw<
        { id: string; sessionVersion: number; recoveryHash: string | null }[]
      >`SELECT id,"sessionVersion","recoveryHash" FROM "User" WHERE email=${email} FOR UPDATE`;
      requireValue(user, invalid);
      const hash = resetDigest(user.id, user.sessionVersion, code);
      const reset = await tx.passwordReset.findFirst({
        where: { userId: user.id, digest: hash, expiresAt: { gt: new Date() } },
      });
      requireValue(reset || user.recoveryHash === hash, invalid);
      await tx.user.update({
        where: { id: user.id },
        data: { pinHash, recoveryHash: null, sessionVersion: { increment: 1 } },
      });
      await tx.passwordReset.deleteMany({ where: { userId: user.id } });
    });
    await Promise.all([
      clearLimit("login:" + email),
      clearLimit("reset:" + email),
    ]);
    await clearSession();
    return Response.json({ success: true });
  } catch (e) {
    return failure(e);
  }
}
