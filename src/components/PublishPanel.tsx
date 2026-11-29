"use client";

import { useActionState, useState } from "react";
import { publishNow, queueTarget, unqueueTarget, type FormState } from "@/app/actions";

export type PublishRow = {
  accountId: string;
  platform: "youtube" | "instagram" | "x";
  displayName: string;
  problems: string[];
  target: { id: string; status: string; privacy: string; error: string | null; externalUrl: string | null } | null;
};

const NAME = { youtube: "YouTube", instagram: "Instagram", x: "X" } as const;
const STATUS: Record<string, string> = {
  pending: "Not sent",
  queued: "Queued",
  uploading: "Working…",
  uploaded: "Uploaded",
  published: "Published",
  failed: "Failed",
};

function Row({ postId, row, scheduledLabel }: { postId: string; row: PublishRow; scheduledLabel: string | null }) {
  const [nowState, nowAction, nowPending] = useActionState<FormState, FormData>(publishNow, undefined);
  const [qState, qAction, qPending] = useActionState<FormState, FormData>(queueTarget, undefined);
  const [confirming, setConfirming] = useState(false);
  const t = row.target;
  const busy = nowPending || qPending || t?.status === "uploading";
  const blocked = row.problems.length > 0;
  const linkLabel = row.platform === "youtube" ? "Open in YouTube Studio" : `View on ${NAME[row.platform]}`;

  return (
    <div className="platform-row">
      <div className="who">
        <strong>{row.displayName}</strong> <span className="muted">· {NAME[row.platform]}</span>
        <div>
          {t && <span className={`badge ${t.status}`}>{STATUS[t.status] ?? t.status}{t.status === "uploaded" ? ` (${t.privacy})` : ""}</span>}
          {t?.status === "queued" && scheduledLabel && <span className="muted"> publishes {scheduledLabel}</span>}
          {t?.status === "queued" && !scheduledLabel && <span className="issues"><span className="error"> No publish time set, so it won&apos;t go out.</span></span>}
          {t?.externalUrl && <> <a href={t.externalUrl} target="_blank" rel="noreferrer">{linkLabel}</a></>}
        </div>
        {t?.status === "failed" && t.error && <div className="issues"><span className="error">{t.error}</span></div>}
        {blocked && <div className="issues"><span className="error">{row.problems.join(" ")}</span></div>}
        {(nowState?.error || qState?.error) && <div className="issues"><span className="error">{nowState?.error || qState?.error}</span></div>}
        {nowPending && <div className="muted">Keep this page open. Videos can take a few minutes.</div>}
      </div>

      {row.platform === "youtube" ? (
        <form action={nowAction} className="row">
          <input type="hidden" name="postId" value={postId} />
          <input type="hidden" name="accountId" value={row.accountId} />
          <select name="privacy" style={{ width: "auto" }} defaultValue={t?.privacy === "unlisted" ? "unlisted" : "private"}>
            <option value="private">Private</option>
            <option value="unlisted">Unlisted</option>
          </select>
          <button className="btn" disabled={busy || blocked}>{nowPending ? "Uploading…" : t?.status === "uploaded" ? "Upload again" : "Upload"}</button>
        </form>
      ) : t?.status === "published" ? null : (
        <div className="row">
          {t?.status === "queued" ? (
            <form action={unqueueTarget}>
              <input type="hidden" name="targetId" value={t.id} />
              <button className="btn secondary">Cancel queue</button>
            </form>
          ) : (
            <form action={qAction}>
              <input type="hidden" name="postId" value={postId} />
              <input type="hidden" name="accountId" value={row.accountId} />
              <button className="btn secondary" disabled={busy || blocked || !scheduledLabel} title={scheduledLabel ? "" : "Set a publish time first"}>
                Publish at scheduled time
              </button>
            </form>
          )}
          {confirming ? (
            <form action={nowAction} className="row">
              <input type="hidden" name="postId" value={postId} />
              <input type="hidden" name="accountId" value={row.accountId} />
              <button className="btn danger" disabled={busy || blocked}>{nowPending ? "Publishing…" : "Yes, publish publicly now"}</button>
              <button type="button" className="btn secondary" onClick={() => setConfirming(false)} disabled={nowPending}>Cancel</button>
            </form>
          ) : (
            <button type="button" className="btn" disabled={busy || blocked} onClick={() => setConfirming(true)}>Publish now</button>
          )}
        </div>
      )}
    </div>
  );
}

export default function PublishPanel({ postId, rows, scheduledLabel }: { postId: string; rows: PublishRow[]; scheduledLabel: string | null }) {
  if (!rows.length) return <p className="muted">Connect an account on the Accounts page to publish this post.</p>;
  return (
    <div>
      <p className="muted" style={{ marginTop: 0, fontSize: 13 }}>
        YouTube uploads stay private or unlisted. Instagram and X have no drafts, so posts there go public when published.
      </p>
      {rows.map((r) => <Row key={r.accountId} postId={postId} row={r} scheduledLabel={scheduledLabel} />)}
    </div>
  );
}
