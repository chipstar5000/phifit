import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
export class InputError extends Error {
  constructor(
    message: string,
    public status = 400,
  ) {
    super(message);
  }
}
export function requireValue(
  condition: unknown,
  message: string,
  status = 400,
): asserts condition {
  if (!condition) throw new InputError(message, status);
}
export function failure(e: unknown) {
  if (e instanceof InputError)
    return NextResponse.json({ error: e.message }, { status: e.status });
  if (e instanceof SyntaxError)
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002")
    return NextResponse.json(
      { error: "Already registered. Try signing in." },
      { status: 409 },
    );
  console.error("Request failed", e instanceof Error ? e.name : "unknown");
  return NextResponse.json(
    { error: "Couldn’t connect. Please try again." },
    { status: 503 },
  );
}
