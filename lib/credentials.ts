import { randomBytes, createHash } from "node:crypto";
import bcrypt from "bcryptjs";
import { requireValue } from "./http";

export function emailAddress(input: unknown) {
  requireValue(
    typeof input === "string" &&
      input.length <= 254 &&
      /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.trim()),
    "Enter your email address.",
  );
  return input.trim().toLowerCase();
}
export function hashPin(value: unknown) {
  requireValue(
    typeof value === "string" && /^[0-9]{6}$/.test(value),
    "Choose a 6-digit PIN.",
  );
  return bcrypt.hash(value, 12);
}
export function digest(value: string) {
  return createHash("sha256").update(value).digest("hex");
}
export const newCode = () => randomBytes(24).toString("base64url");
