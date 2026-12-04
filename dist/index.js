import { createSupportClient } from './chunk-EA4CMGLT.js';
export { SupportApiError, createSupportClient } from './chunk-EA4CMGLT.js';
import { useMemo, useState, useRef, useCallback, useEffect } from 'react';
import { jsxs, jsx, Fragment } from 'react/jsx-runtime';

function svgBase(size, props) {
  return {
    width: size,
    height: size,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.75,
    strokeLinecap: "round",
    strokeLinejoin: "round",
    "aria-hidden": true,
    ...props
  };
}
function LifebuoyIcon({ size = 18, ...props }) {
  return /* @__PURE__ */ jsxs("svg", { ...svgBase(size, props), children: [
    /* @__PURE__ */ jsx("circle", { cx: "12", cy: "12", r: "9" }),
    /* @__PURE__ */ jsx("circle", { cx: "12", cy: "12", r: "3.8" }),
    /* @__PURE__ */ jsx("path", { d: "m6.3 6.3 2.9 2.9M14.8 14.8l2.9 2.9M17.7 6.3l-2.9 2.9M9.2 14.8l-2.9 2.9" })
  ] });
}
function CloseIcon({ size = 16, ...props }) {
  return /* @__PURE__ */ jsx("svg", { ...svgBase(size, props), children: /* @__PURE__ */ jsx("path", { d: "M18 6 6 18M6 6l12 12" }) });
}
function PaperclipIcon({ size = 14, ...props }) {
  return /* @__PURE__ */ jsx("svg", { ...svgBase(size, props), children: /* @__PURE__ */ jsx("path", { d: "m21.44 11.05-9.19 9.19a6 6 0 0 1-8.49-8.49l8.57-8.57A4 4 0 1 1 18 8.84l-8.59 8.57a2 2 0 0 1-2.83-2.83l8.49-8.48" }) });
}
function ExternalLinkIcon({ size = 14, ...props }) {
  return /* @__PURE__ */ jsxs("svg", { ...svgBase(size, props), children: [
    /* @__PURE__ */ jsx("path", { d: "M14 4h6v6" }),
    /* @__PURE__ */ jsx("path", { d: "M10 14 20 4" }),
    /* @__PURE__ */ jsx("path", { d: "M18 13v6a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h6" })
  ] });
}
function ArrowLeftIcon({ size = 15, ...props }) {
  return /* @__PURE__ */ jsx("svg", { ...svgBase(size, props), children: /* @__PURE__ */ jsx("path", { d: "M19 12H5M12 19l-7-7 7-7" }) });
}
function CheckCircleIcon({ size = 20, ...props }) {
  return /* @__PURE__ */ jsxs("svg", { ...svgBase(size, props), children: [
    /* @__PURE__ */ jsx("circle", { cx: "12", cy: "12", r: "9" }),
    /* @__PURE__ */ jsx("path", { d: "m8.5 12.2 2.4 2.4 4.8-5.1" })
  ] });
}
function DocIcon({ size = 14, ...props }) {
  return /* @__PURE__ */ jsxs("svg", { ...svgBase(size, props), children: [
    /* @__PURE__ */ jsx("path", { d: "M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" }),
    /* @__PURE__ */ jsx("path", { d: "M14 3v5h5M9 13h6M9 17h4" })
  ] });
}
function StarIcon({ size = 16, filled = false, ...props }) {
  return /* @__PURE__ */ jsx("svg", { ...svgBase(size, { ...props, fill: filled ? "currentColor" : "none" }), children: /* @__PURE__ */ jsx("path", { d: "m12 3.4 2.6 5.3 5.9.8-4.2 4.1 1 5.9-5.3-2.8-5.3 2.8 1-5.9-4.2-4.1 5.9-.8z" }) });
}
var DEFAULT_IMPACT_OPTIONS = [
  { code: "blocked", label: "I can't work at all" },
  { code: "major", label: "It's badly affecting my work" },
  { code: "minor", label: "It's a small problem" },
  { code: "question", label: "I just have a question" }
];
function errorMessage(err) {
  if (err instanceof Error && err.message) return err.message;
  return "Something went wrong. Please try again.";
}
function formatContextEntries(ctx) {
  if (!ctx) return [];
  const entries = [];
  for (const [k, v] of Object.entries(ctx)) {
    if (v === null || v === void 0) continue;
    const text = String(v).trim();
    if (!text) continue;
    entries.push([k, text]);
  }
  return entries;
}
function appendContext(description, entries) {
  const body = description.trim();
  if (entries.length === 0) return body;
  const lines = entries.map(([k, v]) => `- ${k}: ${v}`).join("\n");
  return `${body}

---
Context:
${lines}`;
}
function formatRelative(iso) {
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return "";
  const mins = Math.max(0, Math.round((Date.now() - ts) / 6e4));
  if (mins < 1) return "Just now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.round(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.round(hrs / 24);
  if (days < 30) return `${days}d ago`;
  return new Date(ts).toLocaleDateString();
}
function pillClass(state) {
  if (state === "pending") return "dsw-pill dsw-pill--pending";
  if (state === "solved" || state === "closed") return "dsw-pill dsw-pill--solved";
  return "dsw-pill dsw-pill--open";
}
function pickInitialTopic(forms, defaultTopic) {
  if (forms.length === 0) return "";
  if (defaultTopic) {
    const match = forms.find((f) => f.topic.toLowerCase() === defaultTopic.toLowerCase());
    if (match) return match.topic;
  }
  return forms[0].topic;
}
function formatReplyWindow(minutes) {
  if (!minutes || minutes <= 0) return "";
  if (minutes < 60) return `Typical first reply within ${minutes} minutes.`;
  const hrs = Math.round(minutes / 60);
  return `Typical first reply within ${hrs} hour${hrs === 1 ? "" : "s"}.`;
}
function AttachmentChips({
  items,
  onRemove
}) {
  if (items.length === 0) return null;
  return /* @__PURE__ */ jsx("div", { className: "dsw-chips", children: items.map((a) => /* @__PURE__ */ jsxs("span", { className: "dsw-chip", title: a.filename, children: [
    /* @__PURE__ */ jsx("span", { children: a.filename }),
    /* @__PURE__ */ jsx("button", { type: "button", "aria-label": `Remove ${a.filename}`, onClick: () => onRemove(a.id), children: /* @__PURE__ */ jsx(CloseIcon, { size: 12 }) })
  ] }, a.id)) });
}
function CustomFormField({
  field,
  value,
  onChange
}) {
  const id = `dsw-field-${field.key}`;
  const label = /* @__PURE__ */ jsxs("label", { className: "dsw-label", htmlFor: id, children: [
    field.label,
    !field.required && /* @__PURE__ */ jsx("span", { className: "dsw-opt", children: " (optional)" })
  ] });
  if (field.type === "select" && field.options && field.options.length > 0) {
    return /* @__PURE__ */ jsxs("div", { className: "dsw-field", children: [
      label,
      /* @__PURE__ */ jsxs(
        "select",
        {
          id,
          className: "dsw-select",
          value,
          required: field.required,
          onChange: (e) => onChange(e.target.value),
          children: [
            /* @__PURE__ */ jsx("option", { value: "", children: "Select\u2026" }),
            field.options.map((opt) => /* @__PURE__ */ jsx("option", { value: opt, children: opt }, opt))
          ]
        }
      )
    ] });
  }
  return /* @__PURE__ */ jsxs("div", { className: "dsw-field", children: [
    label,
    /* @__PURE__ */ jsx(
      "input",
      {
        id,
        className: "dsw-input",
        value,
        required: field.required,
        onChange: (e) => onChange(e.target.value)
      }
    )
  ] });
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
  ensureAuth
}) {
  const forms = portal?.forms ?? [];
  const impacts = portal?.impact_options?.length ? portal.impact_options : DEFAULT_IMPACT_OPTIONS;
  const needsManualIdentity = portal?.access_mode === "open" && !user?.email;
  const [email, setEmail] = useState(user?.email ?? "");
  const [name, setName] = useState(user?.name ?? "");
  const [subject, setSubject] = useState("");
  const [description, setDescription] = useState("");
  const [impact, setImpact] = useState("minor");
  const [topic, setTopic] = useState(() => pickInitialTopic(forms, defaultTopic));
  const [fields, setFields] = useState({});
  const [attachments, setAttachments] = useState([]);
  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [showContext, setShowContext] = useState(false);
  const [suggestions, setSuggestions] = useState([]);
  const [created, setCreated] = useState(null);
  const fileInputRef = useRef(null);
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
      client.suggest(q, ctrl.signal).then((hits) => setSuggestions(hits)).catch(() => {
      });
    }, 280);
    return () => {
      ctrl.abort();
      window.clearTimeout(timer);
    };
  }, [client, portal, subject]);
  const activeForm = useMemo(() => forms.find((f) => f.topic === topic), [forms, topic]);
  const formFields = activeForm?.fields ?? [];
  async function uploadFiles(files) {
    const list = Array.from(files);
    if (list.length === 0) return;
    setError("");
    setUploading(true);
    try {
      const token = await ensureAuth();
      const uploaded = [];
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
  function handlePaste(e) {
    const files = Array.from(e.clipboardData?.files ?? []);
    if (files.length > 0) {
      e.preventDefault();
      void uploadFiles(files);
    }
  }
  async function handleSubmit(e) {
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
      const customFields = {};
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
        fields: Object.keys(customFields).length > 0 ? customFields : void 0,
        attachment_ids: attachments.length > 0 ? attachments.map((a) => a.id) : void 0,
        website: ""
      };
      const res = portal?.access_mode === "open" ? await client.createRequest(reqBody, client.cachedSession()?.session_token) : await client.withSession((tok) => client.createRequest(reqBody, tok));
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
    return /* @__PURE__ */ jsxs("div", { className: "dsw-done", children: [
      /* @__PURE__ */ jsx("div", { className: "dsw-done-ico", children: /* @__PURE__ */ jsx(CheckCircleIcon, { size: 20 }) }),
      /* @__PURE__ */ jsxs("h3", { children: [
        "Request #",
        created.number,
        " received"
      ] }),
      /* @__PURE__ */ jsxs("p", { children: [
        "We've logged your report with our support team.",
        replyWindow ? ` ${replyWindow}` : ""
      ] }),
      /* @__PURE__ */ jsxs("div", { className: "dsw-actions", style: { marginTop: 8 }, children: [
        /* @__PURE__ */ jsx("button", { type: "button", className: "dsw-btn", onClick: () => setCreated(null), children: "Report another" }),
        /* @__PURE__ */ jsx(
          "button",
          {
            type: "button",
            className: "dsw-btn dsw-btn--primary",
            onClick: () => onViewRequest(created.number),
            children: "View request"
          }
        )
      ] })
    ] });
  }
  return /* @__PURE__ */ jsxs("form", { className: "dsw-stack", onSubmit: (e) => void handleSubmit(e), children: [
    needsManualIdentity && /* @__PURE__ */ jsxs("div", { className: "dsw-grid2", children: [
      /* @__PURE__ */ jsxs("div", { className: "dsw-field", children: [
        /* @__PURE__ */ jsx("label", { className: "dsw-label", htmlFor: "dsw-email", children: "Email" }),
        /* @__PURE__ */ jsx(
          "input",
          {
            id: "dsw-email",
            type: "email",
            required: true,
            className: "dsw-input",
            placeholder: "you@company.com",
            value: email,
            onChange: (e) => setEmail(e.target.value)
          }
        )
      ] }),
      /* @__PURE__ */ jsxs("div", { className: "dsw-field", children: [
        /* @__PURE__ */ jsxs("label", { className: "dsw-label", htmlFor: "dsw-name", children: [
          "Name ",
          /* @__PURE__ */ jsx("span", { className: "dsw-opt", children: "(optional)" })
        ] }),
        /* @__PURE__ */ jsx(
          "input",
          {
            id: "dsw-name",
            className: "dsw-input",
            placeholder: "Your name",
            value: name,
            onChange: (e) => setName(e.target.value)
          }
        )
      ] })
    ] }),
    /* @__PURE__ */ jsxs("div", { className: "dsw-field", children: [
      /* @__PURE__ */ jsx("label", { className: "dsw-label", htmlFor: "dsw-subject", children: "Subject" }),
      /* @__PURE__ */ jsx(
        "input",
        {
          id: "dsw-subject",
          required: true,
          maxLength: 300,
          className: "dsw-input",
          placeholder: "Short summary of the issue",
          value: subject,
          onChange: (e) => setSubject(e.target.value)
        }
      )
    ] }),
    suggestions.length > 0 && /* @__PURE__ */ jsxs("div", { className: "dsw-suggest", role: "region", "aria-label": "Related help articles", children: [
      /* @__PURE__ */ jsx("div", { className: "dsw-suggest-title", children: "Related articles" }),
      suggestions.map((doc) => {
        const href = portalUrl ? `${portalUrl.replace(/\/+$/, "")}/docs/${encodeURIComponent(doc.slug)}` : void 0;
        return /* @__PURE__ */ jsxs(
          "a",
          {
            className: "dsw-suggest-item",
            href: href ?? "#",
            target: href ? "_blank" : void 0,
            rel: href ? "noopener noreferrer" : void 0,
            onClick: (e) => {
              if (!href) e.preventDefault();
            },
            children: [
              /* @__PURE__ */ jsx(DocIcon, { size: 14 }),
              /* @__PURE__ */ jsxs("div", { children: [
                /* @__PURE__ */ jsx("b", { children: doc.title }),
                doc.snippet && /* @__PURE__ */ jsx("span", { children: doc.snippet })
              ] })
            ]
          },
          doc.slug
        );
      })
    ] }),
    /* @__PURE__ */ jsxs("div", { className: "dsw-field", children: [
      /* @__PURE__ */ jsx("label", { className: "dsw-label", htmlFor: "dsw-description", children: "What happened?" }),
      /* @__PURE__ */ jsx(
        "textarea",
        {
          id: "dsw-description",
          required: true,
          className: "dsw-textarea",
          placeholder: "Steps to reproduce, what you expected, or paste a screenshot\u2026",
          value: description,
          onChange: (e) => setDescription(e.target.value),
          onPaste: handlePaste
        }
      )
    ] }),
    /* @__PURE__ */ jsxs("div", { className: "dsw-grid2", children: [
      /* @__PURE__ */ jsxs("div", { className: "dsw-field", children: [
        /* @__PURE__ */ jsx("label", { className: "dsw-label", htmlFor: "dsw-impact", children: "Impact" }),
        /* @__PURE__ */ jsx(
          "select",
          {
            id: "dsw-impact",
            className: "dsw-select",
            value: impact,
            onChange: (e) => setImpact(e.target.value),
            children: impacts.map((opt) => /* @__PURE__ */ jsx("option", { value: opt.code, children: opt.label }, opt.code))
          }
        )
      ] }),
      forms.length > 0 && /* @__PURE__ */ jsxs("div", { className: "dsw-field", children: [
        /* @__PURE__ */ jsx("label", { className: "dsw-label", htmlFor: "dsw-topic", children: "Topic" }),
        /* @__PURE__ */ jsx(
          "select",
          {
            id: "dsw-topic",
            className: "dsw-select",
            value: topic,
            onChange: (e) => setTopic(e.target.value),
            children: forms.map((f) => /* @__PURE__ */ jsx("option", { value: f.topic, children: f.topic }, f.topic))
          }
        )
      ] })
    ] }),
    formFields.map((field) => /* @__PURE__ */ jsx(
      CustomFormField,
      {
        field,
        value: fields[field.key] ?? "",
        onChange: (next) => setFields((prev) => ({ ...prev, [field.key]: next }))
      },
      field.key
    )),
    /* @__PURE__ */ jsxs("div", { className: "dsw-attach-row", children: [
      /* @__PURE__ */ jsx(
        "input",
        {
          ref: fileInputRef,
          type: "file",
          multiple: true,
          accept: "image/*,.txt,.log,.json,.pdf,.csv",
          style: { display: "none" },
          onChange: (e) => {
            if (e.target.files) void uploadFiles(e.target.files);
          }
        }
      ),
      /* @__PURE__ */ jsxs(
        "button",
        {
          type: "button",
          className: "dsw-attach-btn",
          disabled: uploading,
          onClick: () => fileInputRef.current?.click(),
          children: [
            /* @__PURE__ */ jsx(PaperclipIcon, { size: 14 }),
            uploading ? "Uploading\u2026" : "Attach screenshot or file"
          ]
        }
      ),
      /* @__PURE__ */ jsx(
        AttachmentChips,
        {
          items: attachments,
          onRemove: (id) => setAttachments((prev) => prev.filter((a) => a.id !== id))
        }
      )
    ] }),
    contextEntries.length > 0 && /* @__PURE__ */ jsxs("div", { children: [
      /* @__PURE__ */ jsxs("div", { className: "dsw-ctx-line", children: [
        /* @__PURE__ */ jsx("span", { children: contextNote }),
        /* @__PURE__ */ jsx(
          "button",
          {
            type: "button",
            className: "dsw-link-btn",
            "aria-expanded": showContext,
            onClick: () => setShowContext((v) => !v),
            children: showContext ? "Hide" : "View"
          }
        )
      ] }),
      showContext && /* @__PURE__ */ jsx("div", { className: "dsw-ctx-box", style: { marginTop: 6 }, children: contextEntries.map(([k, v]) => /* @__PURE__ */ jsxs("div", { children: [
        /* @__PURE__ */ jsxs("strong", { children: [
          k,
          ":"
        ] }),
        " ",
        v
      ] }, k)) })
    ] }),
    error && /* @__PURE__ */ jsx("div", { className: "dsw-error", role: "alert", children: error }),
    /* @__PURE__ */ jsx("div", { className: "dsw-actions", children: /* @__PURE__ */ jsx("button", { type: "submit", className: "dsw-btn dsw-btn--primary", disabled: submitting || uploading, children: submitting ? "Sending\u2026" : "Send report" }) })
  ] });
}
function RequestThreadView({
  client,
  detail,
  onBack,
  onReload
}) {
  const [reply, setReply] = useState("");
  const [attachments, setAttachments] = useState([]);
  const [uploading, setUploading] = useState(false);
  const [sending, setSending] = useState(false);
  const [acting, setActing] = useState(false);
  const [score, setScore] = useState(detail.rating?.score ?? 0);
  const [comment, setComment] = useState(detail.rating?.comment ?? "");
  const [ratingSaved, setRatingSaved] = useState(!!detail.rating);
  const [error, setError] = useState("");
  const fileRef = useRef(null);
  useEffect(() => {
    setScore(detail.rating?.score ?? 0);
    setComment(detail.rating?.comment ?? "");
    setRatingSaved(!!detail.rating);
  }, [detail.number, detail.rating]);
  async function uploadFiles(files) {
    const list = Array.from(files);
    if (list.length === 0) return;
    setError("");
    setUploading(true);
    try {
      const uploaded = await client.withSession(async (tok) => {
        const out = [];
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
  async function sendReply(e) {
    e.preventDefault();
    if (!reply.trim() || sending || uploading) return;
    setError("");
    setSending(true);
    try {
      await client.withSession(
        (tok) => client.sendMessage(
          detail.number,
          {
            body: reply.trim(),
            attachment_ids: attachments.length > 0 ? attachments.map((a) => a.id) : void 0
          },
          tok
        )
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
  async function handleStateAction(fn) {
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
  async function submitRating(nextScore) {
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
  async function downloadAttachment(aid) {
    try {
      const url = await client.withSession((tok) => client.attachmentDownloadUrl(detail.number, aid, tok));
      window.open(url, "_blank", "noopener,noreferrer");
    } catch (err) {
      setError(errorMessage(err));
    }
  }
  const canRate = detail.state === "solved" || detail.state === "closed";
  return /* @__PURE__ */ jsxs("div", { className: "dsw-stack", children: [
    /* @__PURE__ */ jsxs("button", { type: "button", className: "dsw-back", onClick: onBack, children: [
      /* @__PURE__ */ jsx(ArrowLeftIcon, { size: 14 }),
      "All requests"
    ] }),
    /* @__PURE__ */ jsxs("div", { className: "dsw-thread-head", children: [
      /* @__PURE__ */ jsxs("div", { className: "dsw-req-top", children: [
        /* @__PURE__ */ jsxs("span", { className: "dsw-req-num", children: [
          "#",
          detail.number
        ] }),
        /* @__PURE__ */ jsx("span", { className: pillClass(detail.state), children: detail.state_label })
      ] }),
      /* @__PURE__ */ jsx("h3", { children: detail.subject })
    ] }),
    /* @__PURE__ */ jsx("div", { className: "dsw-msgs", children: detail.messages.map((m) => /* @__PURE__ */ jsxs("div", { className: `dsw-msg${m.from === "support" ? " dsw-msg--support" : ""}`, children: [
      /* @__PURE__ */ jsxs("div", { className: "dsw-msg-head", children: [
        /* @__PURE__ */ jsx("strong", { children: m.from === "you" ? "You" : m.author_name || "Support" }),
        /* @__PURE__ */ jsx("span", { children: formatRelative(m.created_at) })
      ] }),
      /* @__PURE__ */ jsx("div", { className: "dsw-msg-body", children: m.body }),
      m.attachments.length > 0 && /* @__PURE__ */ jsx("div", { className: "dsw-msg-files", children: m.attachments.map((a) => /* @__PURE__ */ jsxs(
        "button",
        {
          type: "button",
          className: "dsw-msg-file",
          onClick: () => void downloadAttachment(a.id),
          children: [
            /* @__PURE__ */ jsx(PaperclipIcon, { size: 12 }),
            a.filename
          ]
        },
        a.id
      )) })
    ] }, m.id)) }),
    detail.can_reply && /* @__PURE__ */ jsxs("form", { className: "dsw-stack", onSubmit: (e) => void sendReply(e), children: [
      /* @__PURE__ */ jsx(
        "textarea",
        {
          className: "dsw-textarea",
          style: { minHeight: 74 },
          placeholder: "Write a reply\u2026",
          value: reply,
          onChange: (e) => setReply(e.target.value)
        }
      ),
      /* @__PURE__ */ jsx(
        "input",
        {
          ref: fileRef,
          type: "file",
          multiple: true,
          accept: "image/*,.txt,.log,.json,.pdf,.csv",
          style: { display: "none" },
          onChange: (e) => {
            if (e.target.files) void uploadFiles(e.target.files);
          }
        }
      ),
      /* @__PURE__ */ jsx(
        AttachmentChips,
        {
          items: attachments,
          onRemove: (id) => setAttachments((prev) => prev.filter((a) => a.id !== id))
        }
      ),
      /* @__PURE__ */ jsxs("div", { className: "dsw-actions", style: { justifyContent: "space-between" }, children: [
        /* @__PURE__ */ jsxs("div", { style: { display: "flex", gap: 6, flexWrap: "wrap" }, children: [
          /* @__PURE__ */ jsxs(
            "button",
            {
              type: "button",
              className: "dsw-attach-btn",
              disabled: uploading,
              onClick: () => fileRef.current?.click(),
              children: [
                /* @__PURE__ */ jsx(PaperclipIcon, { size: 13 }),
                uploading ? "Uploading\u2026" : "Attach"
              ]
            }
          ),
          detail.can_solve && /* @__PURE__ */ jsx(
            "button",
            {
              type: "button",
              className: "dsw-btn dsw-btn--sm",
              disabled: acting,
              onClick: () => void handleStateAction((tok) => client.solveRequest(detail.number, tok)),
              children: "Mark as solved"
            }
          )
        ] }),
        /* @__PURE__ */ jsx(
          "button",
          {
            type: "submit",
            className: "dsw-btn dsw-btn--primary dsw-btn--sm",
            disabled: sending || uploading || !reply.trim(),
            children: sending ? "Sending\u2026" : "Reply"
          }
        )
      ] })
    ] }),
    !detail.can_reply && detail.can_reopen && /* @__PURE__ */ jsx("div", { className: "dsw-actions", style: { justifyContent: "flex-start" }, children: /* @__PURE__ */ jsx(
      "button",
      {
        type: "button",
        className: "dsw-btn dsw-btn--sm",
        disabled: acting,
        onClick: () => void handleStateAction((tok) => client.reopenRequest(detail.number, tok)),
        children: "Reopen request"
      }
    ) }),
    canRate && /* @__PURE__ */ jsxs("div", { className: "dsw-rate-box", children: [
      /* @__PURE__ */ jsx("div", { className: "dsw-label", children: "How was our support?" }),
      /* @__PURE__ */ jsx("div", { className: "dsw-stars", role: "group", "aria-label": "Rate support from 1 to 5 stars", children: [1, 2, 3, 4, 5].map((n) => /* @__PURE__ */ jsx(
        "button",
        {
          type: "button",
          className: `dsw-star${n <= score ? " dsw-star--on" : ""}`,
          "aria-label": `Rate ${n} star${n === 1 ? "" : "s"}`,
          "aria-pressed": n === score,
          onClick: () => void submitRating(n),
          children: /* @__PURE__ */ jsx(StarIcon, { size: 18, filled: n <= score })
        },
        n
      )) }),
      score > 0 && /* @__PURE__ */ jsxs("div", { className: "dsw-actions", style: { justifyContent: "space-between" }, children: [
        /* @__PURE__ */ jsx(
          "input",
          {
            className: "dsw-input",
            placeholder: "Optional feedback\u2026",
            value: comment,
            onChange: (e) => {
              setComment(e.target.value);
              setRatingSaved(false);
            }
          }
        ),
        /* @__PURE__ */ jsx(
          "button",
          {
            type: "button",
            className: "dsw-btn dsw-btn--sm",
            onClick: () => void submitRating(score),
            children: ratingSaved ? "Saved" : "Save"
          }
        )
      ] })
    ] }),
    error && /* @__PURE__ */ jsx("div", { className: "dsw-error", role: "alert", children: error })
  ] });
}
function SupportWidget({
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
  zIndex
}) {
  const client = useMemo(
    () => createSupportClient({ apiBase, portalSlug, getSsoToken, userKey }),
    [apiBase, portalSlug, getSsoToken, userKey]
  );
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState("report");
  const [portal, setPortal] = useState(null);
  const [viewer, setViewer] = useState(() => client.cachedSession()?.viewer ?? null);
  const [requests, setRequests] = useState([]);
  const [selectedNumber, setSelectedNumber] = useState(null);
  const [detail, setDetail] = useState(null);
  const [loadingList, setLoadingList] = useState(false);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [initError, setInitError] = useState("");
  const [contextEntries, setContextEntries] = useState([]);
  const triggerRef = useRef(null);
  const ensureAuth = useCallback(async () => {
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
    } finally {
      setLoadingList(false);
    }
  }, [client]);
  const openThread = useCallback(
    async (num) => {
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
    [client]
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
    const onKey = (e) => {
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
    [requests]
  );
  const rootStyle = {
    ...bottom ? { "--dsw-bottom": bottom } : {},
    ...right ? { "--dsw-right": right } : {},
    ...mobileBottom ? { "--dsw-mobile-bottom": mobileBottom } : {},
    ...mobileRight ? { "--dsw-mobile-right": mobileRight } : {},
    ...zIndex !== void 0 ? { "--dsw-z": String(zIndex) } : {}
  };
  const signedInSubtitle = viewer ? `${viewer.name ? `${viewer.name} \xB7 ` : ""}${viewer.email}` : user?.email ?? "";
  return /* @__PURE__ */ jsxs("div", { className: "dsw-root", style: rootStyle, children: [
    open && /* @__PURE__ */ jsxs(Fragment, { children: [
      /* @__PURE__ */ jsx(
        "div",
        {
          className: "dsw-scrim",
          "aria-hidden": "true",
          onClick: () => {
            setOpen(false);
            triggerRef.current?.focus();
          }
        }
      ),
      /* @__PURE__ */ jsxs("section", { className: "dsw-panel", role: "dialog", "aria-modal": "true", "aria-label": label, children: [
        /* @__PURE__ */ jsxs("header", { className: "dsw-head", children: [
          /* @__PURE__ */ jsxs("div", { className: "dsw-head-title", children: [
            /* @__PURE__ */ jsx("h2", { children: portal?.name ? `${portal.name} Support` : "Support" }),
            signedInSubtitle && /* @__PURE__ */ jsx("p", { className: "dsw-head-sub", children: signedInSubtitle })
          ] }),
          portalUrl && /* @__PURE__ */ jsx(
            "a",
            {
              className: "dsw-icon-btn",
              href: portalUrl,
              target: "_blank",
              rel: "noopener noreferrer",
              "aria-label": "Open support portal",
              title: "Open support portal",
              children: /* @__PURE__ */ jsx(ExternalLinkIcon, { size: 15 })
            }
          ),
          /* @__PURE__ */ jsx(
            "button",
            {
              type: "button",
              className: "dsw-icon-btn",
              "aria-label": "Close support",
              onClick: () => {
                setOpen(false);
                triggerRef.current?.focus();
              },
              children: /* @__PURE__ */ jsx(CloseIcon, { size: 16 })
            }
          )
        ] }),
        /* @__PURE__ */ jsxs("div", { className: "dsw-tabs", role: "tablist", children: [
          /* @__PURE__ */ jsx(
            "button",
            {
              type: "button",
              role: "tab",
              className: "dsw-tab",
              "aria-selected": tab === "report",
              onClick: () => setTab("report"),
              children: "Report an issue"
            }
          ),
          /* @__PURE__ */ jsxs(
            "button",
            {
              type: "button",
              role: "tab",
              className: "dsw-tab",
              "aria-selected": tab === "requests",
              onClick: () => {
                setTab("requests");
                setSelectedNumber(null);
                setDetail(null);
                void loadRequests();
              },
              children: [
                "My requests",
                openRequestsCount > 0 && /* @__PURE__ */ jsx("span", { className: "dsw-count", children: openRequestsCount })
              ]
            }
          )
        ] }),
        /* @__PURE__ */ jsxs("div", { className: "dsw-body", children: [
          initError && /* @__PURE__ */ jsx("div", { className: "dsw-error", role: "alert", style: { marginBottom: 12 }, children: initError }),
          tab === "report" && /* @__PURE__ */ jsx(
            ReportTab,
            {
              client,
              portal,
              portalUrl,
              defaultTopic,
              user,
              contextEntries,
              contextNote,
              ensureAuth,
              onSubmitted: () => {
                void loadRequests();
              },
              onViewRequest: (num) => {
                setTab("requests");
                void openThread(num);
              }
            }
          ),
          tab === "requests" && selectedNumber !== null && (loadingDetail && !detail ? /* @__PURE__ */ jsx("div", { className: "dsw-empty", children: /* @__PURE__ */ jsxs("p", { children: [
            "Loading request #",
            selectedNumber,
            "\u2026"
          ] }) }) : detail ? /* @__PURE__ */ jsx(
            RequestThreadView,
            {
              client,
              detail,
              onBack: () => {
                setSelectedNumber(null);
                setDetail(null);
                void loadRequests();
              },
              onReload: () => openThread(detail.number)
            }
          ) : null),
          tab === "requests" && selectedNumber === null && (loadingList && requests.length === 0 ? /* @__PURE__ */ jsx("div", { className: "dsw-empty", children: /* @__PURE__ */ jsx("p", { children: "Loading your requests\u2026" }) }) : requests.length === 0 ? /* @__PURE__ */ jsxs("div", { className: "dsw-empty", children: [
            /* @__PURE__ */ jsx("p", { children: "You haven't sent any support requests yet." }),
            /* @__PURE__ */ jsx(
              "button",
              {
                type: "button",
                className: "dsw-btn dsw-btn--sm",
                onClick: () => setTab("report"),
                children: "Report an issue"
              }
            )
          ] }) : /* @__PURE__ */ jsx("div", { className: "dsw-req-list", children: requests.map((r) => /* @__PURE__ */ jsxs(
            "button",
            {
              type: "button",
              className: "dsw-req-row",
              onClick: () => void openThread(r.number),
              children: [
                /* @__PURE__ */ jsxs("div", { className: "dsw-req-top", children: [
                  /* @__PURE__ */ jsxs("span", { className: "dsw-req-num", children: [
                    "#",
                    r.number
                  ] }),
                  /* @__PURE__ */ jsx("span", { className: pillClass(r.state), children: r.state_label })
                ] }),
                /* @__PURE__ */ jsx("div", { className: "dsw-req-subj", children: r.subject }),
                /* @__PURE__ */ jsxs("div", { className: "dsw-req-meta", children: [
                  "Updated ",
                  formatRelative(r.updated_at)
                ] })
              ]
            },
            r.number
          )) }))
        ] })
      ] })
    ] }),
    /* @__PURE__ */ jsx(
      "button",
      {
        ref: triggerRef,
        type: "button",
        className: "dsw-trigger",
        "aria-label": open ? "Close support" : label,
        title: open ? "Close support" : label,
        "aria-expanded": open,
        "aria-haspopup": "dialog",
        onClick: () => setOpen((v) => !v),
        children: open ? /* @__PURE__ */ jsx(CloseIcon, { size: 17 }) : triggerIcon ?? /* @__PURE__ */ jsx(LifebuoyIcon, { size: 18 })
      }
    )
  ] });
}

export { LifebuoyIcon, SupportWidget };
//# sourceMappingURL=index.js.map
//# sourceMappingURL=index.js.map