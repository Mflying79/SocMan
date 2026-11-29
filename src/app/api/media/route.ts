import fs from "node:fs";
import path from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { randomUUID } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { currentUser } from "@/lib/auth";
import { ALLOWED_VIDEO_EXT, UPLOAD_DIR, uploadPath } from "@/lib/storage";

// Streams a video straight to disk so large files never sit in memory.
export async function POST(req: NextRequest) {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const name = req.nextUrl.searchParams.get("name") ?? "video.mp4";
  const ext = path.extname(name).toLowerCase();
  if (!ALLOWED_VIDEO_EXT.includes(ext))
    return NextResponse.json({ error: `Unsupported file type. Use ${ALLOWED_VIDEO_EXT.join(", ")}.` }, { status: 400 });
  if (!req.body) return NextResponse.json({ error: "Empty upload" }, { status: 400 });

  await fs.promises.mkdir(UPLOAD_DIR, { recursive: true });
  const fileName = `${user.id}-${randomUUID()}${ext}`;
  const dest = uploadPath(fileName);
  try {
    await pipeline(Readable.fromWeb(req.body as import("node:stream/web").ReadableStream), fs.createWriteStream(dest));
  } catch {
    await fs.promises.rm(dest, { force: true });
    return NextResponse.json({ error: "Upload interrupted" }, { status: 500 });
  }
  return NextResponse.json({ fileName });
}
