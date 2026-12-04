'use strict';

var react = require('react');
var jsxRuntime = require('react/jsx-runtime');

// src/SupportWidget.tsx

// src/client.ts
var EXTENSION_MIME = {
  csv: "text/csv",
  gif: "image/gif",
  jpeg: "image/jpeg",
  jpg: "image/jpeg",
  json: "application/json",
  log: "text/plain",
  pdf: "application/pdf",
  png: "image/png",
  txt: "text/plain",
  webp: "image/webp",
  zip: "application/zip"
};
function resolveContentType(file, filename) {
  const explicit = file.type?.trim();
  if (explicit) return explicit;
  const dot = filename.lastIndexOf(".");
  if (dot >= 0) {
    const ext = filename.slice(dot + 1).toLowerCase();
    if (EXTENSION_MIME[ext]) return EXTENSION_MIME[ext];
  }
  return "application/octet-stream";
}
var SupportApiError = class extends Error {
  constructor(status, code, message, details) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
    this.name = "SupportApiError";
  }
  status;
  code;
  details;
};
function readStorage(key) {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed.session_token !== "string") return null;
    if (parsed.expires_at && Date.parse(parsed.expires_at) <= Date.now()) {
      window.localStorage.removeItem(key);
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}
function writeStorage(key, value) {
  try {
    if (value) {
      window.localStorage.setItem(key, JSON.stringify(value));
    } else {
      window.localStorage.removeItem(key);
    }
  } catch {
  }
}
function createSupportClient(opts) {
  const baseUrl = opts.apiBase.replace(/\/+$/, "");
  const slug = opts.portalSlug.trim();
  const basePath = `${baseUrl}/v1/support/public/${encodeURIComponent(slug)}`;
  const storageKey = `dispra.support_widget.session.${slug}.${opts.userKey || "anon"}`;
  const doFetch = opts.fetcher ?? ((input, init) => fetch(input, init));
  let memorySession = readStorage(storageKey);
  let inflightAuth = null;
  function setSession(next) {
    memorySession = next;
    writeStorage(storageKey, next);
  }
  function getSession() {
    if (memorySession) {
      if (memorySession.expires_at && Date.parse(memorySession.expires_at) <= Date.now()) {
        setSession(null);
        return null;
      }
      return memorySession;
    }
    const stored = readStorage(storageKey);
    memorySession = stored;
    return stored;
  }
  function errorFromPayload(status, payload, fallbackCode, fallbackMessage) {
    return new SupportApiError(
      status,
      payload.error?.code ?? fallbackCode,
      payload.error?.message ?? fallbackMessage,
      payload.error?.details
    );
  }
  async function parseApiError(res, fallbackCode, fallbackMessage) {
    const payload = await res.json().catch(() => ({}));
    return errorFromPayload(res.status, payload, fallbackCode, fallbackMessage);
  }
  async function request(subpath, init = {}) {
    const headers = {};
    if (init.body !== void 0) {
      headers["Content-Type"] = "application/json";
    }
    if (init.token) {
      headers["X-Support-Token"] = init.token;
    }
    const res = await doFetch(`${basePath}${subpath}`, {
      method: init.method ?? "GET",
      headers,
      credentials: "omit",
      signal: init.signal,
      body: init.body === void 0 ? void 0 : JSON.stringify(init.body)
    });
    if (res.status === 204) {
      return void 0;
    }
    const payload = await res.json().catch(() => ({}));
    if (!res.ok || payload.error) {
      throw errorFromPayload(res.status, payload, "request_failed", "Something went wrong. Please try again.");
    }
    return payload.data;
  }
  async function sso(jwt) {
    const res = await request("/sso", {
      method: "POST",
      body: { token: jwt }
    });
    setSession({
      session_token: res.session_token,
      expires_at: res.expires_at,
      viewer: res.viewer
    });
    return res;
  }
  async function ensureSession() {
    const current = getSession();
    if (current) return current;
    const mintSsoToken = opts.getSsoToken;
    if (!mintSsoToken) {
      throw new SupportApiError(401, "sign_in_required", "Sign in to continue.");
    }
    if (!inflightAuth) {
      inflightAuth = (async () => {
        const jwt = await mintSsoToken();
        const res = await sso(jwt);
        return {
          session_token: res.session_token,
          expires_at: res.expires_at,
          viewer: res.viewer
        };
      })().finally(() => {
        inflightAuth = null;
      });
    }
    return inflightAuth;
  }
  async function withSession(fn) {
    const sess = await ensureSession();
    try {
      return await fn(sess.session_token);
    } catch (err) {
      const isAuthFailure = err instanceof SupportApiError && err.status === 401 && (err.code === "unauthorized" || err.code === "sign_in_required");
      if (!isAuthFailure || !opts.getSsoToken) {
        throw err;
      }
      setSession(null);
      const refreshed = await ensureSession();
      return fn(refreshed.session_token);
    }
  }
  return {
    portalSlug: slug,
    cachedSession: getSession,
    clearSession: () => setSession(null),
    ensureSession,
    withSession,
    portal: (token) => request("", { token }),
    sso,
    signout: async (token) => {
      await request("/signout", { method: "POST", token });
      setSession(null);
    },
    suggest: (query, signal) => {
      if (query.trim().length < 3) return Promise.resolve([]);
      return request(`/suggest?${new URLSearchParams({ q: query })}`, { signal });
    },
    createRequest: (body, token) => request("/requests", {
      method: "POST",
      token,
      body: { ...body, website: body.website ?? "" }
    }),
    listRequests: (token) => request("/requests", { token }),
    getRequest: (number, token) => request(`/requests/${number}`, { token }),
    sendMessage: (number, body, token) => request(`/requests/${number}/messages`, {
      method: "POST",
      token,
      body
    }),
    solveRequest: (number, token) => request(`/requests/${number}/solve`, { method: "POST", token }),
    reopenRequest: (number, token) => request(`/requests/${number}/reopen`, { method: "POST", token }),
    rateRequest: (number, score, comment, token) => request(`/requests/${number}/rating`, {
      method: "POST",
      token,
      body: { score, comment: comment.trim() || void 0 }
    }),
    uploadAttachment: async (file, token) => {
      const filename = file.name || "attachment.png";
      const contentType = resolveContentType(file, filename);
      const slot = await request("/attachments", {
        method: "POST",
        token,
        body: { filename, content_type: contentType, size: file.size }
      });
      const headers = { "Content-Type": contentType };
      if (token) headers["X-Support-Token"] = token;
      let upRes;
      try {
        upRes = await doFetch(`${basePath}/attachments/${encodeURIComponent(slot.attachment_id)}/upload`, {
          method: "POST",
          credentials: "omit",
          headers,
          body: file
        });
      } catch {
        throw new Error("Could not upload that file. Check your connection and try again.");
      }
      if (!upRes.ok) {
        throw await parseApiError(upRes, "upload_failed", "Could not upload that file.");
      }
      return {
        id: slot.attachment_id,
        filename,
        content_type: contentType,
        size: file.size
      };
    },
    attachmentDownloadUrl: async (number, attachmentId, token) => {
      const res = await request(`/requests/${number}/attachments/${attachmentId}`, { token });
      return res.url;
    }
  };
}

// src/format.ts
var ATTACHMENT_ACCEPT = "image/*,.txt,.log,.json,.pdf,.csv";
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
  return /* @__PURE__ */ jsxRuntime.jsxs("svg", { ...svgBase(size, props), children: [
    /* @__PURE__ */ jsxRuntime.jsx("circle", { cx: "12", cy: "12", r: "9" }),
    /* @__PURE__ */ jsxRuntime.jsx("circle", { cx: "12", cy: "12", r: "3.8" }),
    /* @__PURE__ */ jsxRuntime.jsx("path", { d: "m6.3 6.3 2.9 2.9M14.8 14.8l2.9 2.9M17.7 6.3l-2.9 2.9M9.2 14.8l-2.9 2.9" })
  ] });
}
function CloseIcon({ size = 16, ...props }) {
  return /* @__PURE__ */ jsxRuntime.jsx("svg", { ...svgBase(size, props), children: /* @__PURE__ */ jsxRuntime.jsx("path", { d: "M18 6 6 18M6 6l12 12" }) });
}
function PaperclipIcon({ size = 14, ...props }) {
  return /* @__PURE__ */ jsxRuntime.jsx("svg", { ...svgBase(size, props), children: /* @__PURE__ */ jsxRuntime.jsx("path", { d: "m21.44 11.05-9.19 9.19a6 6 0 0 1-8.49-8.49l8.57-8.57A4 4 0 1 1 18 8.84l-8.59 8.57a2 2 0 0 1-2.83-2.83l8.49-8.48" }) });
}
function ExternalLinkIcon({ size = 14, ...props }) {
  return /* @__PURE__ */ jsxRuntime.jsxs("svg", { ...svgBase(size, props), children: [
    /* @__PURE__ */ jsxRuntime.jsx("path", { d: "M14 4h6v6" }),
    /* @__PURE__ */ jsxRuntime.jsx("path", { d: "M10 14 20 4" }),
    /* @__PURE__ */ jsxRuntime.jsx("path", { d: "M18 13v6a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h6" })
  ] });
}
function ArrowLeftIcon({ size = 15, ...props }) {
  return /* @__PURE__ */ jsxRuntime.jsx("svg", { ...svgBase(size, props), children: /* @__PURE__ */ jsxRuntime.jsx("path", { d: "M19 12H5M12 19l-7-7 7-7" }) });
}
function CheckCircleIcon({ size = 20, ...props }) {
  return /* @__PURE__ */ jsxRuntime.jsxs("svg", { ...svgBase(size, props), children: [
    /* @__PURE__ */ jsxRuntime.jsx("circle", { cx: "12", cy: "12", r: "9" }),
    /* @__PURE__ */ jsxRuntime.jsx("path", { d: "m8.5 12.2 2.4 2.4 4.8-5.1" })
  ] });
}
function DocIcon({ size = 14, ...props }) {
  return /* @__PURE__ */ jsxRuntime.jsxs("svg", { ...svgBase(size, props), children: [
    /* @__PURE__ */ jsxRuntime.jsx("path", { d: "M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" }),
    /* @__PURE__ */ jsxRuntime.jsx("path", { d: "M14 3v5h5M9 13h6M9 17h4" })
  ] });
}
function StarIcon({ size = 16, filled = false, ...props }) {
  return /* @__PURE__ */ jsxRuntime.jsx("svg", { ...svgBase(size, { ...props, fill: filled ? "currentColor" : "none" }), children: /* @__PURE__ */ jsxRuntime.jsx("path", { d: "m12 3.4 2.6 5.3 5.9.8-4.2 4.1 1 5.9-5.3-2.8-5.3 2.8 1-5.9-4.2-4.1 5.9-.8z" }) });
}
function useAttachmentUpload(uploadFile) {
  const [attachments, setAttachments] = react.useState([]);
  const [uploading, setUploading] = react.useState(false);
  const [uploadError, setUploadError] = react.useState("");
  const fileInputRef = react.useRef(null);
  async function uploadFiles(files) {
    const list = Array.from(files);
    if (list.length === 0) return;
    setUploadError("");
    setUploading(true);
    try {
      const uploaded = [];
      for (const file of list) {
        uploaded.push(await uploadFile(file));
      }
      setAttachments((prev) => [...prev, ...uploaded]);
    } catch (err) {
      setUploadError(errorMessage(err));
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }
  function removeAttachment(id) {
    setAttachments((prev) => prev.filter((a) => a.id !== id));
  }
  function clearAttachments() {
    setAttachments([]);
  }
  function clearError() {
    setUploadError("");
  }
  return {
    attachments,
    uploading,
    uploadError,
    fileInputRef,
    uploadFiles,
    removeAttachment,
    clearAttachments,
    clearError
  };
}
function AttachmentChips({
  items,
  onRemove
}) {
  if (items.length === 0) return null;
  return /* @__PURE__ */ jsxRuntime.jsx("div", { className: "dsw-chips", children: items.map((a) => /* @__PURE__ */ jsxRuntime.jsxs("span", { className: "dsw-chip", title: a.filename, children: [
    /* @__PURE__ */ jsxRuntime.jsx("span", { children: a.filename }),
    /* @__PURE__ */ jsxRuntime.jsx("button", { type: "button", "aria-label": `Remove ${a.filename}`, onClick: () => onRemove(a.id), children: /* @__PURE__ */ jsxRuntime.jsx(CloseIcon, { size: 12 }) })
  ] }, a.id)) });
}
function CustomFormField({
  field,
  value,
  onChange
}) {
  const id = `dsw-field-${field.key}`;
  const label = /* @__PURE__ */ jsxRuntime.jsxs("label", { className: "dsw-label", htmlFor: id, children: [
    field.label,
    !field.required && /* @__PURE__ */ jsxRuntime.jsx("span", { className: "dsw-opt", children: " (optional)" })
  ] });
  if (field.type === "select" && field.options && field.options.length > 0) {
    return /* @__PURE__ */ jsxRuntime.jsxs("div", { className: "dsw-field", children: [
      label,
      /* @__PURE__ */ jsxRuntime.jsxs(
        "select",
        {
          id,
          className: "dsw-select",
          value,
          required: field.required,
          onChange: (e) => onChange(e.target.value),
          children: [
            /* @__PURE__ */ jsxRuntime.jsx("option", { value: "", children: "Select\u2026" }),
            field.options.map((opt) => /* @__PURE__ */ jsxRuntime.jsx("option", { value: opt, children: opt }, opt))
          ]
        }
      )
    ] });
  }
  return /* @__PURE__ */ jsxRuntime.jsxs("div", { className: "dsw-field", children: [
    label,
    /* @__PURE__ */ jsxRuntime.jsx(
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
function ReportView({
  client,
  portal,
  portalUrl,
  defaultTopic,
  user,
  contextEntries,
  contextNote,
  runAuthed,
  onSubmitted,
  onViewRequest
}) {
  const forms = portal?.forms ?? [];
  const impacts = portal?.impact_options?.length ? portal.impact_options : DEFAULT_IMPACT_OPTIONS;
  const needsManualIdentity = portal?.access_mode === "open" && !user?.email;
  const [email, setEmail] = react.useState(user?.email ?? "");
  const [name, setName] = react.useState(user?.name ?? "");
  const [subject, setSubject] = react.useState("");
  const [description, setDescription] = react.useState("");
  const [impact, setImpact] = react.useState("minor");
  const [topic, setTopic] = react.useState(() => pickInitialTopic(forms, defaultTopic));
  const topicInitializedRef = react.useRef(forms.length > 0);
  const [fields, setFields] = react.useState({});
  const [submitting, setSubmitting] = react.useState(false);
  const [error, setError] = react.useState("");
  const [showContext, setShowContext] = react.useState(false);
  const [suggestions, setSuggestions] = react.useState([]);
  const [created, setCreated] = react.useState(null);
  const {
    attachments,
    uploading,
    uploadError,
    fileInputRef,
    uploadFiles,
    removeAttachment,
    clearAttachments,
    clearError: clearUploadError
  } = useAttachmentUpload((file) => runAuthed((tok) => client.uploadAttachment(file, tok)));
  react.useEffect(() => {
    if (forms.length > 0 && !topicInitializedRef.current) {
      topicInitializedRef.current = true;
      setTopic(pickInitialTopic(forms, defaultTopic));
    }
  }, [forms, defaultTopic]);
  react.useEffect(() => {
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
  const activeForm = react.useMemo(() => forms.find((f) => f.topic === topic), [forms, topic]);
  const formFields = activeForm?.fields ?? [];
  function handlePaste(e) {
    const files = Array.from(e.clipboardData?.files ?? []);
    if (files.length > 0) {
      e.preventDefault();
      setError("");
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
    clearUploadError();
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
        attachment_ids: attachments.length > 0 ? attachments.map((a) => a.id) : void 0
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
    return /* @__PURE__ */ jsxRuntime.jsxs("div", { className: "dsw-done", children: [
      /* @__PURE__ */ jsxRuntime.jsx("div", { className: "dsw-done-ico", children: /* @__PURE__ */ jsxRuntime.jsx(CheckCircleIcon, { size: 20 }) }),
      /* @__PURE__ */ jsxRuntime.jsxs("h3", { children: [
        "Request #",
        created.number,
        " received"
      ] }),
      /* @__PURE__ */ jsxRuntime.jsxs("p", { children: [
        "We've logged your report with our support team.",
        replyWindow ? ` ${replyWindow}` : ""
      ] }),
      /* @__PURE__ */ jsxRuntime.jsxs("div", { className: "dsw-actions", style: { marginTop: 8 }, children: [
        /* @__PURE__ */ jsxRuntime.jsx("button", { type: "button", className: "dsw-btn", onClick: () => setCreated(null), children: "Report another" }),
        /* @__PURE__ */ jsxRuntime.jsx(
          "button",
          {
            type: "button",
            className: "dsw-btn dsw-btn--primary",
            onClick: () => onViewRequest(created),
            children: "View request"
          }
        )
      ] })
    ] });
  }
  const displayError = error || uploadError;
  return /* @__PURE__ */ jsxRuntime.jsxs("form", { className: "dsw-stack", onSubmit: (e) => void handleSubmit(e), children: [
    needsManualIdentity && /* @__PURE__ */ jsxRuntime.jsxs("div", { className: "dsw-grid2", children: [
      /* @__PURE__ */ jsxRuntime.jsxs("div", { className: "dsw-field", children: [
        /* @__PURE__ */ jsxRuntime.jsx("label", { className: "dsw-label", htmlFor: "dsw-email", children: "Email" }),
        /* @__PURE__ */ jsxRuntime.jsx(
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
      /* @__PURE__ */ jsxRuntime.jsxs("div", { className: "dsw-field", children: [
        /* @__PURE__ */ jsxRuntime.jsxs("label", { className: "dsw-label", htmlFor: "dsw-name", children: [
          "Name ",
          /* @__PURE__ */ jsxRuntime.jsx("span", { className: "dsw-opt", children: "(optional)" })
        ] }),
        /* @__PURE__ */ jsxRuntime.jsx(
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
    /* @__PURE__ */ jsxRuntime.jsxs("div", { className: "dsw-field", children: [
      /* @__PURE__ */ jsxRuntime.jsx("label", { className: "dsw-label", htmlFor: "dsw-subject", children: "Subject" }),
      /* @__PURE__ */ jsxRuntime.jsx(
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
    suggestions.length > 0 && /* @__PURE__ */ jsxRuntime.jsxs("div", { className: "dsw-suggest", role: "region", "aria-label": "Related help articles", children: [
      /* @__PURE__ */ jsxRuntime.jsx("div", { className: "dsw-suggest-title", children: "Related articles" }),
      suggestions.map((doc) => {
        const href = portalUrl ? `${portalUrl.replace(/\/+$/, "")}/docs/${encodeURIComponent(doc.slug)}` : void 0;
        return /* @__PURE__ */ jsxRuntime.jsxs(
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
              /* @__PURE__ */ jsxRuntime.jsx(DocIcon, { size: 14 }),
              /* @__PURE__ */ jsxRuntime.jsxs("div", { children: [
                /* @__PURE__ */ jsxRuntime.jsx("b", { children: doc.title }),
                doc.snippet && /* @__PURE__ */ jsxRuntime.jsx("span", { children: doc.snippet })
              ] })
            ]
          },
          doc.slug
        );
      })
    ] }),
    /* @__PURE__ */ jsxRuntime.jsxs("div", { className: "dsw-field", children: [
      /* @__PURE__ */ jsxRuntime.jsx("label", { className: "dsw-label", htmlFor: "dsw-description", children: "What happened?" }),
      /* @__PURE__ */ jsxRuntime.jsx(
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
    /* @__PURE__ */ jsxRuntime.jsxs("div", { className: "dsw-grid2", children: [
      /* @__PURE__ */ jsxRuntime.jsxs("div", { className: "dsw-field", children: [
        /* @__PURE__ */ jsxRuntime.jsx("label", { className: "dsw-label", htmlFor: "dsw-impact", children: "Impact" }),
        /* @__PURE__ */ jsxRuntime.jsx(
          "select",
          {
            id: "dsw-impact",
            className: "dsw-select",
            value: impact,
            onChange: (e) => setImpact(e.target.value),
            children: impacts.map((opt) => /* @__PURE__ */ jsxRuntime.jsx("option", { value: opt.code, children: opt.label }, opt.code))
          }
        )
      ] }),
      forms.length > 0 && /* @__PURE__ */ jsxRuntime.jsxs("div", { className: "dsw-field", children: [
        /* @__PURE__ */ jsxRuntime.jsx("label", { className: "dsw-label", htmlFor: "dsw-topic", children: "Topic" }),
        /* @__PURE__ */ jsxRuntime.jsxs(
          "select",
          {
            id: "dsw-topic",
            className: "dsw-select",
            value: topic,
            onChange: (e) => setTopic(e.target.value),
            children: [
              forms.map((f) => /* @__PURE__ */ jsxRuntime.jsx("option", { value: f.topic, children: f.topic }, f.topic)),
              /* @__PURE__ */ jsxRuntime.jsx("option", { value: "", children: "Other (optional)" })
            ]
          }
        )
      ] })
    ] }),
    formFields.map((field) => /* @__PURE__ */ jsxRuntime.jsx(
      CustomFormField,
      {
        field,
        value: fields[field.key] ?? "",
        onChange: (next) => setFields((prev) => ({ ...prev, [field.key]: next }))
      },
      field.key
    )),
    /* @__PURE__ */ jsxRuntime.jsxs("div", { className: "dsw-attach-row", children: [
      /* @__PURE__ */ jsxRuntime.jsx(
        "input",
        {
          ref: fileInputRef,
          type: "file",
          multiple: true,
          accept: ATTACHMENT_ACCEPT,
          style: { display: "none" },
          onChange: (e) => {
            if (e.target.files) {
              setError("");
              void uploadFiles(e.target.files);
            }
          }
        }
      ),
      /* @__PURE__ */ jsxRuntime.jsxs(
        "button",
        {
          type: "button",
          className: "dsw-attach-btn",
          disabled: uploading,
          onClick: () => fileInputRef.current?.click(),
          children: [
            /* @__PURE__ */ jsxRuntime.jsx(PaperclipIcon, { size: 14 }),
            uploading ? "Uploading\u2026" : "Attach screenshot or file"
          ]
        }
      ),
      /* @__PURE__ */ jsxRuntime.jsx(AttachmentChips, { items: attachments, onRemove: removeAttachment })
    ] }),
    contextEntries.length > 0 && /* @__PURE__ */ jsxRuntime.jsxs("div", { children: [
      /* @__PURE__ */ jsxRuntime.jsxs("div", { className: "dsw-ctx-line", children: [
        /* @__PURE__ */ jsxRuntime.jsx("span", { children: contextNote }),
        /* @__PURE__ */ jsxRuntime.jsx(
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
      showContext && /* @__PURE__ */ jsxRuntime.jsx("div", { className: "dsw-ctx-box", style: { marginTop: 6 }, children: contextEntries.map(([k, v]) => /* @__PURE__ */ jsxRuntime.jsxs("div", { children: [
        /* @__PURE__ */ jsxRuntime.jsxs("strong", { children: [
          k,
          ":"
        ] }),
        " ",
        v
      ] }, k)) })
    ] }),
    displayError && /* @__PURE__ */ jsxRuntime.jsx("div", { className: "dsw-error", role: "alert", children: displayError }),
    /* @__PURE__ */ jsxRuntime.jsx("div", { className: "dsw-actions", children: /* @__PURE__ */ jsxRuntime.jsx("button", { type: "submit", className: "dsw-btn dsw-btn--primary", disabled: submitting || uploading, children: submitting ? "Sending\u2026" : "Send report" }) })
  ] });
}
function ThreadView({
  client,
  detail,
  runAuthed,
  onBack,
  onReload
}) {
  const [reply, setReply] = react.useState("");
  const [sending, setSending] = react.useState(false);
  const [acting, setActing] = react.useState(false);
  const [score, setScore] = react.useState(detail.rating?.score ?? 0);
  const [comment, setComment] = react.useState(detail.rating?.comment ?? "");
  const [ratingSaved, setRatingSaved] = react.useState(Boolean(detail.rating));
  const [error, setError] = react.useState("");
  const {
    attachments,
    uploading,
    uploadError,
    fileInputRef,
    uploadFiles,
    removeAttachment,
    clearAttachments,
    clearError: clearUploadError
  } = useAttachmentUpload((file) => runAuthed((tok) => client.uploadAttachment(file, tok)));
  react.useEffect(() => {
    setScore(detail.rating?.score ?? 0);
    setComment(detail.rating?.comment ?? "");
    setRatingSaved(Boolean(detail.rating));
  }, [detail.number, detail.rating]);
  async function sendReply(e) {
    e.preventDefault();
    if (!reply.trim() || sending || uploading) return;
    setError("");
    clearUploadError();
    setSending(true);
    try {
      await runAuthed(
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
      clearAttachments();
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
      await runAuthed(fn);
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
      await runAuthed((tok) => client.rateRequest(detail.number, nextScore, comment, tok));
      setRatingSaved(true);
      await onReload();
    } catch (err) {
      setError(errorMessage(err));
    }
  }
  async function downloadAttachment(aid) {
    try {
      const url = await runAuthed((tok) => client.attachmentDownloadUrl(detail.number, aid, tok));
      window.open(url, "_blank", "noopener,noreferrer");
    } catch (err) {
      setError(errorMessage(err));
    }
  }
  const canRate = detail.state === "solved" || detail.state === "closed";
  const displayError = error || uploadError;
  return /* @__PURE__ */ jsxRuntime.jsxs("div", { className: "dsw-stack", children: [
    /* @__PURE__ */ jsxRuntime.jsxs("button", { type: "button", className: "dsw-back", onClick: onBack, children: [
      /* @__PURE__ */ jsxRuntime.jsx(ArrowLeftIcon, { size: 14 }),
      "All requests"
    ] }),
    /* @__PURE__ */ jsxRuntime.jsxs("div", { className: "dsw-thread-head", children: [
      /* @__PURE__ */ jsxRuntime.jsxs("div", { className: "dsw-req-top", children: [
        /* @__PURE__ */ jsxRuntime.jsxs("span", { className: "dsw-req-num", children: [
          "#",
          detail.number
        ] }),
        /* @__PURE__ */ jsxRuntime.jsx("span", { className: pillClass(detail.state), children: detail.state_label })
      ] }),
      /* @__PURE__ */ jsxRuntime.jsx("h3", { children: detail.subject })
    ] }),
    /* @__PURE__ */ jsxRuntime.jsx("div", { className: "dsw-msgs", children: detail.messages.map((m) => /* @__PURE__ */ jsxRuntime.jsxs("div", { className: `dsw-msg${m.from === "support" ? " dsw-msg--support" : ""}`, children: [
      /* @__PURE__ */ jsxRuntime.jsxs("div", { className: "dsw-msg-head", children: [
        /* @__PURE__ */ jsxRuntime.jsx("strong", { children: m.from === "you" ? "You" : m.author_name || "Support" }),
        /* @__PURE__ */ jsxRuntime.jsx("span", { children: formatRelative(m.created_at) })
      ] }),
      /* @__PURE__ */ jsxRuntime.jsx("div", { className: "dsw-msg-body", children: m.body }),
      m.attachments.length > 0 && /* @__PURE__ */ jsxRuntime.jsx("div", { className: "dsw-msg-files", children: m.attachments.map((a) => /* @__PURE__ */ jsxRuntime.jsxs(
        "button",
        {
          type: "button",
          className: "dsw-msg-file",
          onClick: () => void downloadAttachment(a.id),
          children: [
            /* @__PURE__ */ jsxRuntime.jsx(PaperclipIcon, { size: 12 }),
            a.filename
          ]
        },
        a.id
      )) })
    ] }, m.id)) }),
    detail.can_reply && /* @__PURE__ */ jsxRuntime.jsxs("form", { className: "dsw-stack", onSubmit: (e) => void sendReply(e), children: [
      /* @__PURE__ */ jsxRuntime.jsx(
        "textarea",
        {
          className: "dsw-textarea",
          style: { minHeight: 74 },
          placeholder: "Write a reply\u2026",
          value: reply,
          onChange: (e) => setReply(e.target.value)
        }
      ),
      /* @__PURE__ */ jsxRuntime.jsx(
        "input",
        {
          ref: fileInputRef,
          type: "file",
          multiple: true,
          accept: ATTACHMENT_ACCEPT,
          style: { display: "none" },
          onChange: (e) => {
            if (e.target.files) {
              setError("");
              void uploadFiles(e.target.files);
            }
          }
        }
      ),
      /* @__PURE__ */ jsxRuntime.jsx(AttachmentChips, { items: attachments, onRemove: removeAttachment }),
      /* @__PURE__ */ jsxRuntime.jsxs("div", { className: "dsw-actions", style: { justifyContent: "space-between" }, children: [
        /* @__PURE__ */ jsxRuntime.jsxs("div", { style: { display: "flex", gap: 6, flexWrap: "wrap" }, children: [
          /* @__PURE__ */ jsxRuntime.jsxs(
            "button",
            {
              type: "button",
              className: "dsw-attach-btn",
              disabled: uploading,
              onClick: () => fileInputRef.current?.click(),
              children: [
                /* @__PURE__ */ jsxRuntime.jsx(PaperclipIcon, { size: 13 }),
                uploading ? "Uploading\u2026" : "Attach"
              ]
            }
          ),
          detail.can_solve && /* @__PURE__ */ jsxRuntime.jsx(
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
        /* @__PURE__ */ jsxRuntime.jsx(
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
    !detail.can_reply && detail.can_reopen && /* @__PURE__ */ jsxRuntime.jsx("div", { className: "dsw-actions", style: { justifyContent: "flex-start" }, children: /* @__PURE__ */ jsxRuntime.jsx(
      "button",
      {
        type: "button",
        className: "dsw-btn dsw-btn--sm",
        disabled: acting,
        onClick: () => void handleStateAction((tok) => client.reopenRequest(detail.number, tok)),
        children: "Reopen request"
      }
    ) }),
    canRate && /* @__PURE__ */ jsxRuntime.jsxs("div", { className: "dsw-rate-box", children: [
      /* @__PURE__ */ jsxRuntime.jsx("div", { className: "dsw-label", children: "How was our support?" }),
      /* @__PURE__ */ jsxRuntime.jsx("div", { className: "dsw-stars", role: "group", "aria-label": "Rate support from 1 to 5 stars", children: [1, 2, 3, 4, 5].map((n) => /* @__PURE__ */ jsxRuntime.jsx(
        "button",
        {
          type: "button",
          className: `dsw-star${n <= score ? " dsw-star--on" : ""}`,
          "aria-label": `Rate ${n} star${n === 1 ? "" : "s"}`,
          "aria-pressed": n === score,
          onClick: () => void submitRating(n),
          children: /* @__PURE__ */ jsxRuntime.jsx(StarIcon, { size: 18, filled: n <= score })
        },
        n
      )) }),
      score > 0 && /* @__PURE__ */ jsxRuntime.jsxs("div", { className: "dsw-actions", style: { justifyContent: "space-between" }, children: [
        /* @__PURE__ */ jsxRuntime.jsx(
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
        /* @__PURE__ */ jsxRuntime.jsx(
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
    displayError && /* @__PURE__ */ jsxRuntime.jsx("div", { className: "dsw-error", role: "alert", children: displayError })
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
  const hasSso = Boolean(getSsoToken);
  const getSsoTokenRef = react.useRef(getSsoToken);
  getSsoTokenRef.current = getSsoToken;
  const client = react.useMemo(
    () => createSupportClient({
      apiBase,
      portalSlug,
      getSsoToken: hasSso ? () => getSsoTokenRef.current ? getSsoTokenRef.current() : Promise.reject(new Error("Sign in to continue.")) : void 0,
      userKey
    }),
    [apiBase, portalSlug, hasSso, userKey]
  );
  const [open, setOpen] = react.useState(false);
  const [view, setView] = react.useState({ kind: "report" });
  const [portal, setPortal] = react.useState(null);
  const [viewer, setViewer] = react.useState(() => client.cachedSession()?.viewer ?? null);
  const [requests, setRequests] = react.useState([]);
  const [loadingList, setLoadingList] = react.useState(false);
  const [initError, setInitError] = react.useState("");
  const [contextEntries, setContextEntries] = react.useState([]);
  const triggerRef = react.useRef(null);
  const reqSeqRef = react.useRef(0);
  const ticketTokensRef = react.useRef({});
  const selectView = react.useCallback((next) => {
    reqSeqRef.current += 1;
    setView(next);
  }, []);
  const requiresSession = portal?.access_mode === "signed_in" || hasSso;
  const runAuthed = react.useCallback(
    async (fn) => {
      if (requiresSession) {
        const out = await client.withSession((tok) => fn(tok));
        const latest = client.cachedSession()?.viewer;
        if (latest) setViewer(latest);
        return out;
      }
      return fn(client.cachedSession()?.session_token);
    },
    [client, requiresSession]
  );
  const runForTicket = react.useCallback(
    async (num, fn) => {
      if (requiresSession) {
        const out = await client.withSession(fn);
        const latest = client.cachedSession()?.viewer;
        if (latest) setViewer(latest);
        return out;
      }
      const tok = ticketTokensRef.current[num] ?? client.cachedSession()?.session_token;
      if (tok) return fn(tok);
      return client.withSession(fn);
    },
    [client, requiresSession]
  );
  const loadRequests = react.useCallback(async () => {
    setLoadingList(true);
    try {
      const rows = await runAuthed((tok) => tok ? client.listRequests(tok) : Promise.resolve([]));
      setRequests(rows ?? []);
    } catch (err) {
      if (requiresSession) setInitError(errorMessage(err));
    } finally {
      setLoadingList(false);
    }
  }, [client, requiresSession, runAuthed]);
  const openThread = react.useCallback(
    async (num, ticketToken) => {
      if (ticketToken) ticketTokensRef.current[num] = ticketToken;
      const seq = ++reqSeqRef.current;
      setView(
        (prev) => prev.kind === "thread" && prev.number === num && prev.status === "ready" ? prev : { kind: "thread", number: num, status: "loading" }
      );
      try {
        const d = await runForTicket(num, (tok) => client.getRequest(num, tok));
        if (seq !== reqSeqRef.current) return;
        setView({ kind: "thread", number: num, status: "ready", detail: d });
      } catch (err) {
        if (seq !== reqSeqRef.current) return;
        setView({ kind: "thread", number: num, status: "error", message: errorMessage(err) });
      }
    },
    [client, runForTicket]
  );
  react.useEffect(() => {
    ticketTokensRef.current = {};
    setPortal(null);
    setViewer(client.cachedSession()?.viewer ?? null);
    setRequests([]);
    selectView({ kind: "report" });
    setInitError("");
    setLoadingList(false);
  }, [client, selectView]);
  react.useEffect(() => {
    if (!open) {
      reqSeqRef.current += 1;
      return;
    }
    setContextEntries(formatContextEntries(getContext?.()));
  }, [open, getContext]);
  react.useEffect(() => {
    if (!open) return;
    let active = true;
    setInitError("");
    void (async () => {
      try {
        const cachedTok = client.cachedSession()?.session_token;
        const info = await client.portal(cachedTok);
        if (!active) return;
        setPortal(info);
        if (info.viewer) setViewer(info.viewer);
        if (info.access_mode === "signed_in" || hasSso) {
          const rows = await client.withSession((tok) => client.listRequests(tok));
          if (!active) return;
          const latest = client.cachedSession()?.viewer;
          if (latest) setViewer(latest);
          setRequests(rows ?? []);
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
  }, [open, client, hasSso]);
  react.useEffect(() => {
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
  const openRequestsCount = react.useMemo(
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
  const activeTab = view.kind === "report" ? "report" : "requests";
  return /* @__PURE__ */ jsxRuntime.jsxs("div", { className: "dsw-root", style: rootStyle, children: [
    open && /* @__PURE__ */ jsxRuntime.jsxs(jsxRuntime.Fragment, { children: [
      /* @__PURE__ */ jsxRuntime.jsx(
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
      /* @__PURE__ */ jsxRuntime.jsxs("section", { className: "dsw-panel", role: "dialog", "aria-modal": "true", "aria-label": label, children: [
        /* @__PURE__ */ jsxRuntime.jsxs("header", { className: "dsw-head", children: [
          /* @__PURE__ */ jsxRuntime.jsxs("div", { className: "dsw-head-title", children: [
            /* @__PURE__ */ jsxRuntime.jsx("h2", { children: portal?.name ? `${portal.name} Support` : "Support" }),
            signedInSubtitle && /* @__PURE__ */ jsxRuntime.jsx("p", { className: "dsw-head-sub", children: signedInSubtitle })
          ] }),
          portalUrl && /* @__PURE__ */ jsxRuntime.jsx(
            "a",
            {
              className: "dsw-icon-btn",
              href: portalUrl,
              target: "_blank",
              rel: "noopener noreferrer",
              "aria-label": "Open support portal",
              title: "Open support portal",
              children: /* @__PURE__ */ jsxRuntime.jsx(ExternalLinkIcon, { size: 15 })
            }
          ),
          /* @__PURE__ */ jsxRuntime.jsx(
            "button",
            {
              type: "button",
              className: "dsw-icon-btn",
              "aria-label": "Close support",
              onClick: () => {
                setOpen(false);
                triggerRef.current?.focus();
              },
              children: /* @__PURE__ */ jsxRuntime.jsx(CloseIcon, { size: 16 })
            }
          )
        ] }),
        /* @__PURE__ */ jsxRuntime.jsxs("div", { className: "dsw-tabs", role: "tablist", children: [
          /* @__PURE__ */ jsxRuntime.jsx(
            "button",
            {
              type: "button",
              role: "tab",
              className: "dsw-tab",
              "aria-selected": activeTab === "report",
              onClick: () => selectView({ kind: "report" }),
              children: "Report an issue"
            }
          ),
          /* @__PURE__ */ jsxRuntime.jsxs(
            "button",
            {
              type: "button",
              role: "tab",
              className: "dsw-tab",
              "aria-selected": activeTab === "requests",
              onClick: () => {
                selectView({ kind: "list" });
                void loadRequests();
              },
              children: [
                "My requests",
                openRequestsCount > 0 && /* @__PURE__ */ jsxRuntime.jsx("span", { className: "dsw-count", children: openRequestsCount })
              ]
            }
          )
        ] }),
        /* @__PURE__ */ jsxRuntime.jsxs("div", { className: "dsw-body", children: [
          initError && /* @__PURE__ */ jsxRuntime.jsx("div", { className: "dsw-error", role: "alert", style: { marginBottom: 12 }, children: initError }),
          view.kind === "report" && /* @__PURE__ */ jsxRuntime.jsx(
            ReportView,
            {
              client,
              portal,
              portalUrl,
              defaultTopic,
              user,
              contextEntries,
              contextNote,
              runAuthed,
              onSubmitted: (created) => {
                if (created.ticket_token) {
                  ticketTokensRef.current[created.number] = created.ticket_token;
                }
                void loadRequests();
              },
              onViewRequest: (created) => {
                void openThread(created.number, created.ticket_token);
              }
            },
            `${portalSlug}:${userKey ?? "anon"}`
          ),
          view.kind === "thread" && view.status === "loading" && /* @__PURE__ */ jsxRuntime.jsx("div", { className: "dsw-empty", children: /* @__PURE__ */ jsxRuntime.jsxs("p", { children: [
            "Loading request #",
            view.number,
            "\u2026"
          ] }) }),
          view.kind === "thread" && view.status === "error" && /* @__PURE__ */ jsxRuntime.jsxs("div", { className: "dsw-stack", children: [
            /* @__PURE__ */ jsxRuntime.jsx("div", { className: "dsw-error", role: "alert", children: view.message }),
            /* @__PURE__ */ jsxRuntime.jsx("div", { className: "dsw-actions", style: { justifyContent: "flex-start" }, children: /* @__PURE__ */ jsxRuntime.jsx(
              "button",
              {
                type: "button",
                className: "dsw-btn dsw-btn--sm",
                onClick: () => {
                  selectView({ kind: "list" });
                  void loadRequests();
                },
                children: "All requests"
              }
            ) })
          ] }),
          view.kind === "thread" && view.status === "ready" && /* @__PURE__ */ jsxRuntime.jsx(
            ThreadView,
            {
              client,
              detail: view.detail,
              runAuthed: (fn) => runForTicket(view.detail.number, fn),
              onBack: () => {
                selectView({ kind: "list" });
                void loadRequests();
              },
              onReload: () => openThread(view.detail.number)
            }
          ),
          view.kind === "list" && (loadingList && requests.length === 0 ? /* @__PURE__ */ jsxRuntime.jsx("div", { className: "dsw-empty", children: /* @__PURE__ */ jsxRuntime.jsx("p", { children: "Loading your requests\u2026" }) }) : requests.length === 0 ? /* @__PURE__ */ jsxRuntime.jsxs("div", { className: "dsw-empty", children: [
            /* @__PURE__ */ jsxRuntime.jsx("p", { children: "You haven't sent any support requests yet." }),
            /* @__PURE__ */ jsxRuntime.jsx(
              "button",
              {
                type: "button",
                className: "dsw-btn dsw-btn--sm",
                onClick: () => selectView({ kind: "report" }),
                children: "Report an issue"
              }
            )
          ] }) : /* @__PURE__ */ jsxRuntime.jsx("div", { className: "dsw-req-list", children: requests.map((r) => /* @__PURE__ */ jsxRuntime.jsxs(
            "button",
            {
              type: "button",
              className: "dsw-req-row",
              onClick: () => void openThread(r.number),
              children: [
                /* @__PURE__ */ jsxRuntime.jsxs("div", { className: "dsw-req-top", children: [
                  /* @__PURE__ */ jsxRuntime.jsxs("span", { className: "dsw-req-num", children: [
                    "#",
                    r.number
                  ] }),
                  /* @__PURE__ */ jsxRuntime.jsx("span", { className: pillClass(r.state), children: r.state_label })
                ] }),
                /* @__PURE__ */ jsxRuntime.jsx("div", { className: "dsw-req-subj", children: r.subject }),
                /* @__PURE__ */ jsxRuntime.jsxs("div", { className: "dsw-req-meta", children: [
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
    /* @__PURE__ */ jsxRuntime.jsx(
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
        children: open ? /* @__PURE__ */ jsxRuntime.jsx(CloseIcon, { size: 17 }) : triggerIcon ?? /* @__PURE__ */ jsxRuntime.jsx(LifebuoyIcon, { size: 18 })
      }
    )
  ] });
}

exports.LifebuoyIcon = LifebuoyIcon;
exports.SupportApiError = SupportApiError;
exports.SupportWidget = SupportWidget;
exports.createSupportClient = createSupportClient;
//# sourceMappingURL=index.cjs.map
//# sourceMappingURL=index.cjs.map