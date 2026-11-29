import "server-only";
import fs from "node:fs";
import { appUrl } from "./env";
import { apiError, readTokens, saveAccount, sleep, writeTokens } from "./accounts";

// Instagram API with Instagram Login. Works with Professional (Business or
// Creator) accounts; no Facebook Page needed.
// https://developers.facebook.com/docs/instagram-platform/instagram-api-with-instagram-login

const GRAPH = "https://graph.instagram.com";
const VERSION = process.env.INSTAGRAM_API_VERSION || "v23.0";
export const INSTAGRAM_SCOPES = ["instagram_business_basic", "instagram_business_content_publish"];

type IgTokens = { access_token: string; expires_at: number; user_id: string };

export function redirectUri() {
  return `${appUrl()}/api/oauth/instagram/callback`;
}

export function authUrl(state: string) {
  const u = new URL("https://www.instagram.com/oauth/authorize");
  u.searchParams.set("client_id", process.env.INSTAGRAM_APP_ID!);
  u.searchParams.set("redirect_uri", redirectUri());
  u.searchParams.set("response_type", "code");
  u.searchParams.set("scope", INSTAGRAM_SCOPES.join(","));
  u.searchParams.set("state", state);
  return u.toString();
}

export async function connectFromCode(userId: string, code: string) {
  // 1. Code -> short-lived token (1 hour)
  const form = new URLSearchParams({
    client_id: process.env.INSTAGRAM_APP_ID!,
    client_secret: process.env.INSTAGRAM_APP_SECRET!,
    grant_type: "authorization_code",
    redirect_uri: redirectUri(),
    code,
  });
  const shortRes = await fetch("https://api.instagram.com/oauth/access_token", { method: "POST", body: form });
  if (!shortRes.ok) await apiError(shortRes, "Instagram sign-in");
  const short = (await shortRes.json()) as { access_token: string; user_id: number | string };

  // 2. Short-lived -> long-lived token (60 days)
  const longUrl = new URL(`${GRAPH}/access_token`);
  longUrl.searchParams.set("grant_type", "ig_exchange_token");
  longUrl.searchParams.set("client_secret", process.env.INSTAGRAM_APP_SECRET!);
  longUrl.searchParams.set("access_token", short.access_token);
  const longRes = await fetch(longUrl);
  if (!longRes.ok) await apiError(longRes, "Instagram token exchange");
  const long = (await longRes.json()) as { access_token: string; expires_in: number };

  // 3. Who is this?
  const meUrl = new URL(`${GRAPH}/${VERSION}/me`);
  meUrl.searchParams.set("fields", "user_id,username,profile_picture_url");
  meUrl.searchParams.set("access_token", long.access_token);
  const meRes = await fetch(meUrl);
  if (!meRes.ok) await apiError(meRes, "Instagram profile lookup");
  const me = (await meRes.json()) as { user_id: string; username: string; profile_picture_url?: string };

  const tokens: IgTokens = { access_token: long.access_token, expires_at: Date.now() + long.expires_in * 1000, user_id: String(me.user_id) };
  await saveAccount({ userId, platform: "instagram", externalId: String(me.user_id), displayName: `@${me.username}`, avatarUrl: me.profile_picture_url, tokens });
}

/** Long-lived tokens last 60 days; refresh once fewer than 7 remain. */
async function freshToken(accountId: string) {
  const { tokens } = await readTokens<IgTokens>(accountId);
  if (tokens.expires_at - Date.now() > 7 * 86400_000) return tokens;
  if (tokens.expires_at < Date.now()) throw new Error("Instagram connection expired. Reconnect it on the Accounts page.");
  const u = new URL(`${GRAPH}/refresh_access_token`);
  u.searchParams.set("grant_type", "ig_refresh_token");
  u.searchParams.set("access_token", tokens.access_token);
  const res = await fetch(u);
  if (!res.ok) await apiError(res, "Instagram token refresh");
  const json = (await res.json()) as { access_token: string; expires_in: number };
  const next = { ...tokens, access_token: json.access_token, expires_at: Date.now() + json.expires_in * 1000 };
  await writeTokens(accountId, next);
  return next;
}

/**
 * Publishes a local video as a Reel. Instagram has no drafts or private posts,
 * so this makes the Reel public immediately; SocMan only calls it when you
 * press Publish or the scheduled time arrives.
 */
export async function publishReel(accountId: string, filePath: string, caption: string) {
  const t = await freshToken(accountId);
  const auth = { Authorization: `Bearer ${t.access_token}` };

  // 1. Create a container for a resumable upload
  const create = await fetch(`${GRAPH}/${VERSION}/${t.user_id}/media`, {
    method: "POST",
    headers: { ...auth, "Content-Type": "application/json" },
    body: JSON.stringify({ media_type: "REELS", upload_type: "resumable", caption, share_to_feed: true }),
  });
  if (!create.ok) await apiError(create, "Instagram container");
  const { id: containerId } = (await create.json()) as { id: string };

  // 2. Upload the file bytes
  const size = (await fs.promises.stat(filePath)).size;
  const upload = await fetch(`https://rupload.facebook.com/ig-api-upload/${VERSION}/${containerId}`, {
    method: "POST",
    headers: { Authorization: `OAuth ${t.access_token}`, offset: "0", file_size: String(size) },
    body: fs.createReadStream(filePath) as unknown as BodyInit,
    // @ts-expect-error Node fetch needs this to stream a request body
    duplex: "half",
  });
  if (!upload.ok) await apiError(upload, "Instagram video upload");

  // 3. Wait for Instagram to process it (up to ~10 minutes)
  for (let i = 0; i < 60; i++) {
    const s = await fetch(`${GRAPH}/${VERSION}/${containerId}?fields=status_code,status`, { headers: auth });
    if (!s.ok) await apiError(s, "Instagram processing status");
    const { status_code, status } = (await s.json()) as { status_code: string; status?: string };
    if (status_code === "FINISHED") break;
    if (status_code === "ERROR" || status_code === "EXPIRED") throw new Error(`Instagram couldn't process the video: ${status ?? status_code}`);
    if (i === 59) throw new Error("Instagram is still processing the video after 10 minutes. Try publishing again later.");
    await sleep(10_000);
  }

  // 4. Publish
  const pub = await fetch(`${GRAPH}/${VERSION}/${t.user_id}/media_publish`, {
    method: "POST",
    headers: { ...auth, "Content-Type": "application/json" },
    body: JSON.stringify({ creation_id: containerId }),
  });
  if (!pub.ok) await apiError(pub, "Instagram publish");
  const { id: mediaId } = (await pub.json()) as { id: string };

  const link = await fetch(`${GRAPH}/${VERSION}/${mediaId}?fields=permalink`, { headers: auth });
  const permalink = link.ok ? ((await link.json()) as { permalink?: string }).permalink : undefined;
  return { externalId: mediaId, externalUrl: permalink ?? null };
}
