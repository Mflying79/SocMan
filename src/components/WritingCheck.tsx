"use client";

import type { GrammarMatch } from "@/lib/grammar";

const LABEL: Record<GrammarMatch["kind"], string> = { spelling: "Spelling", grammar: "Grammar", style: "Style" };

function Snippet({ text, m }: { text: string; m: GrammarMatch }) {
  if (m.length === 0) return null;
  const start = Math.max(0, m.offset - 25);
  const end = Math.min(text.length, m.offset + m.length + 25);
  return (
    <span className="snippet">
      {start > 0 && "…"}
      {text.slice(start, m.offset)}
      <mark>{text.slice(m.offset, m.offset + m.length)}</mark>
      {text.slice(m.offset + m.length, end)}
      {end < text.length && "…"}
    </span>
  );
}

export default function WritingCheck({
  text,
  matches,
  onApply,
  onIgnore,
}: {
  text: string;
  matches: GrammarMatch[];
  onApply: (m: GrammarMatch, replacement: string) => void;
  onIgnore: (word: string) => void;
}) {
  if (!matches.length) return null;
  return (
    <ul className="writing">
      {matches.map((m, i) => (
        <li key={`${m.offset}-${m.rule}-${i}`} className={`w-${m.kind}`}>
          <div><strong>{LABEL[m.kind]}:</strong> {m.message}</div>
          <Snippet text={text} m={m} />
          <div className="row" style={{ gap: 6, marginTop: 4 }}>
            {m.replacements.slice(0, 3).map((r) => (
              <button key={r} type="button" className="chip" onClick={() => onApply(m, r)}>
                {r === " " ? "single space" : r || "remove"}
              </button>
            ))}
            {m.kind === "spelling" && (
              <button type="button" className="chip ghost" onClick={() => onIgnore(text.slice(m.offset, m.offset + m.length))}>
                Add to dictionary
              </button>
            )}
          </div>
        </li>
      ))}
    </ul>
  );
}
