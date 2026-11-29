import Link from "next/link";
import { signOut } from "@/app/actions";
import { db } from "@/lib/db";
import NotificationBell from "./NotificationBell";

export default async function Shell({ user, children }: { user: { id: string; email: string; name: string | null }; children: React.ReactNode }) {
  const unread = await db.notification.count({ where: { userId: user.id, readAt: null } });
  return (
    <div className="shell">
      <nav className="side">
        <div className="brand">SocMan</div>
        <Link href="/">Dashboard</Link>
        <Link href="/calendar">Calendar</Link>
        <Link href="/posts">Posts</Link>
        <Link href="/accounts">Accounts</Link>
        <NotificationBell initialUnread={unread} />
        <Link href="/settings">Settings</Link>
        <div className="spacer" />
        <div className="who">{user.name || user.email}</div>
        <form action={signOut}>
          <button className="btn secondary" type="submit">Sign out</button>
        </form>
      </nav>
      <main>{children}</main>
    </div>
  );
}
