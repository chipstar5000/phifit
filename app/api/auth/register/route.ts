import { setSessionCookie } from "@/lib/auth";
import { emailAddress, passwordHash, newCode, digest } from "@/lib/credentials";
import { ensureConnected, prisma } from "@/lib/prisma";
import { limit } from "@/lib/rate-limit";
import { failure, requireValue } from "@/lib/http";
export async function POST(request: Request) {
  try {
    const body = await request.json();
    const email = emailAddress(body.email);
    requireValue(
      typeof body.displayName === "string" &&
        body.displayName.trim().length >= 2 &&
        body.displayName.trim().length <= 50,
      "Use 2–50 characters for your name.",
    );
    await ensureConnected();
    await limit("signup:" + email);
    const pinHash = await passwordHash(body.password),
      recovery = newCode();
    const user = await prisma.user.create({
      data: {
        email,
        displayName: body.displayName.trim(),
        pinHash,
        recoveryHash: digest(recovery),
        lastLoginAt: new Date(),
      },
    });
    await setSessionCookie(user);
    return Response.json(
      { success: true, recovery },
      { status: 201, headers: { "Cache-Control": "no-store" } },
    );
  } catch (e) {
    return failure(e);
  }
}
