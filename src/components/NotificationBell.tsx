"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

type Item = { id: string; title: string; body: string; postId: string | null; createdAt: string };
const SEEN_KEY = "socman:lastNotified";

function lastSeen(): number {
  try { return Number(localStorage.getItem(SEEN_KEY) || 0); } catch { return 0; }
}
function setLastSeen(v: number) {
  try { localStorage.setItem(SEEN_KEY, String(v)); } catch { /* storage blocked */ }
}

/** Unread count in the sidebar. Polls every minute and shows a browser notification for new reminders. */
export default function NotificationBell({ initialUnread }: { initialUnread: number }) {
  const [unread, setUnread] = useState(initialUnread);
  // The server count wins after actions like "Mark all as read" re-render the page.
  useEffect(() => setUnread(initialUnread), [initialUnread]);

  useEffect(() => {
    let stop = false;
    async function poll() {
      try {
        const res = await fetch("/api/notifications", { cache: "no-store" });
        if (!res.ok || stop) return;
        const data = (await res.json()) as { unread: number; items: Item[] };
        setUnread(data.unread);
        const seen = lastSeen();
        const fresh = data.items.filter((i) => new Date(i.createdAt).getTime() > seen);
        if (fresh.length) {
          setLastSeen(Math.max(...fresh.map((i) => new Date(i.createdAt).getTime())));
          // Skip the very first load so old reminders don't pop up again.
          if (seen > 0 && "Notification" in window && Notification.permission === "granted") {
            for (const i of fresh.slice(0, 3)) {
              const n = new Notification(i.title, { body: i.body, tag: i.id });
              n.onclick = () => { window.focus(); location.href = i.postId ? `/posts/${i.postId}` : "/notifications"; };
            }
          }
        } else if (seen === 0) {
          setLastSeen(Date.now());
        }
      } catch { /* offline; try again next tick */ }
    }
    poll();
    const t = setInterval(poll, 60_000);
    return () => { stop = true; clearInterval(t); };
  }, []);

  return (
    <Link href="/notifications">
      Notifications {unread > 0 && <span className="count">{unread}</span>}
    </Link>
  );
}
