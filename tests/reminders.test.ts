import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
vi.mock("@/lib/db", () => ({ db: {} }));
vi.mock("@/lib/mailer", () => ({ sendEmail: vi.fn() }));
import { reminderDue } from "@/lib/reminders";

const now = new Date("2026-12-01T10:00:00Z");
const at = (iso: string) => new Date(iso);
const post = (scheduledAt: Date | null, remindMinutes: number | null = null, lead = 60) => ({
  id: "p", title: "t", scheduledAt, remindMinutes, user: { reminderLeadMinutes: lead },
});

describe("reminderDue", () => {
  it("is due inside the lead window", () => {
    expect(reminderDue(post(at("2026-12-01T10:45:00Z")), now)).toBe(true);
  });
  it("is not due before the window", () => {
    expect(reminderDue(post(at("2026-12-01T11:30:00Z")), now)).toBe(false);
  });
  it("uses the post's own lead time", () => {
    expect(reminderDue(post(at("2026-12-02T09:00:00Z"), 1440), now)).toBe(true);
  });
  it("skips posts with reminders turned off", () => {
    expect(reminderDue(post(at("2026-12-01T10:05:00Z"), -1), now)).toBe(false);
  });
  it("skips past and unscheduled posts", () => {
    expect(reminderDue(post(at("2026-12-01T09:00:00Z")), now)).toBe(false);
    expect(reminderDue(post(null), now)).toBe(false);
  });
});
