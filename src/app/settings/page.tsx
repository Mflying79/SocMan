import Shell from "@/components/Shell";
import SettingsForm from "@/components/SettingsForm";
import BrowserAlerts from "@/components/BrowserAlerts";
import { sendTestReminder } from "@/app/actions";
import { requireUser } from "@/lib/auth";
import { emailConfigured } from "@/lib/mailer";

export default async function SettingsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const user = await requireUser();
  const sp = await searchParams;
  return (
    <Shell user={user}>
      <h1>Settings</h1>
      {sp.saved && <div className="alert ok">Settings saved.</div>}
      <SettingsForm lead={user.reminderLeadMinutes} email={user.emailReminders} emailReady={emailConfigured()} ignoredWords={user.ignoredWords} />
      <div className="card">
        <h2>Browser alerts</h2>
        <p className="muted" style={{ marginTop: 0 }}>Pop-up reminders on this computer while SocMan is open in a tab.</p>
        <div className="row">
          <BrowserAlerts />
          <form action={sendTestReminder}><button className="btn secondary">Send a test reminder</button></form>
        </div>
      </div>
    </Shell>
  );
}
