import { createHmac, randomInt } from "node:crypto";
import { prisma } from "./prisma";
import { digest } from "./credentials";

const prefix = "otp:";
export const lifetimeMinutes = 10;
export function emailRecoveryEnabled() {
  return Boolean(
    process.env.RESEND_API_KEY?.trim() && process.env.EMAIL_FROM?.trim(),
  );
}

// Bind a short-lived code to one account and credential version. Keep support
// for previously issued, high-entropy backup codes until the next reset.
export function resetDigest(id: string, version: number, code: string) {
  if (code.length === 32) return digest(code);
  const secret = process.env.JWT_SECRET;
  if (!secret) throw new Error("Missing JWT_SECRET");
  return (
    prefix +
    createHmac("sha256", secret)
      .update(
        JSON.stringify(["friendlyfit.password-reset.v1", id, version, code]),
      )
      .digest("hex")
  );
}
export async function issueReset(userId: string, version: number) {
  const code = randomInt(1000000).toString().padStart(6, "0");
  const hash = resetDigest(userId, version, code);
  await prisma.$transaction(async (tx) => {
    const rows = await tx.$queryRaw<
      { id: string }[]
    >`SELECT id FROM "User" WHERE id=${userId} AND "sessionVersion"=${version} FOR UPDATE`;
    if (!rows.length) throw new Error("Account changed");
    await tx.passwordReset.deleteMany({
      where: { userId, digest: { startsWith: prefix } },
    });
    await tx.passwordReset.create({
      data: {
        userId,
        digest: hash,
        expiresAt: new Date(Date.now() + lifetimeMinutes * 60000),
      },
    });
  });
  return code;
}

export async function emailReset(email: string, send: typeof fetch = fetch) {
  const user = await prisma.user.findUnique({
    where: { email },
    select: { id: true, email: true, sessionVersion: true },
  });
  if (!user) return;
  const key = process.env.RESEND_API_KEY?.trim(),
    from = process.env.EMAIL_FROM?.trim();
  if (!key || !from) throw new Error("Missing email configuration");
  const code = await issueReset(user.id, user.sessionVersion);
  try {
    const response = await send("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: "Bearer " + key,
        "Content-Type": "application/json",
      },
      signal: AbortSignal.timeout(10000),
      body: JSON.stringify({
        from,
        to: [user.email],
        subject: "Your FriendlyFit PIN reset code",
        text:
          "Your FriendlyFit code is " +
          code +
          ".\n\nEnter it on the PIN reset screen within " +
          lifetimeMinutes +
          " minutes. Never share this code. If you didn’t request it, you can ignore this email.",
        html: `<div style="max-width:460px;margin:28px auto;padding:28px;color:#102f2c;background:#f6f6ef;border-radius:16px;font:16px/1.5 Arial,sans-serif"><strong style="font-size:22px">FriendlyFit</strong><h1 style="font-size:24px">Reset your PIN</h1><p>Enter this code in FriendlyFit within ${lifetimeMinutes} minutes.</p><p style="font:bold 36px monospace;letter-spacing:6px;padding:18px;background:white;text-align:center;border-radius:10px">${code}</p><p>Never share this code. If you didn’t request a reset, you can ignore this email.</p></div>`,
      }),
    });
    if (!response.ok) {
      console.error("Resend rejected recovery email", response.status);
      throw new Error("Delivery rejected");
    }
  } catch (error) {
    await prisma.passwordReset.deleteMany({
      where: {
        userId: user.id,
        digest: resetDigest(user.id, user.sessionVersion, code),
      },
    });
    throw error;
  }
}
