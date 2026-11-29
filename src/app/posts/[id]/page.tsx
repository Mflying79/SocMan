import { notFound } from "next/navigation";
import Shell from "@/components/Shell";
import PostForm from "@/components/PostForm";
import PublishPanel from "@/components/PublishPanel";
import { deletePost } from "@/app/actions";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { hasErrors, validateYouTube } from "@/lib/validation";

function toLocalInput(d: Date | null) {
  if (!d) return "";
  const off = d.getTimezoneOffset() * 60000;
  return new Date(d.getTime() - off).toISOString().slice(0, 16);
}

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
  const channels = await db.socialAccount.findMany({ where: { userId: user.id, platform: "youtube" } });

  let disabledReason: string | undefined;
  if (!channels.length) disabledReason = "Connect a YouTube channel on the Accounts page first.";
  else if (!post.mediaPath) disabledReason = "Attach a video and save before uploading.";
  else if (hasErrors(validateYouTube(post))) disabledReason = "Fix the errors in the title, description or tags first.";

  return (
    <Shell user={user}>
      <h1>{post.title}</h1>
      {sp.saved && <div className="alert ok">Saved.</div>}
      {sp.uploaded && <div className="alert ok">Uploaded to YouTube as a non-public video.</div>}

      <div className="card">
        <h2>Publish</h2>
        <PublishPanel postId={post.id} channels={channels.map((c) => ({ id: c.id, displayName: c.displayName }))} disabledReason={disabledReason} />
        {post.targets.length > 0 && (
          <table style={{ marginTop: 14 }}>
            <thead><tr><th>Account</th><th>Status</th><th>Visibility</th><th>Link</th></tr></thead>
            <tbody>
              {post.targets.map((t) => (
                <tr key={t.id}>
                  <td>{t.socialAccount.displayName}</td>
                  <td><span className={`badge ${t.status}`}>{t.status}</span>{t.error && <div className="issues"><span className="error">{t.error}</span></div>}</td>
                  <td>{t.privacy}{post.scheduledAt && t.status === "uploaded" ? `, goes public ${post.scheduledAt.toLocaleString()}` : ""}</td>
                  <td>{t.externalUrl ? <a href={t.externalUrl} target="_blank" rel="noreferrer">Open in YouTube Studio</a> : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <PostForm
        initial={{
          id: post.id,
          title: post.title,
          description: post.description,
          tags: post.tags,
          scheduledAt: toLocalInput(post.scheduledAt),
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
