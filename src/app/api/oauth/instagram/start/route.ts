import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { currentUser } from "@/lib/auth";
import { randomToken } from "@/lib/crypto";
import { appUrl } from "@/lib/env";
import { authUrl } from "@/lib/instagram";

export async function GET() {
  const user = await currentUser();
  if (!user) return NextResponse.redirect(`${appUrl()}/login`);
  const state = randomToken(16);
  (await cookies()).set("ig_oauth_state", state, { httpOnly: true, sameSite: "lax", path: "/", maxAge: 600 });
  return NextResponse.redirect(authUrl(state));
}
