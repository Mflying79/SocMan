import Link from "next/link";
import Shell from "@/components/Shell";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const pad = (n: number) => String(n).padStart(2, "0");
const ymd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

function parseMonth(m: string | undefined) {
  const now = new Date();
  const match = m?.match(/^(\d{4})-(\d{2})$/);
  if (!match) return new Date(now.getFullYear(), now.getMonth(), 1);
  return new Date(Number(match[1]), Number(match[2]) - 1, 1);
}

function statusOf(targets: { status: string }[]) {
  if (targets.some((t) => t.status === "failed")) return "failed";
  if (targets.some((t) => t.status === "uploaded")) return "uploaded";
  return "pending";
}

export default async function CalendarPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const user = await requireUser();
  const { m } = await searchParams;
  const month = parseMonth(m);
  // Grid starts on the Monday on or before the 1st and runs six weeks.
  const start = new Date(month);
  start.setDate(1 - ((month.getDay() + 6) % 7));
  const end = new Date(start);
  end.setDate(start.getDate() + 42);

  const [posts, drafts] = await Promise.all([
    db.post.findMany({
      where: { userId: user.id, scheduledAt: { gte: start, lt: end } },
      orderBy: { scheduledAt: "asc" },
      include: { targets: true },
    }),
    db.post.findMany({ where: { userId: user.id, scheduledAt: null }, orderBy: { updatedAt: "desc" }, take: 20 }),
  ]);
  const byDay = new Map<string, typeof posts>();
  for (const p of posts) {
    const k = ymd(p.scheduledAt!);
    byDay.set(k, [...(byDay.get(k) ?? []), p]);
  }
  const prev = new Date(month.getFullYear(), month.getMonth() - 1, 1);
  const next = new Date(month.getFullYear(), month.getMonth() + 1, 1);
  const key = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
  const today = ymd(new Date());
  const days = Array.from({ length: 42 }, (_, i) => { const d = new Date(start); d.setDate(start.getDate() + i); return d; });

  return (
    <Shell user={user}>
      <div className="row between">
        <h1>{month.toLocaleString(undefined, { month: "long", year: "numeric" })}</h1>
        <div className="row">
          <Link className="btn secondary" href={`/calendar?m=${key(prev)}`}>‹ Prev</Link>
          <Link className="btn secondary" href="/calendar">Today</Link>
          <Link className="btn secondary" href={`/calendar?m=${key(next)}`}>Next ›</Link>
        </div>
      </div>
      <div className="cal">
        {WEEKDAYS.map((w) => <div key={w} className="cal-head">{w}</div>)}
        {days.map((d) => {
          const k = ymd(d);
          const items = byDay.get(k) ?? [];
          return (
            <div key={k} className={`cal-day${d.getMonth() !== month.getMonth() ? " other" : ""}${k === today ? " today" : ""}`}>
              <div className="row between">
                <span className="cal-num">{d.getDate()}</span>
                <Link className="cal-add" href={`/posts/new?date=${k}`} title="Plan a post on this day">+</Link>
              </div>
              {items.map((p) => (
                <Link key={p.id} href={`/posts/${p.id}`} className={`cal-item ${statusOf(p.targets)}`}>
                  <span className="cal-time">{p.scheduledAt!.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" })}</span> {p.title}
                </Link>
              ))}
            </div>
          );
        })}
      </div>
      <div className="row muted" style={{ fontSize: 13, gap: 16, margin: "10px 0 20px" }}>
        <span><i className="dot pending" /> Not uploaded yet</span>
        <span><i className="dot uploaded" /> Uploaded</span>
        <span><i className="dot failed" /> Upload failed</span>
      </div>
      <div className="card">
        <h2>Unscheduled drafts</h2>
        {drafts.length === 0 ? <p className="muted">None. Every post has a publish time.</p> : (
          <ul style={{ margin: 0, paddingLeft: 18 }}>
            {drafts.map((p) => <li key={p.id}><Link href={`/posts/${p.id}`}>{p.title}</Link></li>)}
          </ul>
        )}
      </div>
    </Shell>
  );
}
