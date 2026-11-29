import { runReminders } from "./reminders";
import { runDuePublishing } from "./publish";

const g = globalThis as unknown as { socmanScheduler?: NodeJS.Timeout };

/** Every minute while the app runs: send due reminders and publish queued posts. */
export function startScheduler() {
  if (g.socmanScheduler) return;
  let busy = false;
  const tick = async () => {
    if (busy) return; // a long video upload can outlast a tick
    busy = true;
    try {
      await runReminders();
      await runDuePublishing();
    } catch (err) {
      console.error("[scheduler]", err);
    } finally {
      busy = false;
    }
  };
  g.socmanScheduler = setInterval(tick, 60_000);
  setTimeout(tick, 5_000);
}
