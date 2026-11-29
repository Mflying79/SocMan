"use client";

import { useActionState, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { addIgnoredWord, savePost, type FormState } from "@/app/actions";
import {
  INSTAGRAM_LIMITS,
  instagramCaption,
  validateInstagram,
  validateX,
  validateYouTube,
  X_LIMITS,
  xText as deriveXText,
  xWeightedLength,
  YOUTUBE_LIMITS,
  type Issue,
} from "@/lib/validation";
import { applyReplacement, type GrammarMatch } from "@/lib/grammar";
import WritingCheck from "./WritingCheck";
import { formatLead } from "@/lib/format";

const FIELDS = ["title", "description", "instagramCaption", "xText"] as const;
type Field = (typeof FIELDS)[number];
type Texts = Record<Field, string>;
type Checked = Record<Field, GrammarMatch[]> & { serviceError?: string };

type Initial = Texts & {
  id?: string;
  tags: string;
  scheduledAt: string; // value for datetime-local
  remindMinutes: number | null;
  mediaPath: string;
  mediaName: string;
  mediaSize: number | null;
};

function Issues({ list }: { list: Issue[] }) {
  if (!list.length) return null;
  return (
    <ul className="issues">
      {list.map((i, n) => (
        <li key={n} className={i.level}>{i.level === "error" ? "✕ " : "⚠ "}{i.message}</li>
      ))}
    </ul>
  );
}

const empty = (): Checked => ({ title: [], description: [], instagramCaption: [], xText: [] });

export default function PostForm({ initial, defaultLead }: { initial: Initial; defaultLead: number }) {
  const [state, formAction, pending] = useActionState<FormState, FormData>(savePost, undefined);
  const [texts, setTexts] = useState<Texts>({
    title: initial.title,
    description: initial.description,
    instagramCaption: initial.instagramCaption,
    xText: initial.xText,
  });
  const set = (f: Field, v: string | ((old: string) => string)) =>
    setTexts((t) => ({ ...t, [f]: typeof v === "function" ? v(t[f]) : v }));
  const [tags, setTags] = useState(initial.tags);
  const [media, setMedia] = useState({ path: initial.mediaPath, name: initial.mediaName, size: initial.mediaSize });
  const [progress, setProgress] = useState<number | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [showPlatforms, setShowPlatforms] = useState(Boolean(initial.instagramCaption || initial.xText));

  const [checked, setChecked] = useState<Checked | null>(null);
  const [checking, setChecking] = useState(false);
  const seq = useRef(0);

  const runCheck = useCallback(async (t: Texts) => {
    const mine = ++seq.current;
    setChecking(true);
    try {
      const res = await fetch("/api/check", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(t) });
      if (!res.ok) throw new Error(`Check failed (${res.status})`);
      const json = (await res.json()) as Checked;
      if (mine === seq.current) setChecked(json);
    } catch (e) {
      if (mine === seq.current) setChecked({ ...empty(), serviceError: e instanceof Error ? e.message : "Check failed" });
    } finally {
      if (mine === seq.current) setChecking(false);
    }
  }, []);

  // Re-check two seconds after typing stops.
  useEffect(() => {
    if (FIELDS.every((f) => !texts[f].trim())) return setChecked(null);
    const t = setTimeout(() => runCheck(texts), 2000);
    return () => clearTimeout(t);
  }, [texts, runCheck]);

  function apply(field: Field, m: GrammarMatch, r: string) {
    set(field, (v) => applyReplacement(v, m, r));
    // Other suggestions' positions are now stale; they come back on the next check.
    setChecked((c) => (c ? { ...c, [field]: [] } : c));
  }

  async function ignore(word: string) {
    await addIgnoredWord(word);
    runCheck(texts);
  }

  const writingCount = checked ? FIELDS.reduce((n, f) => n + checked[f].length, 0) : 0;

  const ytIssues = useMemo(() => validateYouTube({ ...texts, tags }), [texts, tags]);
  const by = (f: Issue["field"]) => ytIssues.filter((i) => i.field === f);
  const igCaption = instagramCaption(texts);
  const igIssues = useMemo(() => validateInstagram(igCaption), [igCaption]);
  const xPost = deriveXText(texts);
  const xIssues = useMemo(() => validateX(xPost), [xPost]);

  function upload(file: File) {
    setUploadError(null);
    setProgress(0);
    const xhr = new XMLHttpRequest();
    xhr.open("POST", `/api/media?name=${encodeURIComponent(file.name)}`);
    xhr.upload.onprogress = (e) => e.lengthComputable && setProgress(Math.round((e.loaded / e.total) * 100));
    xhr.onload = () => {
      setProgress(null);
      if (xhr.status !== 200) return setUploadError(JSON.parse(xhr.responseText || "{}").error || "Upload failed");
      const res = JSON.parse(xhr.responseText);
      setMedia({ path: res.fileName, name: file.name, size: file.size });
    };
    xhr.onerror = () => { setProgress(null); setUploadError("Upload failed"); };
    xhr.send(file);
  }

  const check = (f: Field) =>
    checked && <WritingCheck text={texts[f]} matches={checked[f]} onApply={(m, r) => apply(f, m, r)} onIgnore={ignore} />;

  return (
    <form action={formAction} className="card">
      {state?.error && <div className="alert error">{state.error}</div>}
      {initial.id && <input type="hidden" name="id" value={initial.id} />}
      <input type="hidden" name="mediaPath" value={media.path} />
      <input type="hidden" name="mediaName" value={media.name} />
      {media.size != null && <input type="hidden" name="mediaSize" value={media.size} />}

      <label htmlFor="title">Title <span className="counter">{texts.title.trim().length}/{YOUTUBE_LIMITS.titleMax}</span></label>
      <input id="title" name="title" type="text" value={texts.title} onChange={(e) => set("title", e.target.value)} required />
      <Issues list={by("title")} />
      {check("title")}

      <label htmlFor="description">Description <span className="counter">{new TextEncoder().encode(texts.description).length}/{YOUTUBE_LIMITS.descriptionMaxBytes} bytes</span></label>
      <textarea id="description" name="description" value={texts.description} onChange={(e) => set("description", e.target.value)} />
      <Issues list={by("description")} />
      {check("description")}

      <label htmlFor="tags">Tags <span className="muted" style={{ fontWeight: 400 }}>(comma separated, YouTube only)</span></label>
      <input id="tags" name="tags" type="text" value={tags} onChange={(e) => setTags(e.target.value)} placeholder="chess, chess tricks, opening traps" />
      <Issues list={by("tags")} />

      <div className="platforms">
        <button type="button" className="chip ghost" onClick={() => setShowPlatforms((v) => !v)}>
          {showPlatforms ? "▾" : "▸"} Instagram and X text
        </button>
        {!showPlatforms && (igIssues.length > 0 || xIssues.length > 0) && <span className="issues"><span className="error"> Needs attention</span></span>}
        {showPlatforms && (
          <>
            <label htmlFor="instagramCaption">Instagram caption <span className="counter">{igCaption.length}/{INSTAGRAM_LIMITS.captionMax}</span></label>
            <textarea id="instagramCaption" name="instagramCaption" value={texts.instagramCaption} onChange={(e) => set("instagramCaption", e.target.value)}
              placeholder={`Leave empty to use the title and description:\n\n${igCaption.slice(0, 300)}`} style={{ minHeight: 110 }} />
            <Issues list={igIssues} />
            {check("instagramCaption")}

            <label htmlFor="xText">X post <span className="counter">{xWeightedLength(xPost)}/{X_LIMITS.textMax}</span></label>
            <textarea id="xText" name="xText" value={texts.xText} onChange={(e) => set("xText", e.target.value)}
              placeholder={`Leave empty to use the title: ${xPost}`} style={{ minHeight: 80 }} />
            <Issues list={xIssues} />
            {check("xText")}
          </>
        )}
        {!showPlatforms && (
          <>
            <input type="hidden" name="instagramCaption" value={texts.instagramCaption} />
            <input type="hidden" name="xText" value={texts.xText} />
          </>
        )}
      </div>

      <div className="row writing-status">
        <span className="muted">
          {checking ? "Checking spelling and grammar…" :
            !checked ? "Spelling and grammar are checked as you type." :
            writingCount === 0 ? "✓ No spelling or grammar issues found." :
            `${writingCount} writing suggestion${writingCount === 1 ? "" : "s"}.`}
        </span>
        <button type="button" className="chip ghost" onClick={() => runCheck(texts)} disabled={checking}>Check now</button>
      </div>
      {checked?.serviceError && <p className="muted" style={{ fontSize: 13 }}>{checked.serviceError}</p>}

      <label htmlFor="scheduledAt">Publish time <span className="muted" style={{ fontWeight: 400 }}>(optional)</span></label>
      <input id="scheduledAt" name="scheduledAt" type="datetime-local" defaultValue={initial.scheduledAt} />

      <label htmlFor="remindMinutes">Reminder</label>
      <select id="remindMinutes" name="remindMinutes" defaultValue={initial.remindMinutes == null ? "" : String(initial.remindMinutes)}>
        <option value="">Default ({formatLead(defaultLead)} before)</option>
        {[15, 30, 60, 120, 360, 1440, 2880].map((m) => <option key={m} value={m}>{formatLead(m)} before</option>)}
        <option value="-1">No reminder</option>
      </select>

      <label htmlFor="video">Video</label>
      {media.path ? (
        <div className="row">
          <span>{media.name}{media.size ? ` (${(media.size / 1024 / 1024).toFixed(1)} MB)` : ""}</span>
          <button type="button" className="btn secondary" onClick={() => setMedia({ path: "", name: "", size: null })}>Remove</button>
        </div>
      ) : (
        <input id="video" type="file" accept="video/*" onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} />
      )}
      {progress != null && <p className="muted">Uploading to SocMan… {progress}%</p>}
      {uploadError && <p className="issues"><span className="error">{uploadError}</span></p>}

      <div className="row" style={{ marginTop: 20 }}>
        <button className="btn" disabled={pending || progress != null}>{initial.id ? "Save changes" : "Save draft"}</button>
      </div>
    </form>
  );
}
