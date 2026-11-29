import "server-only";
import { db } from "./db";
import { appSecret } from "./env";
import { decryptJson, encryptJson } from "./crypto";

export async function saveAccount(input: {
  userId: string;
  platform: "youtube" | "instagram" | "x";
  externalId: string;
  displayName: string;
  avatarUrl?: string | null;
  tokens: unknown;
}) {
  const tokensEnc = encryptJson(input.tokens, appSecret());
  const data = { displayName: input.displayName, avatarUrl: input.avatarUrl ?? null, tokensEnc };
  return db.socialAccount.upsert({
    where: { userId_platform_externalId: { userId: input.userId, platform: input.platform, externalId: input.externalId } },
    create: { userId: input.userId, platform: input.platform, externalId: input.externalId, ...data },
    update: data,
  });
}

export async function readTokens<T>(accountId: string) {
  const account = await db.socialAccount.findUniqueOrThrow({ where: { id: accountId } });
  return { account, tokens: decryptJson<T>(account.tokensEnc, appSecret()) };
}

export async function writeTokens(accountId: string, tokens: unknown) {
  await db.socialAccount.update({ where: { id: accountId }, data: { tokensEnc: encryptJson(tokens, appSecret()) } });
}

/** Throws a readable error for a failed platform API call. */
export async function apiError(res: Response, what: string): Promise<never> {
  let detail = "";
  try {
    const body = await res.json();
    detail = body?.error?.message || body?.detail || body?.title || body?.error_description || body?.errors?.[0]?.message || JSON.stringify(body);
  } catch {
    detail = await res.text().catch(() => "");
  }
  throw new Error(`${what} failed (${res.status})${detail ? `: ${String(detail).slice(0, 300)}` : ""}`);
}

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
