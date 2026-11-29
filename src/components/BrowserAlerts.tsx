"use client";

import { useEffect, useState } from "react";

export default function BrowserAlerts() {
  const [perm, setPerm] = useState<string>("unknown");
  useEffect(() => setPerm("Notification" in window ? Notification.permission : "unsupported"), []);
  if (perm === "unsupported") return <p className="muted">This browser doesn't support notifications.</p>;
  if (perm === "granted") return <p className="muted">✓ Browser alerts are on while SocMan is open in a tab.</p>;
  if (perm === "denied") return <p className="muted">Browser alerts are blocked. Allow notifications for this site in your browser settings.</p>;
  return (
    <button type="button" className="btn secondary" onClick={async () => setPerm(await Notification.requestPermission())}>
      Turn on browser alerts
    </button>
  );
}
