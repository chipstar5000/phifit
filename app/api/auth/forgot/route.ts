import { after } from "next/server";
import { emailAddress, issueReset } from "@/lib/credentials";
import { ensureConnected, prisma } from "@/lib/prisma";
import { limit } from "@/lib/rate-limit";
import { failure, requireValue } from "@/lib/http";
export async function POST(request: Request) {
  try {
    const { RESEND_API_KEY: key, EMAIL_FROM: from } = process.env;
    requireValue(
      key && from,
      "Use a saved recovery code or ask the host for a one-time code.",
      503,
    );
    const email = emailAddress((await request.json()).email);
    await ensureConnected();
    await limit("email:" + email, 3);
    after(async () => {
      try {
        const user = await prisma.user.findUnique({
          where: { email },
          select: { id: true, sessionVersion: true },
        });
        if (!user) return;
        const code = await issueReset(user.id, user.sessionVersion);
        const response = await fetch("https://api.resend.com/emails", {
          method: "POST",
          headers: {
            Authorization: "Bearer " + key,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            from,
            to: [email],
            subject: "Reset your FriendlyFit password",
            text:
              "Your one-time recovery code is " +
              code +
              "\n\nEnter it on the FriendlyFit recovery screen within 30 minutes. Ignore this email if you didn’t request a reset.",
          }),
        });
        if (!response.ok) throw new Error("Delivery failed");
      } catch {
        console.error("Could not deliver recovery email");
      }
    });
    return Response.json({ success: true });
  } catch (e) {
    return failure(e);
  }
}
