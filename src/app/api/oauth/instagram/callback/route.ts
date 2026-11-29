import { NextResponse, type NextRequest } from "next/server";
import { cookies } from "next/headers";
import { currentUser } from "@/lib/auth";
import { appUrl } from "@/lib/env";
import { connectFromCode } from "@/lib/instagram";

export async function GET(req: NextRequest) {
  const back = (q: string) => NextResponse.redirect(`${appUrl()}/accounts?${q}`);
  const user = await currentUser();
  if (!user) return NextResponse.redirect(`${appUrl()}/login`);
  const jar = await cookies();
  const expected = jar.get("ig_oauth_state")?.value;
  jar.delete("ig_oauth_state");
  const sp = req.nextUrl.searchParams;
  if (sp.get("error")) return back("error=denied");
  if (!expected || sp.get("state") !== expected) return back("error=state");
  // Instagram sometimes appends "#_" to the code.
  const code = sp.get("code")?.replace(/#_$/, "");
  if (!code) return back("error=failed");
  try {
    await connectFromCode(user.id, code);
  } catch (err) {
    return back(`error=failed&detail=${encodeURIComponent((err instanceof Error ? err.message : "").slice(0, 200))}`);
  }
  return back("connected=instagram");
}
