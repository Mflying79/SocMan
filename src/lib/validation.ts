// Platform rules for titles, descriptions and tags. Grammar checks come in a
// later step; this covers the hard limits a platform will reject a post for.

export type Issue = { field: "title" | "description" | "tags"; level: "error" | "warning"; message: string };

export const YOUTUBE_LIMITS = {
  titleMax: 100,
  descriptionMaxBytes: 5000,
  tagsTotalMax: 500,
};

export function parseTags(raw: string): string[] {
  return raw
    .split(",")
    .map((t) => t.trim())
    .filter(Boolean);
}

/** YouTube counts a tag with spaces as if it had quotes around it. */
function youtubeTagLength(tag: string) {
  return tag.length + (tag.includes(" ") ? 2 : 0);
}

export function validateYouTube(input: { title: string; description: string; tags: string }): Issue[] {
  const issues: Issue[] = [];
  const title = input.title.trim();
  if (!title) issues.push({ field: "title", level: "error", message: "Title is required." });
  if (title.length > YOUTUBE_LIMITS.titleMax)
    issues.push({ field: "title", level: "error", message: `Title is ${title.length} characters; YouTube allows ${YOUTUBE_LIMITS.titleMax}.` });
  if (/[<>]/.test(title)) issues.push({ field: "title", level: "error", message: "Title can't contain < or >." });
  if (title.length > 70)
    issues.push({ field: "title", level: "warning", message: "Titles over about 70 characters get cut off in search results." });

  const bytes = new TextEncoder().encode(input.description).length;
  if (bytes > YOUTUBE_LIMITS.descriptionMaxBytes)
    issues.push({ field: "description", level: "error", message: `Description is ${bytes} bytes; YouTube allows ${YOUTUBE_LIMITS.descriptionMaxBytes}.` });
  if (/[<>]/.test(input.description))
    issues.push({ field: "description", level: "error", message: "Description can't contain < or >." });

  const tags = parseTags(input.tags);
  const total = tags.reduce((n, t) => n + youtubeTagLength(t), 0) + Math.max(0, tags.length - 1);
  if (total > YOUTUBE_LIMITS.tagsTotalMax)
    issues.push({ field: "tags", level: "error", message: `Tags add up to ${total} characters; YouTube allows ${YOUTUBE_LIMITS.tagsTotalMax}.` });
  if (tags.some((t) => /[<>]/.test(t))) issues.push({ field: "tags", level: "error", message: "Tags can't contain < or >." });

  return issues;
}

export function hasErrors(issues: Issue[]) {
  return issues.some((i) => i.level === "error");
}

// ---- Instagram ----

export const INSTAGRAM_LIMITS = { captionMax: 2200, hashtagsMax: 30, mentionsMax: 20 };

export function instagramCaption(post: { title: string; description: string; instagramCaption?: string }) {
  if (post.instagramCaption?.trim()) return post.instagramCaption.trim();
  return [post.title.trim(), post.description.trim()].filter(Boolean).join("\n\n");
}

export function validateInstagram(caption: string): Issue[] {
  const issues: Issue[] = [];
  if (caption.length > INSTAGRAM_LIMITS.captionMax)
    issues.push({ field: "description", level: "error", message: `Instagram caption is ${caption.length} characters; Instagram allows ${INSTAGRAM_LIMITS.captionMax}.` });
  const hashtags = caption.match(/(^|\s)#[\p{L}\p{N}_]+/gu)?.length ?? 0;
  if (hashtags > INSTAGRAM_LIMITS.hashtagsMax)
    issues.push({ field: "description", level: "error", message: `Instagram caption has ${hashtags} hashtags; Instagram allows ${INSTAGRAM_LIMITS.hashtagsMax}.` });
  const mentions = caption.match(/(^|\s)@[\w.]+/g)?.length ?? 0;
  if (mentions > INSTAGRAM_LIMITS.mentionsMax)
    issues.push({ field: "description", level: "error", message: `Instagram caption has ${mentions} @mentions; Instagram allows ${INSTAGRAM_LIMITS.mentionsMax}.` });
  return issues;
}

// ---- X ----

export const X_LIMITS = { textMax: 280, urlWeight: 23 };

export function xText(post: { title: string; xText?: string }) {
  return post.xText?.trim() || post.title.trim();
}

/**
 * X's weighted length: URLs count as 23, most CJK characters and emoji as 2,
 * everything else as 1. Close to twitter-text for typical posts.
 */
export function xWeightedLength(text: string) {
  const withoutUrls = text.replace(/https?:\/\/\S+/g, "");
  const urls = (text.match(/https?:\/\/\S+/g) || []).length;
  let n = urls * X_LIMITS.urlWeight;
  for (const ch of withoutUrls) {
    const cp = ch.codePointAt(0)!;
    const light = cp <= 0x10ff || (cp >= 0x2000 && cp <= 0x200d) || (cp >= 0x2010 && cp <= 0x201f) || (cp >= 0x2032 && cp <= 0x2037);
    n += light ? 1 : 2;
  }
  return n;
}

export function validateX(text: string): Issue[] {
  const issues: Issue[] = [];
  if (!text.trim()) issues.push({ field: "title", level: "error", message: "X post text is empty." });
  const len = xWeightedLength(text);
  if (len > X_LIMITS.textMax)
    issues.push({ field: "title", level: "error", message: `X post is ${len} characters; X allows ${X_LIMITS.textMax}.` });
  return issues;
}
