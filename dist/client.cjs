'use strict';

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

exports.SupportApiError = SupportApiError;
exports.createSupportClient = createSupportClient;
//# sourceMappingURL=client.cjs.map
//# sourceMappingURL=client.cjs.map