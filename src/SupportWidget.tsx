import {
  type ChangeEvent,
  type ClipboardEvent,
  type CSSProperties,
  type FormEvent,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { createSupportClient, type SupportClient } from "./client";
import {
  ArrowLeftIcon,
  CheckCircleIcon,
  CloseIcon,
  DocIcon,
  ExternalLinkIcon,
  LifebuoyIcon,
  PaperclipIcon,
  StarIcon,
} from "./icons";
import type {
  CreatedRequest,
  CustomerState,
  DocSuggestion,
  ImpactOption,
  PortalField,
  PortalForm,
  PortalInfo,
  PortalViewer,
  RequestDetail,
  RequestRow,
  SupportAttachment,
  SupportContextMap,
  SupportWidgetProps,
} from "./types";

const DEFAULT_IMPACT_OPTIONS: ImpactOption[] = [
  { code: "blocked", label: "I can't work at all" },
  { code: "major", label: "It's badly affecting my work" },
  { code: "minor", label: "It's a small problem" },
  { code: "question", label: "I just have a question" },
];

type TabKind = "report" | "requests";

function errorMessage(err: unknown): string {
  if (err instanceof Error && err.message) return err.message;
  return "Something went wrong. Please try again.";
}

function formatContextEntries(ctx?: SupportContextMap): Array<[string, string]> {
  if (!ctx) return [];
  const entries: Array<[string, string]> = [];
  for (const [k, v] of Object.entries(ctx)) {
    if (v === null || v === undefined) continue;
    const text = String(v).trim();
    if (!text) continue;
    entries.push([k, text]);
  }
  return entries;
}

function appendContext(description: string, entries: Array<[string, string]>): string {
  const body = description.trim();
  if (entries.length === 0) return body;
  const lines = entries.map(([k, v]) => `- ${k}: ${v}`).join("\n");
  return `${body}\n\n---\nContext:\n${lines}`;
}

function formatRelative(iso: string): string {
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return "";
  const mins = Math.max(0, Math.round((Date.now() - ts) / 60_000));
  if (mins < 1) return "Just now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.round(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.round(hrs / 24);
  if (days < 30) return `${days}d ago`;
  return new Date(ts).toLocaleDateString();
}

function pillClass(state: CustomerState): string {
  if (state === "pending") return "dsw-pill dsw-pill--pending";
  if (state === "solved" || state === "closed") return "dsw-pill dsw-pill--solved";
  return "dsw-pill dsw-pill--open";
}

function pickInitialTopic(forms: PortalForm[], defaultTopic?: string): string {
  if (forms.length === 0) return "";
  if (defaultTopic) {
    const match = forms.find((f) => f.topic.toLowerCase() === defaultTopic.toLowerCase());
    if (match) return match.topic;
  }
  return forms[0].topic;
}

function formatReplyWindow(minutes: number): string {
  if (!minutes || minutes <= 0) return "";
  if (minutes < 60) return `Typical first reply within ${minutes} minutes.`;
  const hrs = Math.round(minutes / 60);
  return `Typical first reply within ${hrs} hour${hrs === 1 ? "" : "s"}.`;
}

function AttachmentChips({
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

interface ReportTabProps {
  client: SupportClient;
  portal: PortalInfo | null;
  portalUrl?: string;
  defaultTopic?: string;
  user?: { email: string; name?: string };
  contextEntries: Array<[string, string]>;
  contextNote: string;
  onSubmitted: (created: CreatedRequest) => void;
  onViewRequest: (number: number) => void;
  ensureAuth: () => Promise<string | undefined>;
}

function ReportTab({
  client,
  portal,
  portalUrl,
  defaultTopic,
  user,
  contextEntries,
  contextNote,
  onSubmitted,
  onViewRequest,
  ensureAuth,
}: ReportTabProps) {
  const forms = portal?.forms ?? [];
  const impacts = portal?.impact_options?.length ? portal.impact_options : DEFAULT_IMPACT_OPTIONS;
  const needsManualIdentity = portal?.access_mode === "open" && !user?.email;

  const [email, setEmail] = useState(user?.email ?? "");
  const [name, setName] = useState(user?.name ?? "");
  const [subject, setSubject] = useState("");
  const [description, setDescription] = useState("");
  const [impact, setImpact] = useState("minor");
  const [topic, setTopic] = useState(() => pickInitialTopic(forms, defaultTopic));
  const [fields, setFields] = useState<Record<string, string>>({});
  const [attachments, setAttachments] = useState<SupportAttachment[]>([]);
  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [showContext, setShowContext] = useState(false);
  const [suggestions, setSuggestions] = useState<DocSuggestion[]>([]);
  const [created, setCreated] = useState<CreatedRequest | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (forms.length > 0 && !forms.some((f) => f.topic === topic)) {
      setTopic(pickInitialTopic(forms, defaultTopic));
    }
  }, [forms, topic, defaultTopic]);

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
        .catch(() => {
          /* Ignore aborted or transient doc suggestion failures. */
        });
    }, 280);
    return () => {
      ctrl.abort();
      window.clearTimeout(timer);
    };
  }, [client, portal, subject]);

  const activeForm = useMemo(() => forms.find((f) => f.topic === topic), [forms, topic]);
  const formFields = activeForm?.fields ?? [];

  async function uploadFiles(files: FileList | File[]) {
    const list = Array.from(files);
    if (list.length === 0) return;
    setError("");
    setUploading(true);
    try {
      const token = await ensureAuth();
      const uploaded: SupportAttachment[] = [];
      for (const file of list) {
        uploaded.push(await client.uploadAttachment(file, token));
      }
      setAttachments((prev) => [...prev, ...uploaded]);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  function handlePaste(e: ClipboardEvent<HTMLTextAreaElement>) {
    const files = Array.from(e.clipboardData?.files ?? []);
    if (files.length > 0) {
      e.preventDefault();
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
        website: "",
      };
      const res =
        portal?.access_mode === "open"
          ? await client.createRequest(reqBody, client.cachedSession()?.session_token)
          : await client.withSession((tok) => client.createRequest(reqBody, tok));
      setCreated(res);
      setSubject("");
      setDescription("");
      setFields({});
      setAttachments([]);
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
            onClick={() => onViewRequest(created.number)}
          >
            View request
          </button>
        </div>
      </div>
    );
  }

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
          accept="image/*,.txt,.log,.json,.pdf,.csv"
          style={{ display: "none" }}
          onChange={(e: ChangeEvent<HTMLInputElement>) => {
            if (e.target.files) void uploadFiles(e.target.files);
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
        <AttachmentChips
          items={attachments}
          onRemove={(id) => setAttachments((prev) => prev.filter((a) => a.id !== id))}
        />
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

      {error && (
        <div className="dsw-error" role="alert">
          {error}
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

function RequestThreadView({
  client,
  detail,
  onBack,
  onReload,
}: {
  client: SupportClient;
  detail: RequestDetail;
  onBack: () => void;
  onReload: () => Promise<void>;
}) {
  const [reply, setReply] = useState("");
  const [attachments, setAttachments] = useState<SupportAttachment[]>([]);
  const [uploading, setUploading] = useState(false);
  const [sending, setSending] = useState(false);
  const [acting, setActing] = useState(false);
  const [score, setScore] = useState(detail.rating?.score ?? 0);
  const [comment, setComment] = useState(detail.rating?.comment ?? "");
  const [ratingSaved, setRatingSaved] = useState(!!detail.rating);
  const [error, setError] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setScore(detail.rating?.score ?? 0);
    setComment(detail.rating?.comment ?? "");
    setRatingSaved(!!detail.rating);
  }, [detail.number, detail.rating]);

  async function uploadFiles(files: FileList | File[]) {
    const list = Array.from(files);
    if (list.length === 0) return;
    setError("");
    setUploading(true);
    try {
      const uploaded = await client.withSession(async (tok) => {
        const out: SupportAttachment[] = [];
        for (const f of list) out.push(await client.uploadAttachment(f, tok));
        return out;
      });
      setAttachments((prev) => [...prev, ...uploaded]);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  async function sendReply(e: FormEvent) {
    e.preventDefault();
    if (!reply.trim() || sending || uploading) return;
    setError("");
    setSending(true);
    try {
      await client.withSession((tok) =>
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
      setAttachments([]);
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
      await client.withSession(fn);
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
      await client.withSession((tok) => client.rateRequest(detail.number, nextScore, comment, tok));
      setRatingSaved(true);
      await onReload();
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  async function downloadAttachment(aid: string) {
    try {
      const url = await client.withSession((tok) => client.attachmentDownloadUrl(detail.number, aid, tok));
      window.open(url, "_blank", "noopener,noreferrer");
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  const canRate = detail.state === "solved" || detail.state === "closed";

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
            ref={fileRef}
            type="file"
            multiple
            accept="image/*,.txt,.log,.json,.pdf,.csv"
            style={{ display: "none" }}
            onChange={(e) => {
              if (e.target.files) void uploadFiles(e.target.files);
            }}
          />
          <AttachmentChips
            items={attachments}
            onRemove={(id) => setAttachments((prev) => prev.filter((a) => a.id !== id))}
          />
          <div className="dsw-actions" style={{ justifyContent: "space-between" }}>
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
              <button
                type="button"
                className="dsw-attach-btn"
                disabled={uploading}
                onClick={() => fileRef.current?.click()}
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

      {error && (
        <div className="dsw-error" role="alert">
          {error}
        </div>
      )}
    </div>
  );
}

/**
 * Floating Customer Support trigger + popover (desktop) / bottom sheet (phone).
 * Connects directly to Dispra Customer Support's public portal endpoints via `signed_in` SSO or `open` mode.
 */
export function SupportWidget({
  apiBase,
  portalSlug,
  getSsoToken,
  userKey,
  user,
  getContext,
  contextNote = "Includes current page context",
  defaultTopic,
  portalUrl,
  label = "Support & feedback",
  triggerIcon,
  bottom,
  right,
  mobileBottom,
  mobileRight,
  zIndex,
}: SupportWidgetProps) {
  const client = useMemo(
    () => createSupportClient({ apiBase, portalSlug, getSsoToken, userKey }),
    [apiBase, portalSlug, getSsoToken, userKey],
  );

  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<TabKind>("report");
  const [portal, setPortal] = useState<PortalInfo | null>(null);
  const [viewer, setViewer] = useState<PortalViewer | null>(() => client.cachedSession()?.viewer ?? null);
  const [requests, setRequests] = useState<RequestRow[]>([]);
  const [selectedNumber, setSelectedNumber] = useState<number | null>(null);
  const [detail, setDetail] = useState<RequestDetail | null>(null);
  const [loadingList, setLoadingList] = useState(false);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [initError, setInitError] = useState("");
  const [contextEntries, setContextEntries] = useState<Array<[string, string]>>([]);
  const triggerRef = useRef<HTMLButtonElement>(null);

  const ensureAuth = useCallback(async (): Promise<string | undefined> => {
    if (portal?.access_mode === "open" && !getSsoToken) {
      return client.cachedSession()?.session_token;
    }
    const sess = await client.ensureSession();
    setViewer(sess.viewer);
    return sess.session_token;
  }, [client, getSsoToken, portal?.access_mode]);

  const loadRequests = useCallback(async () => {
    setLoadingList(true);
    try {
      const rows = await client.withSession((tok) => client.listRequests(tok));
      setRequests(rows ?? []);
    } catch {
      /* List stays empty if visitor has no session yet. */
    } finally {
      setLoadingList(false);
    }
  }, [client]);

  const openThread = useCallback(
    async (num: number) => {
      setSelectedNumber(num);
      setLoadingDetail(true);
      setInitError("");
      try {
        const d = await client.withSession((tok) => client.getRequest(num, tok));
        setDetail(d);
      } catch (err) {
        setInitError(errorMessage(err));
      } finally {
        setLoadingDetail(false);
      }
    },
    [client],
  );

  useEffect(() => {
    if (!open) return;
    setContextEntries(formatContextEntries(getContext?.()));
    let active = true;
    setInitError("");
    void (async () => {
      try {
        const cachedTok = client.cachedSession()?.session_token;
        const info = await client.portal(cachedTok);
        if (!active) return;
        setPortal(info);
        if (info.viewer) setViewer(info.viewer);
        if (info.access_mode === "signed_in" || getSsoToken) {
          const sess = await client.ensureSession();
          if (!active) return;
          setViewer(sess.viewer);
          const rows = await client.listRequests(sess.session_token).catch(() => []);
          if (active) setRequests(rows ?? []);
        } else if (cachedTok) {
          const rows = await client.listRequests(cachedTok).catch(() => []);
          if (active) setRequests(rows ?? []);
        }
      } catch (err) {
        if (active) setInitError(errorMessage(err));
      }
    })();
    return () => {
      active = false;
    };
  }, [open, client, getContext, getSsoToken]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const openRequestsCount = useMemo(
    () => requests.filter((r) => r.state !== "solved" && r.state !== "closed").length,
    [requests],
  );

  const rootStyle = {
    ...(bottom ? { "--dsw-bottom": bottom } : {}),
    ...(right ? { "--dsw-right": right } : {}),
    ...(mobileBottom ? { "--dsw-mobile-bottom": mobileBottom } : {}),
    ...(mobileRight ? { "--dsw-mobile-right": mobileRight } : {}),
    ...(zIndex !== undefined ? { "--dsw-z": String(zIndex) } : {}),
  } as CSSProperties;

  const signedInSubtitle = viewer
    ? `${viewer.name ? `${viewer.name} · ` : ""}${viewer.email}`
    : user?.email ?? "";

  return (
    <div className="dsw-root" style={rootStyle}>
      {open && (
        <>
          <div
            className="dsw-scrim"
            aria-hidden="true"
            onClick={() => {
              setOpen(false);
              triggerRef.current?.focus();
            }}
          />
          <section className="dsw-panel" role="dialog" aria-modal="true" aria-label={label}>
            <header className="dsw-head">
              <div className="dsw-head-title">
                <h2>{portal?.name ? `${portal.name} Support` : "Support"}</h2>
                {signedInSubtitle && <p className="dsw-head-sub">{signedInSubtitle}</p>}
              </div>
              {portalUrl && (
                <a
                  className="dsw-icon-btn"
                  href={portalUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Open support portal"
                  title="Open support portal"
                >
                  <ExternalLinkIcon size={15} />
                </a>
              )}
              <button
                type="button"
                className="dsw-icon-btn"
                aria-label="Close support"
                onClick={() => {
                  setOpen(false);
                  triggerRef.current?.focus();
                }}
              >
                <CloseIcon size={16} />
              </button>
            </header>

            <div className="dsw-tabs" role="tablist">
              <button
                type="button"
                role="tab"
                className="dsw-tab"
                aria-selected={tab === "report"}
                onClick={() => setTab("report")}
              >
                Report an issue
              </button>
              <button
                type="button"
                role="tab"
                className="dsw-tab"
                aria-selected={tab === "requests"}
                onClick={() => {
                  setTab("requests");
                  setSelectedNumber(null);
                  setDetail(null);
                  void loadRequests();
                }}
              >
                My requests
                {openRequestsCount > 0 && <span className="dsw-count">{openRequestsCount}</span>}
              </button>
            </div>

            <div className="dsw-body">
              {initError && (
                <div className="dsw-error" role="alert" style={{ marginBottom: 12 }}>
                  {initError}
                </div>
              )}

              {tab === "report" && (
                <ReportTab
                  client={client}
                  portal={portal}
                  portalUrl={portalUrl}
                  defaultTopic={defaultTopic}
                  user={user}
                  contextEntries={contextEntries}
                  contextNote={contextNote}
                  ensureAuth={ensureAuth}
                  onSubmitted={() => {
                    void loadRequests();
                  }}
                  onViewRequest={(num) => {
                    setTab("requests");
                    void openThread(num);
                  }}
                />
              )}

              {tab === "requests" && selectedNumber !== null && (
                loadingDetail && !detail ? (
                  <div className="dsw-empty">
                    <p>Loading request #{selectedNumber}…</p>
                  </div>
                ) : detail ? (
                  <RequestThreadView
                    client={client}
                    detail={detail}
                    onBack={() => {
                      setSelectedNumber(null);
                      setDetail(null);
                      void loadRequests();
                    }}
                    onReload={() => openThread(detail.number)}
                  />
                ) : null
              )}

              {tab === "requests" && selectedNumber === null && (
                loadingList && requests.length === 0 ? (
                  <div className="dsw-empty">
                    <p>Loading your requests…</p>
                  </div>
                ) : requests.length === 0 ? (
                  <div className="dsw-empty">
                    <p>You haven&apos;t sent any support requests yet.</p>
                    <button
                      type="button"
                      className="dsw-btn dsw-btn--sm"
                      onClick={() => setTab("report")}
                    >
                      Report an issue
                    </button>
                  </div>
                ) : (
                  <div className="dsw-req-list">
                    {requests.map((r) => (
                      <button
                        key={r.number}
                        type="button"
                        className="dsw-req-row"
                        onClick={() => void openThread(r.number)}
                      >
                        <div className="dsw-req-top">
                          <span className="dsw-req-num">#{r.number}</span>
                          <span className={pillClass(r.state)}>{r.state_label}</span>
                        </div>
                        <div className="dsw-req-subj">{r.subject}</div>
                        <div className="dsw-req-meta">Updated {formatRelative(r.updated_at)}</div>
                      </button>
                    ))}
                  </div>
                )
              )}
            </div>
          </section>
        </>
      )}

      <button
        ref={triggerRef}
        type="button"
        className="dsw-trigger"
        aria-label={open ? "Close support" : label}
        title={open ? "Close support" : label}
        aria-expanded={open}
        aria-haspopup="dialog"
        onClick={() => setOpen((v) => !v)}
      >
        {open ? <CloseIcon size={17} /> : (triggerIcon ?? <LifebuoyIcon size={18} />)}
      </button>
    </div>
  );
}
