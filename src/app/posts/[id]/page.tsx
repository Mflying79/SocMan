import { notFound } from "next/navigation";
import Shell from "@/components/Shell";
import PostForm from "@/components/PostForm";
import PublishPanel, { type PublishRow } from "@/components/PublishPanel";
import { deletePost } from "@/app/actions";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { platformProblems } from "@/lib/publish";
import { toLocalInput } from "@/lib/format";

export default async function PostPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const user = await requireUser();
  const { id } = await params;
  const sp = await searchParams;
  const post = await db.post.findFirst({
    where: { id, userId: user.id },
    include: { targets: { include: { socialAccount: true }, orderBy: { updatedAt: "desc" } } },
  });
  if (!post) notFound();
  const accounts = await db.socialAccount.findMany({ where: { userId: user.id }, orderBy: [{ platform: "desc" }, { createdAt: "asc" }] });
  const rows: PublishRow[] = accounts.map((a) => {
    const t = post.targets.find((x) => x.socialAccountId === a.id);
    return {
      accountId: a.id,
      platform: a.platform as PublishRow["platform"],
      displayName: a.displayName,
      problems: t?.status === "published" ? [] : platformProblems(a.platform, post),
      target: t ? { id: t.id, status: t.status, privacy: t.privacy, error: t.error, externalUrl: t.externalUrl } : null,
    };
  });
  const doneMsg: Record<string, string> = {
    youtube: "Uploaded to YouTube as a non-public video.",
    instagram: "Published to Instagram.",
    x: "Posted to X.",
  };

  return (
    <Shell user={user}>
      <h1>{post.title}</h1>
      {sp.saved && <div className="alert ok">Saved.</div>}
      {sp.done && doneMsg[sp.done] && <div className="alert ok">{doneMsg[sp.done]}</div>}
      {sp.queued && <div className="alert ok">Queued. It publishes automatically at the publish time while SocMan is running.</div>}

      <div className="card">
        <h2>Publish</h2>
        <PublishPanel postId={post.id} rows={rows} scheduledLabel={post.scheduledAt && post.scheduledAt > new Date() ? post.scheduledAt.toLocaleString() : null} />
      </div>

      <PostForm
        defaultLead={user.reminderLeadMinutes}
        initial={{
          id: post.id,
          title: post.title,
          description: post.description,
          instagramCaption: post.instagramCaption,
          xText: post.xText,
          tags: post.tags,
          scheduledAt: toLocalInput(post.scheduledAt),
          remindMinutes: post.remindMinutes,
          mediaPath: post.mediaPath ?? "",
          mediaName: post.mediaName ?? "",
          mediaSize: post.mediaSize,
        }}
      />

      <form action={deletePost}>
        <input type="hidden" name="id" value={post.id} />
        <button className="btn danger">Delete post</button>
      </form>
    </Shell>
  );
}
