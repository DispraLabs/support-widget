import { type ChangeEvent, type ClipboardEvent, type FormEvent, useEffect, useMemo, useRef, useState } from "react";
import type { SupportClient } from "./client";
import {
  appendContext,
  ATTACHMENT_ACCEPT,
  DEFAULT_IMPACT_OPTIONS,
  errorMessage,
  formatReplyWindow,
  pickInitialTopic,
} from "./format";
import { CheckCircleIcon, CloseIcon, DocIcon, PaperclipIcon } from "./icons";
import type { CreatedRequest, DocSuggestion, PortalField, PortalInfo, SupportAttachment } from "./types";
import { useAttachmentUpload } from "./useAttachmentUpload";

export function AttachmentChips({
  items,
  onRemove,
}: {
  items: SupportAttachment[];
  onRemove: (id: string) => void;
}) {
  if (items.length === 0) return null;
  return (
    <div className="dsw-chips">
      {items.map((a) => (
        <span key={a.id} className="dsw-chip" title={a.filename}>
          <span>{a.filename}</span>
          <button type="button" aria-label={`Remove ${a.filename}`} onClick={() => onRemove(a.id)}>
            <CloseIcon size={12} />
          </button>
        </span>
      ))}
    </div>
  );
}

function CustomFormField({
  field,
  value,
  onChange,
}: {
  field: PortalField;
  value: string;
  onChange: (next: string) => void;
}) {
  const id = `dsw-field-${field.key}`;
  const label = (
    <label className="dsw-label" htmlFor={id}>
      {field.label}
      {!field.required && <span className="dsw-opt"> (optional)</span>}
    </label>
  );
  if (field.type === "select" && field.options && field.options.length > 0) {
    return (
      <div className="dsw-field">
        {label}
        <select
          id={id}
          className="dsw-select"
          value={value}
          required={field.required}
          onChange={(e) => onChange(e.target.value)}
        >
          <option value="">Select…</option>
          {field.options.map((opt) => (
            <option key={opt} value={opt}>
              {opt}
            </option>
          ))}
        </select>
      </div>
    );
  }
  return (
    <div className="dsw-field">
      {label}
      <input
        id={id}
        className="dsw-input"
        value={value}
        required={field.required}
        onChange={(e) => onChange(e.target.value)}
      />
    </div>
  );
}

export interface ReportViewProps {
  client: SupportClient;
  portal: PortalInfo | null;
  portalUrl?: string;
  defaultTopic?: string;
  user?: { email: string; name?: string };
  contextEntries: Array<[string, string]>;
  contextNote: string;
  runAuthed: <T>(fn: (token?: string) => Promise<T>) => Promise<T>;
  onSubmitted: (created: CreatedRequest) => void;
  onViewRequest: (created: CreatedRequest) => void;
}

export function ReportView({
  client,
  portal,
  portalUrl,
  defaultTopic,
  user,
  contextEntries,
  contextNote,
  runAuthed,
  onSubmitted,
  onViewRequest,
}: ReportViewProps) {
  const forms = portal?.forms ?? [];
  const impacts = portal?.impact_options?.length ? portal.impact_options : DEFAULT_IMPACT_OPTIONS;
  const needsManualIdentity = portal?.access_mode === "open" && !user?.email;

  const [email, setEmail] = useState(user?.email ?? "");
  const [name, setName] = useState(user?.name ?? "");
  const [subject, setSubject] = useState("");
  const [description, setDescription] = useState("");
  const [impact, setImpact] = useState("minor");
  const [topic, setTopic] = useState(() => pickInitialTopic(forms, defaultTopic));
  const topicInitializedRef = useRef(forms.length > 0);
  const [fields, setFields] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [showContext, setShowContext] = useState(false);
  const [suggestions, setSuggestions] = useState<DocSuggestion[]>([]);
  const [created, setCreated] = useState<CreatedRequest | null>(null);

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
    if (forms.length > 0 && !topicInitializedRef.current) {
      topicInitializedRef.current = true;
      setTopic(pickInitialTopic(forms, defaultTopic));
    }
  }, [forms, defaultTopic]);

  useEffect(() => {
    const q = subject.trim();
    if (q.length < 3 || !portal) {
      setSuggestions([]);
      return;
    }
    const ctrl = new AbortController();
    const timer = window.setTimeout(() => {
      client
        .suggest(q, ctrl.signal)
        .then((hits) => setSuggestions(hits))
        .catch(() => {});
    }, 280);
    return () => {
      ctrl.abort();
      window.clearTimeout(timer);
    };
  }, [client, portal, subject]);

  const activeForm = useMemo(() => forms.find((f) => f.topic === topic), [forms, topic]);
  const formFields = activeForm?.fields ?? [];

  function handlePaste(e: ClipboardEvent<HTMLTextAreaElement>) {
    const files = Array.from(e.clipboardData?.files ?? []);
    if (files.length > 0) {
      e.preventDefault();
      setError("");
      void uploadFiles(files);
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (submitting || uploading) return;
    if (!subject.trim() || !description.trim()) {
      setError("Please add a subject and describe what happened.");
      return;
    }
    setError("");
    clearUploadError();
    setSubmitting(true);
    try {
      const fullBody = appendContext(description, contextEntries);
      const customFields: Record<string, string> = {};
      for (const f of formFields) {
        const val = (fields[f.key] ?? "").trim();
        if (val) customFields[f.key] = val;
      }
      const reqBody = {
        email: needsManualIdentity ? email.trim() : user?.email,
        name: needsManualIdentity ? name.trim() : user?.name,
        topic: topic || "",
        impact: impact || "minor",
        subject: subject.trim(),
        description: fullBody,
        fields: Object.keys(customFields).length > 0 ? customFields : undefined,
        attachment_ids: attachments.length > 0 ? attachments.map((a) => a.id) : undefined,
      };
      const res = await runAuthed((tok) => client.createRequest(reqBody, tok));
      setCreated(res);
      setSubject("");
      setDescription("");
      setFields({});
      clearAttachments();
      onSubmitted(res);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSubmitting(false);
    }
  }

  if (created) {
    const replyWindow = formatReplyWindow(portal?.first_reply_minutes ?? 0);
    return (
      <div className="dsw-done">
        <div className="dsw-done-ico">
          <CheckCircleIcon size={20} />
        </div>
        <h3>Request #{created.number} received</h3>
        <p>
          We&apos;ve logged your report with our support team.
          {replyWindow ? ` ${replyWindow}` : ""}
        </p>
        <div className="dsw-actions" style={{ marginTop: 8 }}>
          <button type="button" className="dsw-btn" onClick={() => setCreated(null)}>
            Report another
          </button>
          <button
            type="button"
            className="dsw-btn dsw-btn--primary"
            onClick={() => onViewRequest(created)}
          >
            View request
          </button>
        </div>
      </div>
    );
  }

  const displayError = error || uploadError;

  return (
    <form className="dsw-stack" onSubmit={(e) => void handleSubmit(e)}>
      {needsManualIdentity && (
        <div className="dsw-grid2">
          <div className="dsw-field">
            <label className="dsw-label" htmlFor="dsw-email">
              Email
            </label>
            <input
              id="dsw-email"
              type="email"
              required
              className="dsw-input"
              placeholder="you@company.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>
          <div className="dsw-field">
            <label className="dsw-label" htmlFor="dsw-name">
              Name <span className="dsw-opt">(optional)</span>
            </label>
            <input
              id="dsw-name"
              className="dsw-input"
              placeholder="Your name"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>
        </div>
      )}

      <div className="dsw-field">
        <label className="dsw-label" htmlFor="dsw-subject">
          Subject
        </label>
        <input
          id="dsw-subject"
          required
          maxLength={300}
          className="dsw-input"
          placeholder="Short summary of the issue"
          value={subject}
          onChange={(e) => setSubject(e.target.value)}
        />
      </div>

      {suggestions.length > 0 && (
        <div className="dsw-suggest" role="region" aria-label="Related help articles">
          <div className="dsw-suggest-title">Related articles</div>
          {suggestions.map((doc) => {
            const href = portalUrl ? `${portalUrl.replace(/\/+$/, "")}/docs/${encodeURIComponent(doc.slug)}` : undefined;
            return (
              <a
                key={doc.slug}
                className="dsw-suggest-item"
                href={href ?? "#"}
                target={href ? "_blank" : undefined}
                rel={href ? "noopener noreferrer" : undefined}
                onClick={(e) => {
                  if (!href) e.preventDefault();
                }}
              >
                <DocIcon size={14} />
                <div>
                  <b>{doc.title}</b>
                  {doc.snippet && <span>{doc.snippet}</span>}
                </div>
              </a>
            );
          })}
        </div>
      )}

      <div className="dsw-field">
        <label className="dsw-label" htmlFor="dsw-description">
          What happened?
        </label>
        <textarea
          id="dsw-description"
          required
          className="dsw-textarea"
          placeholder="Steps to reproduce, what you expected, or paste a screenshot…"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          onPaste={handlePaste}
        />
      </div>

      <div className="dsw-grid2">
        <div className="dsw-field">
          <label className="dsw-label" htmlFor="dsw-impact">
            Impact
          </label>
          <select
            id="dsw-impact"
            className="dsw-select"
            value={impact}
            onChange={(e) => setImpact(e.target.value)}
          >
            {impacts.map((opt) => (
              <option key={opt.code} value={opt.code}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        {forms.length > 0 && (
          <div className="dsw-field">
            <label className="dsw-label" htmlFor="dsw-topic">
              Topic
            </label>
            <select
              id="dsw-topic"
              className="dsw-select"
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
            >
              {forms.map((f) => (
                <option key={f.topic} value={f.topic}>
                  {f.topic}
                </option>
              ))}
              <option value="">Other (optional)</option>
            </select>
          </div>
        )}
      </div>

      {formFields.map((field) => (
        <CustomFormField
          key={field.key}
          field={field}
          value={fields[field.key] ?? ""}
          onChange={(next) => setFields((prev) => ({ ...prev, [field.key]: next }))}
        />
      ))}

      <div className="dsw-attach-row">
        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept={ATTACHMENT_ACCEPT}
          style={{ display: "none" }}
          onChange={(e: ChangeEvent<HTMLInputElement>) => {
            if (e.target.files) {
              setError("");
              void uploadFiles(e.target.files);
            }
          }}
        />
        <button
          type="button"
          className="dsw-attach-btn"
          disabled={uploading}
          onClick={() => fileInputRef.current?.click()}
        >
          <PaperclipIcon size={14} />
          {uploading ? "Uploading…" : "Attach screenshot or file"}
        </button>
        <AttachmentChips items={attachments} onRemove={removeAttachment} />
      </div>

      {contextEntries.length > 0 && (
        <div>
          <div className="dsw-ctx-line">
            <span>{contextNote}</span>
            <button
              type="button"
              className="dsw-link-btn"
              aria-expanded={showContext}
              onClick={() => setShowContext((v) => !v)}
            >
              {showContext ? "Hide" : "View"}
            </button>
          </div>
          {showContext && (
            <div className="dsw-ctx-box" style={{ marginTop: 6 }}>
              {contextEntries.map(([k, v]) => (
                <div key={k}>
                  <strong>{k}:</strong> {v}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {displayError && (
        <div className="dsw-error" role="alert">
          {displayError}
        </div>
      )}

      <div className="dsw-actions">
        <button type="submit" className="dsw-btn dsw-btn--primary" disabled={submitting || uploading}>
          {submitting ? "Sending…" : "Send report"}
        </button>
      </div>
    </form>
  );
}
