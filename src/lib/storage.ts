import path from "node:path";

export const UPLOAD_DIR = path.join(process.cwd(), "storage", "uploads");

/** Resolves a stored file name to a path, refusing anything outside UPLOAD_DIR. */
export function uploadPath(fileName: string) {
  const p = path.resolve(UPLOAD_DIR, fileName);
  if (!p.startsWith(UPLOAD_DIR + path.sep)) throw new Error("Invalid file name");
  return p;
}

export const ALLOWED_VIDEO_EXT = [".mp4", ".mov", ".m4v", ".webm", ".avi", ".mkv"];
