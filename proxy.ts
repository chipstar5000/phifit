import { NextRequest, NextResponse } from "next/server";
export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (request.method !== "GET" && request.method !== "HEAD") {
    const origin = request.headers.get("origin");
    if (
      request.headers.get("sec-fetch-site") === "cross-site" ||
      (origin &&
        origin !==
          request.nextUrl.protocol + "//" + request.headers.get("host"))
    )
      return NextResponse.json(
        { error: "Invalid request origin" },
        { status: 403 },
      );
  }
  // All data access verifies the session and its current version on the server.
  if (
    (pathname.startsWith("/dashboard") ||
      pathname.startsWith("/account") ||
      pathname.startsWith("/challenges/")) &&
    !request.cookies.has("session")
  ) {
    const url = new URL("/login", request.url);
    url.searchParams.set("redirect", pathname);
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}
export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
