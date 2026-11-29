// Grammar and spelling checks for titles and descriptions.
//
// Uses LanguageTool (https://languagetool.org) when reachable, which catches
// grammar, spelling and style problems. A few built-in checks always run, so
// the app still catches common mistakes offline.

export type GrammarMatch = {
  offset: number;
  length: number;
  message: string;
  replacements: string[];
  kind: "spelling" | "grammar" | "style";
  source: "languagetool" | "builtin";
  rule: string;
};

export type CheckResult = { matches: GrammarMatch[]; serviceError?: string };

export function languageToolUrl() {
  return (process.env.LANGUAGETOOL_URL || "https://api.languagetool.org/v2").replace(/\/$/, "");
}

/** Parses the ignored-words setting: one word or phrase per line or comma. */
export function parseIgnored(raw: string): string[] {
  return raw
    .split(/[\n,]/)
    .map((w) => w.trim())
    .filter(Boolean);
}

/** Checks that run without any network. */
export function builtinChecks(text: string): GrammarMatch[] {
  const out: GrammarMatch[] = [];
  const add = (offset: number, length: number, message: string, replacements: string[], rule: string, kind: GrammarMatch["kind"] = "grammar") =>
    out.push({ offset, length, message, replacements, kind, source: "builtin", rule });

  // Repeated word: "the the"
  for (const m of text.matchAll(/\b(\w+)(\s+)(\1)\b/gi)) {
    add(m.index!, m[0].length, `"${m[1]}" is repeated.`, [m[1]], "REPEATED_WORD");
  }
  // Two or more spaces between words
  for (const m of text.matchAll(/(?<=\S)  +(?=\S)/g)) {
    add(m.index!, m[0].length, "Extra spaces.", [" "], "DOUBLE_SPACE", "style");
  }
  // Space before punctuation: "win ,"
  for (const m of text.matchAll(/ +([,.!?;:])(?=\s|$)/g)) {
    add(m.index!, m[0].length, "Remove the space before punctuation.", [m[1]], "SPACE_BEFORE_PUNCT", "style");
  }
  // Lower-case letter starting a sentence
  for (const m of text.matchAll(/(?:^|[.!?]\s+)([a-z])/g)) {
    const at = m.index! + m[0].length - 1;
    add(at, 1, "Start the sentence with a capital letter.", [m[1].toUpperCase()], "SENTENCE_CAPITAL");
  }
  // Repeated punctuation like "!!!" or ",,"
  for (const m of text.matchAll(/([!?,.])\1{2,}|,,/g)) {
    if (m[0] === "...") continue;
    add(m.index!, m[0].length, "Repeated punctuation.", [m[0][0]], "REPEATED_PUNCT", "style");
  }
  // Unbalanced brackets
  const opens = (text.match(/\(/g) || []).length;
  const closes = (text.match(/\)/g) || []).length;
  if (opens !== closes) add(0, 0, "Brackets ( ) aren't balanced.", [], "UNBALANCED_BRACKETS");
  return out;
}

type LTMatch = {
  message: string;
  offset: number;
  length: number;
  replacements: { value: string }[];
  rule: { id: string; issueType?: string; category?: { id: string } };
};

function kindOf(m: LTMatch): GrammarMatch["kind"] {
  if (m.rule.issueType === "misspelling" || m.rule.category?.id === "TYPOS") return "spelling";
  if (m.rule.issueType === "style" || m.rule.issueType === "typographical" || m.rule.issueType === "whitespace") return "style";
  return "grammar";
}

export function fromLanguageTool(matches: LTMatch[]): GrammarMatch[] {
  return matches.map((m) => ({
    offset: m.offset,
    length: m.length,
    message: m.message,
    replacements: m.replacements.slice(0, 5).map((r) => r.value),
    kind: kindOf(m),
    source: "languagetool" as const,
    rule: m.rule.id,
  }));
}

/** Drops matches on ignored words and duplicates that overlap a LanguageTool match. */
export function mergeMatches(text: string, lt: GrammarMatch[], builtin: GrammarMatch[], ignored: string[]): GrammarMatch[] {
  const ignoredLower = new Set(ignored.map((w) => w.toLowerCase()));
  const isIgnored = (m: GrammarMatch) => {
    if (m.length === 0) return false;
    const word = text.slice(m.offset, m.offset + m.length).toLowerCase();
    if (ignoredLower.has(word)) return true;
    // A phrase like "Ruy Lopez" covers a match on "Lopez" inside it.
    for (const phrase of ignoredLower) {
      if (!phrase.includes(" ")) continue;
      let i = text.toLowerCase().indexOf(phrase);
      while (i !== -1) {
        if (m.offset >= i && m.offset + m.length <= i + phrase.length) return true;
        i = text.toLowerCase().indexOf(phrase, i + 1);
      }
    }
    return false;
  };
  const overlaps = (a: GrammarMatch, b: GrammarMatch) => a.offset < b.offset + b.length && b.offset < a.offset + a.length;
  const kept = lt.filter((m) => !(m.kind === "spelling" && isIgnored(m)));
  for (const b of builtin) {
    if (b.length > 0 && kept.some((k) => overlaps(k, b))) continue;
    kept.push(b);
  }
  return kept.sort((a, b) => a.offset - b.offset);
}

export async function checkText(
  text: string,
  opts: { language?: string; ignored?: string[]; fetchImpl?: typeof fetch } = {},
): Promise<CheckResult> {
  const builtin = builtinChecks(text);
  if (!text.trim()) return { matches: [] };
  const f = opts.fetchImpl ?? fetch;
  try {
    const body = new URLSearchParams({ text, language: opts.language || "en-US", enabledOnly: "false" });
    const res = await f(`${languageToolUrl()}/check`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" },
      body,
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) throw new Error(`LanguageTool returned ${res.status}`);
    const json = (await res.json()) as { matches: LTMatch[] };
    return { matches: mergeMatches(text, fromLanguageTool(json.matches), builtin, opts.ignored ?? []) };
  } catch (err) {
    return {
      matches: mergeMatches(text, [], builtin, opts.ignored ?? []),
      serviceError: `Full grammar check unavailable (${err instanceof Error ? err.message : "network error"}); showing basic checks only.`,
    };
  }
}

/** Applies a replacement to text at a match's position. */
export function applyReplacement(text: string, m: Pick<GrammarMatch, "offset" | "length">, replacement: string) {
  return text.slice(0, m.offset) + replacement + text.slice(m.offset + m.length);
}
