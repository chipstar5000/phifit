import { randomBytes, createHash } from "node:crypto";
import bcrypt from "bcryptjs";
import { requireValue } from "./http";
import { prisma } from "./prisma";
export function emailAddress(input: unknown) {
  requireValue(
    typeof input === "string" &&
      input.length <= 254 &&
      /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.trim()),
    "Enter your email address.",
  );
  return input.trim().toLowerCase();
}
export function passwordHash(value: unknown) {
  requireValue(
    typeof value === "string" &&
      value.trim().length >= 12 &&
      Buffer.byteLength(value) <= 72,
    "Use at least 12 characters and at most 72 bytes.",
  );
  return bcrypt.hash(value, 12);
}
export function digest(value: string) {
  return createHash("sha256").update(value).digest("hex");
}
export const newCode = () => randomBytes(24).toString("base64url");
export async function issueReset(userId: string, version: number) {
  const code = newCode();
  await prisma.$transaction(async (tx) => {
    const user = await tx.$queryRaw<
      { id: string }[]
    >`SELECT id FROM "User" WHERE id=${userId} AND "sessionVersion"=${version} FOR UPDATE`;
    if (!user.length) throw new Error("Account changed");
    await tx.passwordReset.create({
      data: {
        userId,
        digest: digest(code),
        expiresAt: new Date(Date.now() + 30 * 60000),
      },
    });
  });
  return code;
}
