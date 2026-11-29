import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const tokens: Record<string, unknown> = {};
vi.mock("@/lib/accounts", async () => ({
  readTokens: vi.fn(async (id: string) => ({ account: { id, displayName: "@chesstricks" }, tokens: tokens[id] })),
  writeTokens: vi.fn(async (id: string, t: unknown) => { tokens[id] = t; }),
  saveAccount: vi.fn(),
  sleep: vi.fn(async () => {}),
  apiError: async (res: Response, what: string) => { throw new Error(`${what} failed (${res.status})`); },
}));

import { publishReel } from "@/lib/instagram";
import { publishPost } from "@/lib/x";

type Call = { url: string; method: string; headers: Record<string, string>; body: unknown };
let calls: Call[] = [];
function mockFetch(route: (c: Call) => unknown) {
  vi.stubGlobal("fetch", vi.fn(async (input: string | URL, init: RequestInit = {}) => {
    const c: Call = { url: String(input), method: init.method ?? "GET", headers: (init.headers ?? {}) as Record<string, string>, body: init.body };
    calls.push(c);
    const out = route(c);
    if (out instanceof Response) return out;
    return new Response(JSON.stringify(out), { status: 200 });
  }));
}

let video: string;
beforeEach(() => {
  calls = [];
  video = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "socman-")), "clip.mp4");
  fs.writeFileSync(video, Buffer.alloc(5 * 1024 * 1024, 1)); // 5 MB -> 2 X chunks
});
afterEach(() => vi.unstubAllGlobals());

describe("Instagram publishReel", () => {
  it("creates a container, uploads, waits, publishes", async () => {
    tokens.ig = { access_token: "IGT", expires_at: Date.now() + 30 * 86400_000, user_id: "17841" };
    let polls = 0;
    mockFetch((c) => {
      if (c.url.endsWith("/17841/media")) return { id: "C1" };
      if (c.url.includes("rupload.facebook.com")) return { success: true };
      if (c.url.includes("/C1?fields=status_code")) return { status_code: ++polls < 2 ? "IN_PROGRESS" : "FINISHED" };
      if (c.url.endsWith("/17841/media_publish")) return { id: "M1" };
      if (c.url.includes("/M1?fields=permalink")) return { permalink: "https://www.instagram.com/reel/abc/" };
      return new Response("unexpected", { status: 500 });
    });
    const r = await publishReel("ig", video, "Fried Liver in 60 seconds #chess");
    expect(r).toEqual({ externalId: "M1", externalUrl: "https://www.instagram.com/reel/abc/" });
    const create = JSON.parse(String(calls[0].body));
    expect(create).toMatchObject({ media_type: "REELS", upload_type: "resumable", caption: "Fried Liver in 60 seconds #chess" });
    expect(calls[1].headers).toMatchObject({ Authorization: "OAuth IGT", offset: "0", file_size: String(5 * 1024 * 1024) });
    expect(polls).toBe(2);
  });

  it("stops when Instagram reports a processing error", async () => {
    tokens.ig = { access_token: "IGT", expires_at: Date.now() + 30 * 86400_000, user_id: "17841" };
    mockFetch((c) => {
      if (c.url.endsWith("/media")) return { id: "C1" };
      if (c.url.includes("rupload")) return {};
      if (c.url.includes("status_code")) return { status_code: "ERROR", status: "Video too short" };
      return {};
    });
    await expect(publishReel("ig", video, "x")).rejects.toThrow(/Video too short/);
    expect(calls.some((c) => c.url.includes("media_publish"))).toBe(false);
  });

  it("refreshes a token close to expiry", async () => {
    tokens.ig = { access_token: "OLD", expires_at: Date.now() + 2 * 86400_000, user_id: "17841" };
    mockFetch((c) => {
      if (c.url.includes("refresh_access_token")) return { access_token: "NEW", expires_in: 5184000 };
      if (c.url.endsWith("/media")) return { id: "C1" };
      if (c.url.includes("rupload")) return {};
      if (c.url.includes("status_code")) return { status_code: "FINISHED" };
      if (c.url.endsWith("media_publish")) return { id: "M1" };
      return {};
    });
    await publishReel("ig", video, "x");
    expect((tokens.ig as { access_token: string }).access_token).toBe("NEW");
    expect(calls[1].headers).toMatchObject({ Authorization: "Bearer NEW" });
  });
});

describe("X publishPost", () => {
  it("uploads video in chunks, waits for processing, then posts", async () => {
    tokens.x = { access_token: "XT", refresh_token: "R", expires_at: Date.now() + 3600_000 };
    let status = 0;
    mockFetch((c) => {
      if (c.url.endsWith("/media/upload/initialize")) return { data: { id: "MID" } };
      if (c.url.endsWith("/media/upload/MID/append")) return {};
      if (c.url.endsWith("/media/upload/MID/finalize")) return { data: { processing_info: { state: "pending", check_after_secs: 1 } } };
      if (c.url.includes("command=STATUS")) return { data: { processing_info: { state: ++status < 2 ? "in_progress" : "succeeded" } } };
      if (c.url.endsWith("/tweets")) return { data: { id: "T1" } };
      return new Response("unexpected", { status: 500 });
    });
    const r = await publishPost("x", "New chess trap video", video);
    expect(r).toEqual({ externalId: "T1", externalUrl: "https://x.com/chesstricks/status/T1" });
    expect(calls.filter((c) => c.url.endsWith("/append"))).toHaveLength(2);
    expect(JSON.parse(String(calls[0].body))).toMatchObject({ media_type: "video/mp4", total_bytes: 5 * 1024 * 1024, media_category: "tweet_video" });
    expect(JSON.parse(String(calls.at(-1)!.body))).toEqual({ text: "New chess trap video", media: { media_ids: ["MID"] } });
  });

  it("posts text only without a video", async () => {
    tokens.x = { access_token: "XT", refresh_token: "R", expires_at: Date.now() + 3600_000 };
    mockFetch(() => ({ data: { id: "T2" } }));
    await publishPost("x", "Just text", null);
    expect(calls).toHaveLength(1);
    expect(JSON.parse(String(calls[0].body))).toEqual({ text: "Just text" });
  });

  it("refreshes an expired access token and keeps the rotated refresh token", async () => {
    tokens.x = { access_token: "OLD", refresh_token: "R1", expires_at: Date.now() - 1000 };
    mockFetch((c) => {
      if (c.url.endsWith("/oauth2/token")) return { access_token: "NEW", refresh_token: "R2", expires_in: 7200 };
      return { data: { id: "T3" } };
    });
    await publishPost("x", "hi", null);
    expect(tokens.x).toMatchObject({ access_token: "NEW", refresh_token: "R2" });
    expect(calls[1].headers).toMatchObject({ Authorization: "Bearer NEW" });
  });
});
