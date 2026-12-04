import { type FormEvent, useEffect, useState } from "react";
import type { SupportClient } from "./client";
import { ATTACHMENT_ACCEPT, errorMessage, formatRelative, pillClass } from "./format";
import { ArrowLeftIcon, PaperclipIcon, StarIcon } from "./icons";
import { AttachmentChips } from "./ReportView";
import type { RequestDetail } from "./types";
import { useAttachmentUpload } from "./useAttachmentUpload";

export function ThreadView({
  client,
  detail,
  runAuthed,
  onBack,
  onReload,
}: {
  client: SupportClient;
  detail: RequestDetail;
  runAuthed: <T>(fn: (token: string) => Promise<T>) => Promise<T>;
  onBack: () => void;
  onReload: () => Promise<void>;
}) {
  const [reply, setReply] = useState("");
  const [sending, setSending] = useState(false);
  const [acting, setActing] = useState(false);
  const [score, setScore] = useState(detail.rating?.score ?? 0);
  const [comment, setComment] = useState(detail.rating?.comment ?? "");
  const [ratingSaved, setRatingSaved] = useState(Boolean(detail.rating));
  const [error, setError] = useState("");

  const {
    attachments,
    uploading,
    uploadError,
    fileInputRef,
    uploadFiles,
    removeAttachment,
    clearAttachments,
    clearError: clearUploadError,
  } = useAttachmentUpload((file) => runAuthed((tok) => client.uploadAttachment(file, tok)));

  useEffect(() => {
    setScore(detail.rating?.score ?? 0);
    setComment(detail.rating?.comment ?? "");
    setRatingSaved(Boolean(detail.rating));
  }, [detail.number, detail.rating]);

  async function sendReply(e: FormEvent) {
    e.preventDefault();
    if (!reply.trim() || sending || uploading) return;
    setError("");
    clearUploadError();
    setSending(true);
    try {
      await runAuthed((tok) =>
        client.sendMessage(
          detail.number,
          {
            body: reply.trim(),
            attachment_ids: attachments.length > 0 ? attachments.map((a) => a.id) : undefined,
          },
          tok,
        ),
      );
      setReply("");
      clearAttachments();
      await onReload();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSending(false);
    }
  }

  async function handleStateAction(fn: (tok: string) => Promise<void>) {
    setError("");
    setActing(true);
    try {
      await runAuthed(fn);
      await onReload();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setActing(false);
    }
  }

  async function submitRating(nextScore: number) {
    setScore(nextScore);
    setError("");
    try {
      await runAuthed((tok) => client.rateRequest(detail.number, nextScore, comment, tok));
      setRatingSaved(true);
      await onReload();
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  async function downloadAttachment(aid: string) {
    try {
      const url = await runAuthed((tok) => client.attachmentDownloadUrl(detail.number, aid, tok));
      window.open(url, "_blank", "noopener,noreferrer");
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  const canRate = detail.state === "solved" || detail.state === "closed";
  const displayError = error || uploadError;

  return (
    <div className="dsw-stack">
      <button type="button" className="dsw-back" onClick={onBack}>
        <ArrowLeftIcon size={14} />
        All requests
      </button>

      <div className="dsw-thread-head">
        <div className="dsw-req-top">
          <span className="dsw-req-num">#{detail.number}</span>
          <span className={pillClass(detail.state)}>{detail.state_label}</span>
        </div>
        <h3>{detail.subject}</h3>
      </div>

      <div className="dsw-msgs">
        {detail.messages.map((m) => (
          <div key={m.id} className={`dsw-msg${m.from === "support" ? " dsw-msg--support" : ""}`}>
            <div className="dsw-msg-head">
              <strong>{m.from === "you" ? "You" : m.author_name || "Support"}</strong>
              <span>{formatRelative(m.created_at)}</span>
            </div>
            <div className="dsw-msg-body">{m.body}</div>
            {m.attachments.length > 0 && (
              <div className="dsw-msg-files">
                {m.attachments.map((a) => (
                  <button
                    key={a.id}
                    type="button"
                    className="dsw-msg-file"
                    onClick={() => void downloadAttachment(a.id)}
                  >
                    <PaperclipIcon size={12} />
                    {a.filename}
                  </button>
                ))}
              </div>
            )}
          </div>
        ))}
      </div>

      {detail.can_reply && (
        <form className="dsw-stack" onSubmit={(e) => void sendReply(e)}>
          <textarea
            className="dsw-textarea"
            style={{ minHeight: 74 }}
            placeholder="Write a reply…"
            value={reply}
            onChange={(e) => setReply(e.target.value)}
          />
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept={ATTACHMENT_ACCEPT}
            style={{ display: "none" }}
            onChange={(e) => {
              if (e.target.files) {
                setError("");
                void uploadFiles(e.target.files);
              }
            }}
          />
          <AttachmentChips items={attachments} onRemove={removeAttachment} />
          <div className="dsw-actions" style={{ justifyContent: "space-between" }}>
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
              <button
                type="button"
                className="dsw-attach-btn"
                disabled={uploading}
                onClick={() => fileInputRef.current?.click()}
              >
                <PaperclipIcon size={13} />
                {uploading ? "Uploading…" : "Attach"}
              </button>
              {detail.can_solve && (
                <button
                  type="button"
                  className="dsw-btn dsw-btn--sm"
                  disabled={acting}
                  onClick={() => void handleStateAction((tok) => client.solveRequest(detail.number, tok))}
                >
                  Mark as solved
                </button>
              )}
            </div>
            <button
              type="submit"
              className="dsw-btn dsw-btn--primary dsw-btn--sm"
              disabled={sending || uploading || !reply.trim()}
            >
              {sending ? "Sending…" : "Reply"}
            </button>
          </div>
        </form>
      )}

      {!detail.can_reply && detail.can_reopen && (
        <div className="dsw-actions" style={{ justifyContent: "flex-start" }}>
          <button
            type="button"
            className="dsw-btn dsw-btn--sm"
            disabled={acting}
            onClick={() => void handleStateAction((tok) => client.reopenRequest(detail.number, tok))}
          >
            Reopen request
          </button>
        </div>
      )}

      {canRate && (
        <div className="dsw-rate-box">
          <div className="dsw-label">How was our support?</div>
          <div className="dsw-stars" role="group" aria-label="Rate support from 1 to 5 stars">
            {[1, 2, 3, 4, 5].map((n) => (
              <button
                key={n}
                type="button"
                className={`dsw-star${n <= score ? " dsw-star--on" : ""}`}
                aria-label={`Rate ${n} star${n === 1 ? "" : "s"}`}
                aria-pressed={n === score}
                onClick={() => void submitRating(n)}
              >
                <StarIcon size={18} filled={n <= score} />
              </button>
            ))}
          </div>
          {score > 0 && (
            <div className="dsw-actions" style={{ justifyContent: "space-between" }}>
              <input
                className="dsw-input"
                placeholder="Optional feedback…"
                value={comment}
                onChange={(e) => {
                  setComment(e.target.value);
                  setRatingSaved(false);
                }}
              />
              <button
                type="button"
                className="dsw-btn dsw-btn--sm"
                onClick={() => void submitRating(score)}
              >
                {ratingSaved ? "Saved" : "Save"}
              </button>
            </div>
          )}
        </div>
      )}

      {displayError && (
        <div className="dsw-error" role="alert">
          {displayError}
        </div>
      )}
    </div>
  );
}
