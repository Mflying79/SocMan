import { NextResponse, type NextRequest } from "next/server";
import { cookies } from "next/headers";
import { currentUser } from "@/lib/auth";
import { appUrl } from "@/lib/env";
import { connectFromCode } from "@/lib/x";

export async function GET(req: NextRequest) {
  const back = (q: string) => NextResponse.redirect(`${appUrl()}/accounts?${q}`);
  const user = await currentUser();
  if (!user) return NextResponse.redirect(`${appUrl()}/login`);
  const jar = await cookies();
  const expected = jar.get("x_oauth_state")?.value;
  const verifier = jar.get("x_oauth_verifier")?.value;
  jar.delete("x_oauth_state");
  jar.delete("x_oauth_verifier");
  const sp = req.nextUrl.searchParams;
  if (sp.get("error")) return back("error=denied");
  if (!expected || !verifier || sp.get("state") !== expected) return back("error=state");
  const code = sp.get("code");
  if (!code) return back("error=failed");
  try {
    await connectFromCode(user.id, code, verifier);
  } catch (err) {
    return back(`error=failed&detail=${encodeURIComponent((err instanceof Error ? err.message : "").slice(0, 200))}`);
  }
  return back("connected=x");
}
