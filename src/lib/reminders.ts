import "server-only";
import { db } from "./db";
import { appUrl } from "./env";
import { formatLead } from "./format";
import { sendEmail } from "./mailer";

type DuePost = {
  id: string;
  title: string;
  scheduledAt: Date | null;
  remindMinutes: number | null;
  user: { reminderLeadMinutes: number };
};

/** Pure check: is this post's reminder due at `now`? */
export function reminderDue(post: DuePost, now: Date) {
  if (!post.scheduledAt || post.scheduledAt <= now) return false;
  const lead = post.remindMinutes ?? post.user.reminderLeadMinutes;
  if (lead < 0) return false;
  return post.scheduledAt.getTime() - lead * 60_000 <= now.getTime();
}

function untilText(at: Date, now: Date) {
  const min = Math.max(1, Math.round((at.getTime() - now.getTime()) / 60_000));
  if (min < 60) return `${min} minute${min === 1 ? "" : "s"}`;
  if (min < 1440) return formatLead(Math.round(min / 60) * 60);
  return formatLead(Math.round(min / 1440) * 1440);
}

/** Sends every reminder that is due. Safe to run repeatedly or concurrently. */
export async function runReminders(now = new Date()) {
  const candidates = await db.post.findMany({
    where: {
      scheduledAt: { gt: now },
      reminderSentAt: null,
      OR: [{ remindMinutes: null }, { remindMinutes: { gte: 0 } }],
    },
    include: { user: true, targets: { include: { socialAccount: true } } },
  });
  let sent = 0;
  for (const post of candidates) {
    if (!reminderDue(post, now)) continue;
    // Claim the reminder so a second scheduler tick can't send it twice.
    const claimed = await db.post.updateMany({ where: { id: post.id, reminderSentAt: null }, data: { reminderSentAt: now } });
    if (claimed.count === 0) continue;

    const when = post.scheduledAt!.toLocaleString();
    const ready = post.targets.filter((t) => t.status === "uploaded" || t.status === "queued");
    const status = ready.length
      ? `Ready on ${ready.map((t) => `${t.socialAccount.displayName} (${t.status === "queued" ? "publishes automatically" : "uploaded, YouTube publishes it"})`).join(", ")} at ${when}.` +
        (post.targets.some((t) => t.status === "failed") ? " One upload failed; check the post." : "")
      : `It isn't uploaded or queued on any account yet. Set it up before ${when}.`;
    const title = `"${post.title}" goes live in ${untilText(post.scheduledAt!, now)}`;
    await db.notification.create({ data: { userId: post.userId, postId: post.id, kind: "reminder", title, body: status } });
    if (post.user.emailReminders) {
      try {
        await sendEmail(post.user.email, `SocMan reminder: ${title}`, `${status}\n\nOpen the post: ${appUrl()}/posts/${post.id}`);
      } catch (err) {
        console.error("[reminders] email failed", err);
      }
    }
    sent++;
  }
  return sent;
}
