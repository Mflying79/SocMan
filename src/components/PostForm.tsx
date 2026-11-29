"use client";

import { useActionState, useMemo, useState } from "react";
import { savePost, type FormState } from "@/app/actions";
import { validateYouTube, YOUTUBE_LIMITS, type Issue } from "@/lib/validation";

type Initial = {
  id?: string;
  title: string;
  description: string;
  tags: string;
  scheduledAt: string; // value for datetime-local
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

export default function PostForm({ initial }: { initial: Initial }) {
  const [state, formAction, pending] = useActionState<FormState, FormData>(savePost, undefined);
  const [title, setTitle] = useState(initial.title);
  const [description, setDescription] = useState(initial.description);
  const [tags, setTags] = useState(initial.tags);
  const [media, setMedia] = useState({ path: initial.mediaPath, name: initial.mediaName, size: initial.mediaSize });
  const [progress, setProgress] = useState<number | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const issues = useMemo(() => validateYouTube({ title, description, tags }), [title, description, tags]);
  const by = (f: Issue["field"]) => issues.filter((i) => i.field === f);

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

  return (
    <form action={formAction} className="card">
      {state?.error && <div className="alert error">{state.error}</div>}
      {initial.id && <input type="hidden" name="id" value={initial.id} />}
      <input type="hidden" name="mediaPath" value={media.path} />
      <input type="hidden" name="mediaName" value={media.name} />
      {media.size != null && <input type="hidden" name="mediaSize" value={media.size} />}

      <label htmlFor="title">Title <span className="counter">{title.trim().length}/{YOUTUBE_LIMITS.titleMax}</span></label>
      <input id="title" name="title" type="text" value={title} onChange={(e) => setTitle(e.target.value)} required />
      <Issues list={by("title")} />

      <label htmlFor="description">Description <span className="counter">{new TextEncoder().encode(description).length}/{YOUTUBE_LIMITS.descriptionMaxBytes} bytes</span></label>
      <textarea id="description" name="description" value={description} onChange={(e) => setDescription(e.target.value)} />
      <Issues list={by("description")} />

      <label htmlFor="tags">Tags <span className="muted" style={{ fontWeight: 400 }}>(comma separated)</span></label>
      <input id="tags" name="tags" type="text" value={tags} onChange={(e) => setTags(e.target.value)} placeholder="chess, chess tricks, opening traps" />
      <Issues list={by("tags")} />

      <label htmlFor="scheduledAt">Publish time <span className="muted" style={{ fontWeight: 400 }}>(optional, YouTube makes it public then)</span></label>
      <input id="scheduledAt" name="scheduledAt" type="datetime-local" defaultValue={initial.scheduledAt} />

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
