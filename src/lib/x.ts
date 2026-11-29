import "server-only";
import fs from "node:fs";
import path from "node:path";
import { appUrl } from "./env";
import { randomToken } from "./crypto";
import { apiError, readTokens, saveAccount, sleep, writeTokens } from "./accounts";
import { createHash } from "node:crypto";

// X API v2 with OAuth 2.0 (PKCE). https://docs.x.com/x-api
const API = "https://api.x.com/2";
export const X_SCOPES = ["tweet.read", "tweet.write", "users.read", "media.write", "offline.access"];

type XTokens = { access_token: string; refresh_token?: string; expires_at: number };

export function redirectUri() {
  return `${appUrl()}/api/oauth/x/callback`;
}

function basicAuth() {
  return "Basic " + Buffer.from(`${process.env.X_CLIENT_ID}:${process.env.X_CLIENT_SECRET}`).toString("base64");
}

export function newPkce() {
  const verifier = randomToken(48);
  const challenge = createHash("sha256").update(verifier).digest("base64url");
  return { verifier, challenge };
}

export function authUrl(state: string, challenge: string) {
  const u = new URL("https://x.com/i/oauth2/authorize");
  u.searchParams.set("response_type", "code");
  u.searchParams.set("client_id", process.env.X_CLIENT_ID!);
  u.searchParams.set("redirect_uri", redirectUri());
  u.searchParams.set("scope", X_SCOPES.join(" "));
  u.searchParams.set("state", state);
  u.searchParams.set("code_challenge", challenge);
  u.searchParams.set("code_challenge_method", "S256");
  return u.toString();
}

async function tokenRequest(params: Record<string, string>) {
  const res = await fetch(`${API}/oauth2/token`, {
    method: "POST",
    headers: { Authorization: basicAuth(), "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams(params),
  });
  if (!res.ok) await apiError(res, "X token request");
  const j = (await res.json()) as { access_token: string; refresh_token?: string; expires_in: number };
  return { access_token: j.access_token, refresh_token: j.refresh_token, expires_at: Date.now() + j.expires_in * 1000 } as XTokens;
}

export async function connectFromCode(userId: string, code: string, verifier: string) {
  const tokens = await tokenRequest({ grant_type: "authorization_code", code, redirect_uri: redirectUri(), code_verifier: verifier, client_id: process.env.X_CLIENT_ID! });
  const me = await fetch(`${API}/users/me?user.fields=profile_image_url`, { headers: { Authorization: `Bearer ${tokens.access_token}` } });
  if (!me.ok) await apiError(me, "X profile lookup");
  const { data } = (await me.json()) as { data: { id: string; username: string; profile_image_url?: string } };
  await saveAccount({ userId, platform: "x", externalId: data.id, displayName: `@${data.username}`, avatarUrl: data.profile_image_url, tokens });
}

/** Access tokens last 2 hours; refresh tokens rotate on every refresh. */
async function freshToken(accountId: string) {
  const { tokens } = await readTokens<XTokens>(accountId);
  if (tokens.expires_at - Date.now() > 5 * 60_000) return tokens.access_token;
  if (!tokens.refresh_token) throw new Error("X connection expired. Reconnect it on the Accounts page.");
  const next = await tokenRequest({ grant_type: "refresh_token", refresh_token: tokens.refresh_token, client_id: process.env.X_CLIENT_ID! });
  await writeTokens(accountId, { ...next, refresh_token: next.refresh_token ?? tokens.refresh_token });
  return next.access_token;
}

const MIME: Record<string, string> = { ".mp4": "video/mp4", ".mov": "video/quicktime", ".m4v": "video/mp4", ".webm": "video/webm" };
const CHUNK = 4 * 1024 * 1024;

/** Chunked video upload with the v2 media endpoints. Returns the media id. */
async function uploadVideo(token: string, filePath: string) {
  const auth = { Authorization: `Bearer ${token}` };
  const mime = MIME[path.extname(filePath).toLowerCase()];
  if (!mime) throw new Error("X accepts MP4 or MOV videos.");
  const size = (await fs.promises.stat(filePath)).size;

  const init = await fetch(`${API}/media/upload/initialize`, {
    method: "POST",
    headers: { ...auth, "Content-Type": "application/json" },
    body: JSON.stringify({ media_type: mime, total_bytes: size, media_category: "tweet_video" }),
  });
  if (!init.ok) await apiError(init, "X media upload start");
  const mediaId = ((await init.json()) as { data: { id: string } }).data.id;

  const fh = await fs.promises.open(filePath, "r");
  try {
    for (let offset = 0, segment = 0; offset < size; offset += CHUNK, segment++) {
      const buf = Buffer.alloc(Math.min(CHUNK, size - offset));
      await fh.read(buf, 0, buf.length, offset);
      const form = new FormData();
      form.append("segment_index", String(segment));
      form.append("media", new Blob([buf]), "chunk");
      const app = await fetch(`${API}/media/upload/${mediaId}/append`, { method: "POST", headers: auth, body: form });
      if (!app.ok) await apiError(app, `X media upload (part ${segment + 1})`);
    }
  } finally {
    await fh.close();
  }

  const fin = await fetch(`${API}/media/upload/${mediaId}/finalize`, { method: "POST", headers: auth });
  if (!fin.ok) await apiError(fin, "X media upload finish");
  let info = ((await fin.json()) as { data: { processing_info?: { state: string; check_after_secs?: number; error?: { message?: string } } } }).data.processing_info;
  for (let i = 0; info && info.state !== "succeeded"; i++) {
    if (info.state === "failed") throw new Error(`X couldn't process the video: ${info.error?.message ?? "unknown error"}`);
    if (i > 60) throw new Error("X is still processing the video. Try again later.");
    await sleep((info.check_after_secs ?? 5) * 1000);
    const st = await fetch(`${API}/media/upload?command=STATUS&media_id=${mediaId}`, { headers: auth });
    if (!st.ok) await apiError(st, "X media status");
    info = ((await st.json()) as { data: { processing_info?: typeof info } }).data.processing_info;
  }
  return mediaId;
}

/** Posts to X right away. X has no drafts in its API, so SocMan only calls this at publish time. */
export async function publishPost(accountId: string, text: string, filePath: string | null) {
  const token = await freshToken(accountId);
  const media = filePath ? { media_ids: [await uploadVideo(token, filePath)] } : undefined;
  const res = await fetch(`${API}/tweets`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ text, ...(media ? { media } : {}) }),
  });
  if (!res.ok) await apiError(res, "X post");
  const { data } = (await res.json()) as { data: { id: string } };
  const { account } = await readTokens<XTokens>(accountId);
  return { externalId: data.id, externalUrl: `https://x.com/${account.displayName.replace(/^@/, "")}/status/${data.id}` };
}

