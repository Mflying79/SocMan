import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { currentUser } from "@/lib/auth";
import { checkText, parseIgnored } from "@/lib/grammar";

const input = z.object({ title: z.string().max(1000).default(""), description: z.string().max(20000).default("") });

export async function POST(req: NextRequest) {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const parsed = input.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return NextResponse.json({ error: "Bad request" }, { status: 400 });
  const ignored = parseIgnored(user.ignoredWords);
  const [title, description] = await Promise.all([
    checkText(parsed.data.title, { ignored }),
    checkText(parsed.data.description, { ignored }),
  ]);
  return NextResponse.json({
    title: title.matches,
    description: description.matches,
    serviceError: title.serviceError || description.serviceError,
  });
}
