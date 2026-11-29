import { runReminders } from "./reminders";

const g = globalThis as unknown as { socmanScheduler?: NodeJS.Timeout };

/** Checks for due reminders every minute while the app is running. */
export function startScheduler() {
  if (g.socmanScheduler) return;
  const tick = () => runReminders().catch((err) => console.error("[scheduler]", err));
  g.socmanScheduler = setInterval(tick, 60_000);
  setTimeout(tick, 5_000);
}
