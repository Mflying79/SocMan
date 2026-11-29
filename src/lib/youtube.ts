import "server-only";
import fs from "node:fs";
import { google } from "googleapis";
type Credentials = Parameters<InstanceType<typeof google.auth.OAuth2>["setCredentials"]>[0];
import { db } from "./db";
import { appSecret, appUrl } from "./env";
import { decryptJson, encryptJson } from "./crypto";
import { parseTags } from "./validation";
import { uploadPath } from "./storage";

export const YOUTUBE_SCOPES = [
  "https://www.googleapis.com/auth/youtube.upload",
  "https://www.googleapis.com/auth/youtube.readonly",
];

export function oauthClient() {
  return new google.auth.OAuth2(
    process.env.GOOGLE_CLIENT_ID,
    process.env.GOOGLE_CLIENT_SECRET,
    `${appUrl()}/api/oauth/youtube/callback`,
  );
}

export function authUrl(state: string) {
  return oauthClient().generateAuthUrl({
    access_type: "offline",
    prompt: "consent", // always return a refresh token
    scope: YOUTUBE_SCOPES,
    state,
    include_granted_scopes: true,
  });
}

/** Exchanges the OAuth code and saves every channel on that Google login. */
export async function connectFromCode(userId: string, code: string) {
  const client = oauthClient();
  const { tokens } = await client.getToken(code);
  client.setCredentials(tokens);
  const yt = google.youtube({ version: "v3", auth: client });
  const res = await yt.channels.list({ part: ["snippet"], mine: true });
  const channels = res.data.items ?? [];
  if (channels.length === 0) throw new Error("That Google account has no YouTube channel.");
  for (const ch of channels) {
    const tokensEnc = encryptJson(tokens, appSecret());
    await db.socialAccount.upsert({
      where: { userId_platform_externalId: { userId, platform: "youtube", externalId: ch.id! } },
      create: {
        userId,
        platform: "youtube",
        externalId: ch.id!,
        displayName: ch.snippet?.title ?? "YouTube channel",
        avatarUrl: ch.snippet?.thumbnails?.default?.url ?? null,
        tokensEnc,
      },
      update: {
        displayName: ch.snippet?.title ?? "YouTube channel",
        avatarUrl: ch.snippet?.thumbnails?.default?.url ?? null,
        tokensEnc,
      },
    });
  }
  return channels.length;
}

/** An OAuth client for a saved account that persists refreshed tokens. */
async function clientForAccount(accountId: string) {
  const account = await db.socialAccount.findUniqueOrThrow({ where: { id: accountId } });
  const client = oauthClient();
  const saved = decryptJson<Credentials>(account.tokensEnc, appSecret());
  client.setCredentials(saved);
  client.on("tokens", async (fresh) => {
    const merged = { ...saved, ...fresh, refresh_token: fresh.refresh_token ?? saved.refresh_token };
    await db.socialAccount.update({ where: { id: accountId }, data: { tokensEnc: encryptJson(merged, appSecret()) } });
  });
  return client;
}

/**
 * Uploads a post's video to YouTube. It is always uploaded as private (or
 * unlisted if chosen). A scheduled time sets YouTube's publishAt, which keeps
 * the video private until then and lets YouTube publish it.
 */
export async function uploadPostTarget(targetId: string) {
  const target = await db.postTarget.findUniqueOrThrow({ where: { id: targetId }, include: { post: true } });
  const post = target.post;
  if (!post.mediaPath) throw new Error("This post has no video attached.");

  await db.postTarget.update({ where: { id: targetId }, data: { status: "uploading", error: null } });
  try {
    const auth = await clientForAccount(target.socialAccountId);
    const yt = google.youtube({ version: "v3", auth });
    const publishAt = post.scheduledAt && post.scheduledAt > new Date() ? post.scheduledAt.toISOString() : undefined;
    const privacy = target.privacy === "unlisted" ? "unlisted" : "private";
    const res = await yt.videos.insert({
      part: ["snippet", "status"],
      notifySubscribers: false,
      requestBody: {
        snippet: { title: post.title, description: post.description, tags: parseTags(post.tags) },
        status: {
          // publishAt only works on private videos.
          privacyStatus: publishAt ? "private" : privacy,
          publishAt,
          selfDeclaredMadeForKids: false,
        },
      },
      media: { body: fs.createReadStream(uploadPath(post.mediaPath)) },
    });
    const videoId = res.data.id!;
    await db.postTarget.update({
      where: { id: targetId },
      data: {
        status: "uploaded",
        externalId: videoId,
        externalUrl: `https://studio.youtube.com/video/${videoId}/edit`,
        publishedAt: new Date(),
      },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    await db.postTarget.update({ where: { id: targetId }, data: { status: "failed", error: message.slice(0, 1000) } });
    throw err;
  }
}
