import Link from "next/link";
import Shell from "@/components/Shell";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";

export default async function Dashboard() {
  const user = await requireUser();
  const [accounts, posts, uploaded, failed, upcoming] = await Promise.all([
    db.socialAccount.count({ where: { userId: user.id } }),
    db.post.count({ where: { userId: user.id } }),
    db.postTarget.count({ where: { post: { userId: user.id }, status: "uploaded" } }),
    db.postTarget.count({ where: { post: { userId: user.id }, status: "failed" } }),
    db.post.findMany({
      where: { userId: user.id, scheduledAt: { gte: new Date() } },
      orderBy: { scheduledAt: "asc" },
      take: 5,
    }),
  ]);
  return (
    <Shell user={user}>
      <h1>Dashboard</h1>
      <div className="grid">
        <div className="card stat"><div className="n">{accounts}</div><div className="l">Connected accounts</div></div>
        <div className="card stat"><div className="n">{posts}</div><div className="l">Posts</div></div>
        <div className="card stat"><div className="n">{uploaded}</div><div className="l">Uploaded</div></div>
        <div className="card stat"><div className="n">{failed}</div><div className="l">Failed uploads</div></div>
      </div>
      <div className="card">
        <h2>Coming up</h2>
        {upcoming.length === 0 ? (
          <p className="muted">Nothing scheduled. <Link href="/posts/new">Plan a post</Link>.</p>
        ) : (
          <table>
            <tbody>
              {upcoming.map((p) => (
                <tr key={p.id}>
                  <td><Link href={`/posts/${p.id}`}>{p.title}</Link></td>
                  <td className="muted">{p.scheduledAt!.toLocaleString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      {accounts === 0 && (
        <div className="card">
          <h2>Get started</h2>
          <p>Connect your YouTube channel so posts can be uploaded as private videos.</p>
          <Link className="btn" href="/accounts">Connect an account</Link>
        </div>
      )}
    </Shell>
  );
}
