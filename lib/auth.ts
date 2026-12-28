import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { prisma, ensureConnected } from "./prisma";
interface Session {
  userId: string;
  email: string;
  version: number;
}
function secret() {
  if (!process.env.JWT_SECRET) throw new Error("JWT_SECRET required");
  return new TextEncoder().encode(process.env.JWT_SECRET);
}
export async function setSessionCookie(user: {
  id: string;
  email: string;
  sessionVersion: number;
}) {
  const token = await new SignJWT({
    userId: user.id,
    email: user.email,
    version: user.sessionVersion,
  })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("7d")
    .sign(secret());
  (await cookies()).set("session", token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: 604800,
    path: "/",
  });
}
export async function getSession(): Promise<Session | null> {
  const token = (await cookies()).get("session")?.value;
  if (!token) return null;
  let session: Session;
  try {
    const { payload } = await jwtVerify(token, secret(), {
      algorithms: ["HS256"],
    });
    if (typeof payload.userId !== "string" || typeof payload.email !== "string")
      return null;
    session = {
      userId: payload.userId,
      email: payload.email,
      version: Number(payload.version ?? 0),
    };
  } catch {
    return null;
  }
  await ensureConnected();
  const user = await prisma.user.findUnique({
    where: { id: session.userId },
    select: { sessionVersion: true },
  });
  return user?.sessionVersion === session.version ? session : null;
}
export async function clearSession() {
  (await cookies()).delete("session");
}
