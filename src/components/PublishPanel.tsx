"use client";

import { useActionState } from "react";
import { publishToYouTube, type FormState } from "@/app/actions";

export default function PublishPanel({
  postId,
  channels,
  disabledReason,
}: {
  postId: string;
  channels: { id: string; displayName: string }[];
  disabledReason?: string;
}) {
  const [state, action, pending] = useActionState<FormState, FormData>(publishToYouTube, undefined);
  return (
    <form action={action}>
      {state?.error && <div className="alert error">{state.error}</div>}
      <input type="hidden" name="postId" value={postId} />
      <div className="row">
        <select name="accountId" style={{ width: "auto" }} disabled={!channels.length}>
          {channels.map((c) => <option key={c.id} value={c.id}>{c.displayName}</option>)}
        </select>
        <select name="privacy" style={{ width: "auto" }}>
          <option value="private">Private</option>
          <option value="unlisted">Unlisted</option>
        </select>
        <button className="btn" disabled={pending || !!disabledReason || !channels.length}>
          {pending ? "Uploading to YouTube…" : "Upload to YouTube"}
        </button>
      </div>
      {disabledReason && <p className="muted">{disabledReason}</p>}
      {pending && <p className="muted">Keep this page open. Large videos can take a few minutes.</p>}
    </form>
  );
}
