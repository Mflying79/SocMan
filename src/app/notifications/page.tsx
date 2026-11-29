import Link from "next/link";
import Shell from "@/components/Shell";
import { markAllRead } from "@/app/actions";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";

export default async function NotificationsPage() {
  const user = await requireUser();
  const items = await db.notification.findMany({ where: { userId: user.id }, orderBy: { createdAt: "desc" }, take: 100 });
  const unread = items.filter((i) => !i.readAt).length;
  return (
    <Shell user={user}>
      <div className="row between">
        <h1>Notifications</h1>
        {unread > 0 && <form action={markAllRead}><button className="btn secondary">Mark all as read</button></form>}
      </div>
      <div className="card">
        {items.length === 0 ? <p className="muted">No notifications yet. Reminders show up here before scheduled posts.</p> : (
          <table>
            <tbody>
              {items.map((n) => (
                <tr key={n.id} style={{ opacity: n.readAt ? 0.6 : 1 }}>
                  <td>
                    <strong>{n.postId ? <Link href={`/posts/${n.postId}`}>{n.title}</Link> : n.title}</strong>
                    {!n.readAt && <span className="badge pending" style={{ marginLeft: 8 }}>new</span>}
                    <div className="muted">{n.body}</div>
                  </td>
                  <td className="muted" style={{ whiteSpace: "nowrap" }}>{n.createdAt.toLocaleString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </Shell>
  );
}
