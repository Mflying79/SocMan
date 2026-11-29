import Shell from "@/components/Shell";
import { disconnectAccount } from "@/app/actions";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { googleConfigured, instagramConfigured, xConfigured } from "@/lib/env";

const ERRORS: Record<string, string> = {
  state: "The sign-in link expired. Try connecting again.",
  denied: "Google sign-in was cancelled.",
  failed: "Couldn't connect the account.",
};

export default async function AccountsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const user = await requireUser();
  const sp = await searchParams;
  const accounts = await db.socialAccount.findMany({ where: { userId: user.id }, orderBy: { createdAt: "asc" } });
  return (
    <Shell user={user}>
      <h1>Accounts</h1>
      {sp.connected && <div className="alert ok">{({ youtube: "YouTube", instagram: "Instagram", x: "X" } as Record<string, string>)[sp.connected] ?? "Account"} connected.</div>}
      {sp.error && <div className="alert error">{ERRORS[sp.error] ?? ERRORS.failed}{sp.detail ? ` ${sp.detail}` : ""}</div>}

      <div className="card">
        <h2>Connected</h2>
        {accounts.length === 0 ? <p className="muted">No accounts connected yet.</p> : (
          <table>
            <tbody>
              {accounts.map((a) => (
                <tr key={a.id}>
                  <td style={{ width: 48 }}>{a.avatarUrl && <img className="avatar" src={a.avatarUrl} alt="" />}</td>
                  <td><strong>{a.displayName}</strong><div className="muted">{a.platform}</div></td>
                  <td style={{ textAlign: "right" }}>
                    <form action={disconnectAccount}>
                      <input type="hidden" name="id" value={a.id} />
                      <button className="btn secondary">Disconnect</button>
                    </form>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <div className="grid">
        <div className="card">
          <h2>YouTube</h2>
          {googleConfigured() ? (
            <a className="btn" href="/api/oauth/youtube/start">Connect YouTube</a>
          ) : (
            <p className="muted">Add GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET to .env to enable this. The README explains how.</p>
          )}
        </div>
        <div className="card">
          <h2>Instagram</h2>
          {instagramConfigured() ? (
            <>
              <a className="btn" href="/api/oauth/instagram/start">Connect Instagram</a>
              <p className="muted" style={{ fontSize: 13 }}>Needs a Professional (Business or Creator) account.</p>
            </>
          ) : (
            <p className="muted">Add INSTAGRAM_APP_ID and INSTAGRAM_APP_SECRET to .env to enable this. The README explains how.</p>
          )}
        </div>
        <div className="card">
          <h2>X</h2>
          {xConfigured() ? (
            <a className="btn" href="/api/oauth/x/start">Connect X</a>
          ) : (
            <p className="muted">Add X_CLIENT_ID and X_CLIENT_SECRET to .env to enable this. The README explains how.</p>
          )}
        </div>
      </div>
    </Shell>
  );
}
