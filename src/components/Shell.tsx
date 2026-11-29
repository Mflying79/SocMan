import Link from "next/link";
import { signOut } from "@/app/actions";

export default function Shell({ user, children }: { user: { email: string; name: string | null }; children: React.ReactNode }) {
  return (
    <div className="shell">
      <nav className="side">
        <div className="brand">SocMan</div>
        <Link href="/">Dashboard</Link>
        <Link href="/posts">Posts</Link>
        <Link href="/accounts">Accounts</Link>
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
