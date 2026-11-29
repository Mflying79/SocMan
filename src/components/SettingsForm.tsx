"use client";

import { useActionState } from "react";
import { saveSettings, type FormState } from "@/app/actions";
import { formatLead } from "@/lib/format";

export default function SettingsForm({
  lead,
  email,
  emailReady,
  ignoredWords,
}: {
  lead: number;
  email: boolean;
  emailReady: boolean;
  ignoredWords: string;
}) {
  const [state, action, pending] = useActionState<FormState, FormData>(saveSettings, undefined);
  const leads = Array.from(new Set([15, 30, 60, 120, 360, 1440, 2880, lead])).sort((a, b) => a - b);
  return (
    <form action={action} className="card">
      {state?.error && <div className="alert error">{state.error}</div>}
      <h2>Reminders</h2>
      <label htmlFor="reminderLeadMinutes">Default reminder time</label>
      <select id="reminderLeadMinutes" name="reminderLeadMinutes" defaultValue={String(lead)}>
        {leads.map((m) => <option key={m} value={m}>{formatLead(m)} before the post goes live</option>)}
      </select>
      <label className="check">
        <input type="checkbox" name="emailReminders" defaultChecked={email} disabled={!emailReady} /> Also email me reminders
      </label>
      {!emailReady && <p className="muted" style={{ fontSize: 13 }}>To enable email, add SMTP settings to .env (see .env.example) and restart.</p>}

      <h2 style={{ marginTop: 24 }}>Dictionary</h2>
      <p className="muted" style={{ marginTop: 0 }}>Words the spelling check should accept, one per line. Good for chess terms and names.</p>
      <textarea name="ignoredWords" defaultValue={ignoredWords} placeholder={"Ruy Lopez\nfianchetto\nen passant"} style={{ minHeight: 120 }} />

      <div className="row" style={{ marginTop: 18 }}>
        <button className="btn" disabled={pending}>Save settings</button>
      </div>
    </form>
  );
}
