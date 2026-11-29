import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { currentUser } from "@/lib/auth";
import { checkText, parseIgnored } from "@/lib/grammar";

const input = z.object({
  title: z.string().max(1000).default(""),
  description: z.string().max(20000).default(""),
  instagramCaption: z.string().max(5000).default(""),
  xText: z.string().max(2000).default(""),
});

export async function POST(req: NextRequest) {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const parsed = input.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return NextResponse.json({ error: "Bad request" }, { status: 400 });
  const ignored = parseIgnored(user.ignoredWords);
  const keys = Object.keys(parsed.data) as (keyof typeof parsed.data)[];
  const results = await Promise.all(keys.map((k) => checkText(parsed.data[k], { ignored })));
  const out: Record<string, unknown> = {};
  keys.forEach((k, i) => (out[k] = results[i].matches));
  out.serviceError = results.find((r) => r.serviceError)?.serviceError;
  return NextResponse.json(out);
}
