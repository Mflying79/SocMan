import { describe, expect, it } from "vitest";
import { applyReplacement, builtinChecks, checkText, mergeMatches, parseIgnored, type GrammarMatch } from "@/lib/grammar";

const rules = (t: string) => builtinChecks(t).map((m) => m.rule);

describe("builtinChecks", () => {
  it("passes clean text", () => {
    expect(builtinChecks("Win in 10 moves. This trap is great!")).toEqual([]);
  });
  it("finds repeated words", () => {
    expect(rules("Win the the game.")).toContain("REPEATED_WORD");
  });
  it("finds double spaces and space before punctuation", () => {
    expect(rules("Win  fast , then relax.")).toEqual(expect.arrayContaining(["DOUBLE_SPACE", "SPACE_BEFORE_PUNCT"]));
  });
  it("finds lower-case sentence starts", () => {
    const m = builtinChecks("Great trap. this wins.").find((x) => x.rule === "SENTENCE_CAPITAL")!;
    expect(m.replacements).toEqual(["T"]);
  });
  it("allows an ellipsis but flags !!!", () => {
    expect(rules("Wait... What!!!")).toEqual(["REPEATED_PUNCT"]);
  });
  it("finds unbalanced brackets", () => {
    expect(rules("Trap (part 1 of 3.")).toContain("UNBALANCED_BRACKETS");
  });
});

describe("mergeMatches", () => {
  const spell = (offset: number, length: number): GrammarMatch => ({
    offset, length, message: "Possible spelling mistake", replacements: [], kind: "spelling", source: "languagetool", rule: "MORFOLOGIK",
  });
  it("drops spelling matches on ignored words and phrases", () => {
    const text = "The Ruy Lopez and Lolli attack";
    const out = mergeMatches(text, [spell(8, 5), spell(18, 5)], [], ["Ruy Lopez", "lolli"]);
    expect(out).toEqual([]);
  });
  it("keeps other spelling mistakes", () => {
    expect(mergeMatches("Teh trap", [spell(0, 3)], [], ["lolli"])).toHaveLength(1);
  });
});

describe("checkText", () => {
  it("maps LanguageTool matches", async () => {
    const fake = (async () =>
      new Response(JSON.stringify({
        matches: [{ message: "Did you mean is?", offset: 5, length: 3, replacements: [{ value: "is" }], rule: { id: "AGREEMENT", issueType: "grammatical" } }],
      }))) as unknown as typeof fetch;
    const r = await checkText("This are good.", { fetchImpl: fake });
    expect(r.serviceError).toBeUndefined();
    expect(r.matches).toEqual([expect.objectContaining({ offset: 5, length: 3, kind: "grammar", replacements: ["is"] })]);
  });
  it("falls back to built-in checks when the service is down", async () => {
    const down = (async () => { throw new Error("offline"); }) as unknown as typeof fetch;
    const r = await checkText("the the trap", { fetchImpl: down });
    expect(r.serviceError).toMatch(/basic checks/);
    expect(r.matches.map((m) => m.rule)).toContain("REPEATED_WORD");
  });
});

describe("helpers", () => {
  it("applies a replacement", () => {
    expect(applyReplacement("This are good", { offset: 5, length: 3 }, "is")).toBe("This is good");
  });
  it("parses ignored words", () => {
    expect(parseIgnored("Ruy Lopez\nfianchetto, ,en passant")).toEqual(["Ruy Lopez", "fianchetto", "en passant"]);
  });
});
