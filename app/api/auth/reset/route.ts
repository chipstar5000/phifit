import { clearSession } from "@/lib/auth";
import { emailAddress, passwordHash, digest } from "@/lib/credentials";
import { ensureConnected, prisma } from "@/lib/prisma";
import { limit, clearLimit } from "@/lib/rate-limit";
import { failure, requireValue } from "@/lib/http";
export async function POST(request: Request) {
  try {
    const body = await request.json(),
      email = emailAddress(body.email);
    const invalid = "This code or email is incorrect, or the code expired.";
    requireValue(
      typeof body.code === "string" && body.code.trim().length === 32,
      invalid,
    );
    await ensureConnected();
    await limit("reset:" + email, 8);
    const pinHash = await passwordHash(body.password);
    const hash = digest(body.code.trim());
    await prisma.$transaction(async (tx) => {
      const [user] = await tx.$queryRaw<
        { id: string; recoveryHash: string | null }[]
      >`SELECT id,"recoveryHash" FROM "User" WHERE email=${email} FOR UPDATE`;
      requireValue(user, invalid);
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
