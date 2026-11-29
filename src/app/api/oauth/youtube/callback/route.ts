import { NextResponse, type NextRequest } from "next/server";
import { cookies } from "next/headers";
import { currentUser } from "@/lib/auth";
import { appUrl } from "@/lib/env";
import { connectFromCode } from "@/lib/youtube";

export async function GET(req: NextRequest) {
  const back = (q: string) => NextResponse.redirect(`${appUrl()}/accounts?${q}`);
  const user = await currentUser();
  if (!user) return NextResponse.redirect(`${appUrl()}/login`);

  const jar = await cookies();
  const expected = jar.get("yt_oauth_state")?.value;
  jar.delete("yt_oauth_state");
  const sp = req.nextUrl.searchParams;
  if (sp.get("error")) return back("error=denied");
  if (!expected || sp.get("state") !== expected) return back("error=state");
  const code = sp.get("code");
  if (!code) return back("error=failed");

  try {
    await connectFromCode(user.id, code);
  } catch (err) {
    const detail = err instanceof Error ? err.message : "";
    return back(`error=failed&detail=${encodeURIComponent(detail.slice(0, 200))}`);
  }
  return back("connected=youtube");
}
