import { describe, expect, it } from "vitest";
import { hasErrors, parseTags, validateYouTube } from "@/lib/validation";

const ok = { title: "3 Chess Traps That Win in 10 Moves", description: "Learn these traps.", tags: "chess, chess tricks" };

describe("validateYouTube", () => {
  it("accepts a normal post", () => {
    expect(validateYouTube(ok)).toEqual([]);
  });
  it("requires a title", () => {
    expect(hasErrors(validateYouTube({ ...ok, title: "  " }))).toBe(true);
  });
  it("rejects titles over 100 characters", () => {
    const issues = validateYouTube({ ...ok, title: "a".repeat(101) });
    expect(issues.some((i) => i.field === "title" && i.level === "error")).toBe(true);
  });
  it("warns on long titles that still fit", () => {
    const issues = validateYouTube({ ...ok, title: "a".repeat(80) });
    expect(issues).toEqual([expect.objectContaining({ field: "title", level: "warning" })]);
  });
  it("rejects angle brackets", () => {
    expect(hasErrors(validateYouTube({ ...ok, description: "use <b>" }))).toBe(true);
  });
  it("counts description in bytes", () => {
    const emoji = "♟".repeat(1700); // 3 bytes each = 5100 bytes
    expect(hasErrors(validateYouTube({ ...ok, description: emoji }))).toBe(true);
  });
  it("limits total tag length", () => {
    const tags = Array.from({ length: 60 }, (_, i) => `chess tag ${i}`).join(",");
    expect(hasErrors(validateYouTube({ ...ok, tags }))).toBe(true);
  });
});

describe("parseTags", () => {
  it("splits and trims", () => {
    expect(parseTags(" chess, ,tricks ,")).toEqual(["chess", "tricks"]);
  });
});
