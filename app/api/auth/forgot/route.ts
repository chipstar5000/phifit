import { after } from "next/server";
import { emailAddress } from "@/lib/credentials";
import { emailReset, emailRecoveryEnabled } from "@/lib/recovery";
import { ensureConnected } from "@/lib/prisma";
import { limit } from "@/lib/rate-limit";
import { failure, requireValue } from "@/lib/http";
export async function POST(request: Request) {
  try {
    requireValue(
      emailRecoveryEnabled(),
      "Email delivery isn’t set up yet. Please contact the host.",
      503,
    );
    const email = emailAddress((await request.json()).email);
    await ensureConnected();
    // Apply the same limits and response for all addresses, before looking up an account.
    await limit("resend:" + email, 1, 60_000);
    await limit("email:" + email, 3);
    after(async () => {
      try {
        await emailReset(email);
      } catch {
        console.error("FriendlyFit reset email failed");
      }
    });
    return Response.json(
      { success: true },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return failure(error);
  }
}
