import { tick } from "@/lib/lifecycle";
export const maxDuration = 60;
export async function GET(request: Request) {
  const key = process.env.CRON_SECRET;
  if (!key || request.headers.get("authorization") !== "Bearer " + key)
    return new Response(null, { status: 401 });
  try {
    const result = await tick();
    console.info("Weekly rollover", result);
    return Response.json(result, { status: result.failed ? 503 : 200 });
  } catch {
    console.error("Weekly rollover unavailable");
    return Response.json({ error: "Retry required" }, { status: 503 });
  }
}
