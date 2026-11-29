import "server-only";
import { db } from "./db";
import { uploadPostTarget } from "./youtube";
import { publishReel } from "./instagram";
import { publishPost } from "./x";
import { uploadPath } from "./storage";
import { instagramCaption, validateInstagram, validateX, validateYouTube, xText, type Issue } from "./validation";

export const PLATFORM_NAME: Record<string, string> = { youtube: "YouTube", instagram: "Instagram", x: "X" };

type PostLike = { title: string; description: string; tags: string; instagramCaption: string; xText: string; mediaPath: string | null };

/** Everything that would stop a post going to this platform. */
export function platformProblems(platform: string, post: PostLike): string[] {
  const errors = (list: Issue[]) => list.filter((i) => i.level === "error").map((i) => i.message);
  if (platform === "youtube") {
    return [...(post.mediaPath ? [] : ["Attach a video first."]), ...errors(validateYouTube(post))];
  }
  if (platform === "instagram") {
    return [...(post.mediaPath ? [] : ["Instagram Reels need a video."]), ...errors(validateInstagram(instagramCaption(post)))];
  }
  if (platform === "x") return errors(validateX(xText(post)));
  return ["Unknown platform."];
}

/** Uploads or publishes one target now. Records success or failure on the target. */
export async function publishTarget(targetId: string) {
  const target = await db.postTarget.findUniqueOrThrow({ where: { id: targetId }, include: { post: true, socialAccount: true } });
  const { post, socialAccount: account } = target;
  if (account.platform === "youtube") return uploadPostTarget(targetId);

  await db.postTarget.update({ where: { id: targetId }, data: { status: "uploading", error: null } });
  try {
    const problems = platformProblems(account.platform, post);
    if (problems.length) throw new Error(problems.join(" "));
    const file = post.mediaPath ? uploadPath(post.mediaPath) : null;
    const result =
      account.platform === "instagram"
        ? await publishReel(account.id, file!, instagramCaption(post))
        : await publishPost(account.id, xText(post), file);
    await db.postTarget.update({
      where: { id: targetId },
      data: { status: "published", privacy: "public", externalId: result.externalId, externalUrl: result.externalUrl, publishedAt: new Date() },
    });
  } catch (err) {
    let message = err instanceof Error ? err.message : String(err);
    if (message === "fetch failed") message = `Couldn't reach ${PLATFORM_NAME[account.platform]}. Check your internet connection and try again.`;
    await db.postTarget.update({ where: { id: targetId }, data: { status: "failed", error: message.slice(0, 1000) } });
    throw new Error(message);
  }
}

/** Publishes queued Instagram and X targets whose time has come. */
export async function runDuePublishing(now = new Date()) {
  const due = await db.postTarget.findMany({
    where: { status: "queued", post: { scheduledAt: { lte: now } } },
    select: { id: true },
  });
  for (const { id } of due) {
    // Claim it so an overlapping tick doesn't publish twice.
    const claimed = await db.postTarget.updateMany({ where: { id, status: "queued" }, data: { status: "uploading" } });
    if (claimed.count === 0) continue;
    try {
      await publishTarget(id);
    } catch (err) {
      console.error("[publish] scheduled publish failed", id, err);
    }
  }
  return due.length;
}
