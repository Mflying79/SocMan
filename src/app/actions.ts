"use server";

import { z } from "zod";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { createSession, destroySession, hashPassword, requireUser, verifyPassword } from "@/lib/auth";
import { hasErrors, validateYouTube } from "@/lib/validation";
import { uploadPostTarget } from "@/lib/youtube";

export type FormState = { error?: string } | undefined;

const credentials = z.object({
  email: z.string().trim().toLowerCase().email("Enter a valid email."),
  password: z.string().min(8, "Password must be at least 8 characters."),
  name: z.string().trim().max(80).optional(),
});

export async function signUp(_: FormState, form: FormData): Promise<FormState> {
  const parsed = credentials.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { email, password, name } = parsed.data;
  if (await db.user.findUnique({ where: { email } })) return { error: "An account with that email already exists." };
  const user = await db.user.create({ data: { email, name: name || null, passwordHash: await hashPassword(password) } });
  await createSession(user.id);
  redirect("/");
}

export async function signIn(_: FormState, form: FormData): Promise<FormState> {
  const parsed = credentials.omit({ name: true }).safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: "Wrong email or password." };
  const user = await db.user.findUnique({ where: { email: parsed.data.email } });
  if (!user || !(await verifyPassword(parsed.data.password, user.passwordHash))) return { error: "Wrong email or password." };
  await createSession(user.id);
  redirect("/");
}

export async function signOut() {
  await destroySession();
  redirect("/login");
}

const postSchema = z.object({
  id: z.string().optional(),
  title: z.string().trim().min(1, "Title is required.").max(200),
  description: z.string().max(10000).default(""),
  tags: z.string().max(2000).default(""),
  scheduledAt: z.string().optional(),
  mediaPath: z.string().optional(),
  mediaName: z.string().optional(),
  mediaSize: z.coerce.number().int().optional(),
  remindMinutes: z.string().optional(),
});

export async function savePost(_: FormState, form: FormData): Promise<FormState> {
  const user = await requireUser();
  const parsed = postSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const d = parsed.data;
  const scheduledAt = d.scheduledAt ? new Date(d.scheduledAt) : null;
  if (scheduledAt && isNaN(scheduledAt.getTime())) return { error: "That schedule time isn't valid." };
  const remindMinutes = d.remindMinutes ? Number(d.remindMinutes) : null;
  if (remindMinutes != null && !Number.isInteger(remindMinutes)) return { error: "That reminder time isn't valid." };
  const data = {
    remindMinutes,
    title: d.title,
    description: d.description,
    tags: d.tags,
    scheduledAt,
    mediaPath: d.mediaPath || null,
    mediaName: d.mediaName || null,
    mediaSize: d.mediaSize ?? null,
  };
  let id = d.id;
  if (id) {
    const existing = await db.post.findFirst({ where: { id, userId: user.id } });
    if (!existing) return { error: "Post not found." };
    // A new time or lead means the reminder should go out again.
    const timingChanged =
      (existing.scheduledAt?.getTime() ?? null) !== (scheduledAt?.getTime() ?? null) || existing.remindMinutes !== remindMinutes;
    await db.post.update({ where: { id }, data: timingChanged ? { ...data, reminderSentAt: null } : data });
  } else {
    id = (await db.post.create({ data: { ...data, userId: user.id } })).id;
  }
  revalidatePath("/posts");
  redirect(`/posts/${id}?saved=1`);
}

export async function deletePost(form: FormData) {
  const user = await requireUser();
  await db.post.deleteMany({ where: { id: String(form.get("id")), userId: user.id } });
  revalidatePath("/posts");
  redirect("/posts");
}

export async function publishToYouTube(_: FormState, form: FormData): Promise<FormState> {
  const user = await requireUser();
  const postId = String(form.get("postId"));
  const accountId = String(form.get("accountId"));
  const privacy = form.get("privacy") === "unlisted" ? "unlisted" : "private";

  const post = await db.post.findFirst({ where: { id: postId, userId: user.id } });
  const account = await db.socialAccount.findFirst({ where: { id: accountId, userId: user.id, platform: "youtube" } });
  if (!post || !account) return { error: "Post or channel not found." };
  if (!post.mediaPath) return { error: "Attach a video before uploading to YouTube." };
  const issues = validateYouTube(post);
  if (hasErrors(issues)) return { error: issues.filter((i) => i.level === "error").map((i) => i.message).join(" ") };

  const target = await db.postTarget.upsert({
    where: { postId_socialAccountId: { postId, socialAccountId: accountId } },
    create: { postId, socialAccountId: accountId, privacy },
    update: { privacy, status: "pending", error: null },
  });
  try {
    await uploadPostTarget(target.id);
  } catch (err) {
    revalidatePath(`/posts/${postId}`);
    return { error: `Upload failed: ${err instanceof Error ? err.message : String(err)}` };
  }
  revalidatePath(`/posts/${postId}`);
  redirect(`/posts/${postId}?uploaded=1`);
}

export async function disconnectAccount(form: FormData) {
  const user = await requireUser();
  await db.socialAccount.deleteMany({ where: { id: String(form.get("id")), userId: user.id } });
  revalidatePath("/accounts");
}

export async function addIgnoredWord(word: string) {
  const user = await requireUser();
  const w = word.trim().slice(0, 100);
  if (!w) return;
  const list = user.ignoredWords.split("\n").map((x) => x.trim()).filter(Boolean);
  if (list.some((x) => x.toLowerCase() === w.toLowerCase())) return;
  await db.user.update({ where: { id: user.id }, data: { ignoredWords: [...list, w].join("\n") } });
}

const settingsSchema = z.object({
  reminderLeadMinutes: z.coerce.number().int().min(0).max(10080),
  emailReminders: z.string().optional(),
  ignoredWords: z.string().max(20000).default(""),
});

export async function saveSettings(_: FormState, form: FormData): Promise<FormState> {
  const user = await requireUser();
  const parsed = settingsSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  await db.user.update({
    where: { id: user.id },
    data: {
      reminderLeadMinutes: parsed.data.reminderLeadMinutes,
      emailReminders: parsed.data.emailReminders === "on",
      ignoredWords: parsed.data.ignoredWords.split(/[\n,]/).map((w) => w.trim()).filter(Boolean).join("\n"),
    },
  });
  revalidatePath("/settings");
  redirect("/settings?saved=1");
}

export async function sendTestReminder() {
  const user = await requireUser();
  await db.notification.create({
    data: { userId: user.id, kind: "reminder", title: "Test reminder", body: "Reminders are working. Real ones arrive before each scheduled post." },
  });
  revalidatePath("/", "layout");
}

export async function markAllRead() {
  const user = await requireUser();
  await db.notification.updateMany({ where: { userId: user.id, readAt: null }, data: { readAt: new Date() } });
  revalidatePath("/", "layout");
}
