import Link from "next/link";
import Shell from "@/components/Shell";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";

export default async function PostsPage() {
  const user = await requireUser();
  const posts = await db.post.findMany({
    where: { userId: user.id },
    orderBy: { updatedAt: "desc" },
    include: { targets: { include: { socialAccount: true } } },
  });
  return (
    <Shell user={user}>
      <div className="row between"><h1>Posts</h1><Link className="btn" href="/posts/new">New post</Link></div>
      <div className="card">
        {posts.length === 0 ? (
          <p className="muted">No posts yet. Start with your next chess video.</p>
        ) : (
          <table>
            <thead><tr><th>Title</th><th>Video</th><th>Publish time</th><th>Status</th></tr></thead>
            <tbody>
              {posts.map((p) => (
                <tr key={p.id}>
                  <td><Link href={`/posts/${p.id}`}>{p.title}</Link></td>
                  <td className="muted">{p.mediaName ?? "None"}</td>
                  <td className="muted">{p.scheduledAt ? p.scheduledAt.toLocaleString() : "Not set"}</td>
                  <td>
                    {p.targets.length === 0 ? <span className="badge">Draft</span> :
                      p.targets.map((t) => <span key={t.id} className={`badge ${t.status}`}>{t.socialAccount.platform}: {t.status}</span>)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </Shell>
  );
}
