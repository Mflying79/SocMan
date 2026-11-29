import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { currentUser } from "@/lib/auth";
import { randomToken } from "@/lib/crypto";
import { appUrl } from "@/lib/env";
import { authUrl, newPkce } from "@/lib/x";

export async function GET() {
  const user = await currentUser();
  if (!user) return NextResponse.redirect(`${appUrl()}/login`);
  const state = randomToken(16);
  const { verifier, challenge } = newPkce();
  const jar = await cookies();
  const opts = { httpOnly: true, sameSite: "lax" as const, path: "/", maxAge: 600 };
  jar.set("x_oauth_state", state, opts);
  jar.set("x_oauth_verifier", verifier, opts);
  return NextResponse.redirect(authUrl(state, challenge));
}
