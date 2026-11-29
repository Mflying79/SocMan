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
