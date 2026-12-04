import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

/**
 * Single gate in front of the procurement console.
 *
 * The console is an internal operating system: it holds supplier records,
 * prices, approvals and correspondence. It is exposed on the public site at
 * /automation, so every console route (and the two console API routes that
 * return data) sits behind HTTP Basic authentication.
 *
 * Set CONSOLE_USER and CONSOLE_PASSWORD in the deployment environment to
 * override the committed defaults. The committed password is stored only as a
 * salted SHA-256 digest, so the repository does not contain the password.
 */

const DEFAULT_USER = "waide";
const SALT = "wpos-2026-11";
const PASSWORD_DIGEST =
  "ec621a77b02fd93c9c4d5f7cee37ffdb99751e0c4db95750a164e8ca69b50e82";

async function digest(value: string): Promise<string> {
  const bytes = new TextEncoder().encode(value);
  const hash = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(hash))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

export async function middleware(request: NextRequest) {
  const header = request.headers.get("authorization") ?? "";

  if (header.startsWith("Basic ")) {
    let decoded = "";
    try {
      decoded = atob(header.slice(6));
    } catch {
      decoded = "";
    }

    const separator = decoded.indexOf(":");
    if (separator > 0) {
      const user = decoded.slice(0, separator);
      const password = decoded.slice(separator + 1);
      const expectedUser = process.env.CONSOLE_USER ?? DEFAULT_USER;
      const expectedPassword = process.env.CONSOLE_PASSWORD;

      const passwordMatches = expectedPassword
        ? password === expectedPassword
        : (await digest(SALT + password)) === PASSWORD_DIGEST;

      if (user === expectedUser && passwordMatches) {
        return NextResponse.next();
      }
    }
  }

  return new NextResponse("Authentication required.", {
    status: 401,
    headers: {
      "WWW-Authenticate": 'Basic realm="Waide Procurement OS", charset="UTF-8"',
      "Cache-Control": "no-store",
    },
  });
}

export const config = {
  matcher: [
    "/automation",
    "/automation/:path*",
    "/api/agentmail/status",
    "/api/agentmail/sync",
  ],
};
