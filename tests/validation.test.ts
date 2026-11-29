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

import { instagramCaption, validateInstagram, validateX, xText, xWeightedLength } from "@/lib/validation";

describe("Instagram rules", () => {
  it("builds a caption from title and description when empty", () => {
    expect(instagramCaption({ title: "Trap", description: "Learn it.", instagramCaption: "" })).toBe("Trap\n\nLearn it.");
    expect(instagramCaption({ title: "Trap", description: "x", instagramCaption: "Custom" })).toBe("Custom");
  });
  it("limits length, hashtags and mentions", () => {
    expect(hasErrors(validateInstagram("a".repeat(2201)))).toBe(true);
    expect(hasErrors(validateInstagram(Array.from({ length: 31 }, (_, i) => `#tag${i}`).join(" ")))).toBe(true);
    expect(hasErrors(validateInstagram(Array.from({ length: 30 }, (_, i) => `#tag${i}`).join(" ")))).toBe(false);
    expect(hasErrors(validateInstagram(Array.from({ length: 21 }, (_, i) => `@user${i}`).join(" ")))).toBe(true);
  });
});

describe("X rules", () => {
  it("falls back to the title", () => {
    expect(xText({ title: " Trap ", xText: "" })).toBe("Trap");
  });
  it("weights URLs and wide characters", () => {
    expect(xWeightedLength("hello")).toBe(5);
    expect(xWeightedLength("see https://example.com/a-very-long-path-that-is-long")).toBe(4 + 23);
    expect(xWeightedLength("♟")).toBe(2);
    expect(xWeightedLength("😀")).toBe(2);
  });
  it("rejects empty and over-long posts", () => {
    expect(hasErrors(validateX(""))).toBe(true);
    expect(hasErrors(validateX("a".repeat(280)))).toBe(false);
    expect(hasErrors(validateX("a".repeat(281)))).toBe(true);
  });
});
