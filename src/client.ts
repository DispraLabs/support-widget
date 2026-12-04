import type {
  CreatedRequest,
  DocSuggestion,
  NewRequestInput,
  PortalInfo,
  RequestDetail,
  RequestRow,
  SupportAttachment,
  SupportClientOptions,
  SupportMessage,
  SupportSSOSession,
} from "./types";

const EXTENSION_MIME: Record<string, string> = {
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
  zip: "application/zip",
};

function resolveContentType(file: File, filename: string): string {
  const explicit = file.type?.trim();
  if (explicit) return explicit;
  const dot = filename.lastIndexOf(".");
  if (dot >= 0) {
    const ext = filename.slice(dot + 1).toLowerCase();
    if (EXTENSION_MIME[ext]) return EXTENSION_MIME[ext];
  }
  return "application/octet-stream";
}

export class SupportApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public details?: Record<string, unknown>,
  ) {
    super(message);
    this.name = "SupportApiError";
  }
}

interface StoredSession {
  session_token: string;
  expires_at: string;
  viewer: SupportSSOSession["viewer"];
}

function readStorage(key: string): StoredSession | null {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredSession;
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

function writeStorage(key: string, value: StoredSession | null): void {
  try {
    if (value) {
      window.localStorage.setItem(key, JSON.stringify(value));
    } else {
      window.localStorage.removeItem(key);
    }
  } catch {
  }
}

export interface SupportClient {
  readonly portalSlug: string;
  cachedSession(): StoredSession | null;
  clearSession(): void;
  ensureSession(): Promise<StoredSession>;
  withSession<T>(fn: (token: string) => Promise<T>): Promise<T>;
  portal(token?: string): Promise<PortalInfo>;
  sso(jwt: string): Promise<SupportSSOSession>;
  signout(token: string): Promise<void>;
  suggest(query: string, signal?: AbortSignal): Promise<DocSuggestion[]>;
  createRequest(body: NewRequestInput, token?: string): Promise<CreatedRequest>;
  listRequests(token: string): Promise<RequestRow[]>;
  getRequest(number: number, token: string): Promise<RequestDetail>;
  sendMessage(number: number, body: { body: string; attachment_ids?: string[] }, token: string): Promise<SupportMessage>;
  solveRequest(number: number, token: string): Promise<void>;
  reopenRequest(number: number, token: string): Promise<void>;
  rateRequest(number: number, score: number, comment: string, token: string): Promise<void>;
  uploadAttachment(file: File, token?: string): Promise<SupportAttachment>;
  attachmentDownloadUrl(number: number, attachmentId: string, token: string): Promise<string>;
}

/**
 * Framework-agnostic client for Dispra Customer Support's public portal API (`/v1/support/public/{slug}/*`).
 *
 * Always uses `credentials: "omit"` and never sends `X-Workspace-Id` or cookies, matching the public CORS contract
 * (`Access-Control-Allow-Origin: *`).
 */
export function createSupportClient(opts: SupportClientOptions): SupportClient {
  const baseUrl = opts.apiBase.replace(/\/+$/, "");
  const slug = opts.portalSlug.trim();
  const basePath = `${baseUrl}/v1/support/public/${encodeURIComponent(slug)}`;
  const storageKey = `dispra.support_widget.session.${slug}.${opts.userKey || "anon"}`;
  const doFetch = opts.fetcher ?? ((input: RequestInfo | URL, init?: RequestInit) => fetch(input, init));

  let memorySession: StoredSession | null = readStorage(storageKey);
  let inflightAuth: Promise<StoredSession> | null = null;

  function setSession(next: StoredSession | null): void {
    memorySession = next;
    writeStorage(storageKey, next);
  }

  function getSession(): StoredSession | null {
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

  function errorFromPayload(
    status: number,
    payload: { error?: { code?: string; message?: string; details?: Record<string, unknown> } },
    fallbackCode: string,
    fallbackMessage: string,
  ): SupportApiError {
    return new SupportApiError(
      status,
      payload.error?.code ?? fallbackCode,
      payload.error?.message ?? fallbackMessage,
      payload.error?.details,
    );
  }

  async function parseApiError(res: Response, fallbackCode: string, fallbackMessage: string): Promise<SupportApiError> {
    const payload = (await res.json().catch(() => ({}))) as {
      error?: { code?: string; message?: string; details?: Record<string, unknown> };
    };
    return errorFromPayload(res.status, payload, fallbackCode, fallbackMessage);
  }

  async function request<T>(
    subpath: string,
    init: { method?: string; body?: unknown; token?: string; signal?: AbortSignal } = {},
  ): Promise<T> {
    const headers: Record<string, string> = {};
    if (init.body !== undefined) {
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
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
    });
    if (res.status === 204) {
      return undefined as T;
    }
    const payload = (await res.json().catch(() => ({}))) as {
      data?: T;
      error?: { code?: string; message?: string; details?: Record<string, unknown> };
    };
    if (!res.ok || payload.error) {
      throw errorFromPayload(res.status, payload, "request_failed", "Something went wrong. Please try again.");
    }
    return payload.data as T;
  }

  async function sso(jwt: string): Promise<SupportSSOSession> {
    const res = await request<SupportSSOSession>("/sso", {
      method: "POST",
      body: { token: jwt },
    });
    setSession({
      session_token: res.session_token,
      expires_at: res.expires_at,
      viewer: res.viewer,
    });
    return res;
  }

  async function ensureSession(): Promise<StoredSession> {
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
          viewer: res.viewer,
        };
      })().finally(() => {
        inflightAuth = null;
      });
    }
    return inflightAuth;
  }

  async function withSession<T>(fn: (token: string) => Promise<T>): Promise<T> {
    const sess = await ensureSession();
    try {
      return await fn(sess.session_token);
    } catch (err) {
      const isAuthFailure =
        err instanceof SupportApiError &&
        err.status === 401 &&
        (err.code === "unauthorized" || err.code === "sign_in_required");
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

    portal: (token?: string) => request<PortalInfo>("", { token }),
    sso,
    signout: async (token: string) => {
      await request<void>("/signout", { method: "POST", token });
      setSession(null);
    },
    suggest: (query: string, signal?: AbortSignal) => {
      if (query.trim().length < 3) return Promise.resolve([]);
      return request<DocSuggestion[]>(`/suggest?${new URLSearchParams({ q: query })}`, { signal });
    },
    createRequest: (body: NewRequestInput, token?: string) =>
      request<CreatedRequest>("/requests", {
        method: "POST",
        token,
        body: { ...body, website: body.website ?? "" },
      }),
    listRequests: (token: string) => request<RequestRow[]>("/requests", { token }),
    getRequest: (number: number, token: string) =>
      request<RequestDetail>(`/requests/${number}`, { token }),
    sendMessage: (number: number, body: { body: string; attachment_ids?: string[] }, token: string) =>
      request<SupportMessage>(`/requests/${number}/messages`, {
        method: "POST",
        token,
        body,
      }),
    solveRequest: (number: number, token: string) =>
      request<void>(`/requests/${number}/solve`, { method: "POST", token }),
    reopenRequest: (number: number, token: string) =>
      request<void>(`/requests/${number}/reopen`, { method: "POST", token }),
    rateRequest: (number: number, score: number, comment: string, token: string) =>
      request<void>(`/requests/${number}/rating`, {
        method: "POST",
        token,
        body: { score, comment: comment.trim() || undefined },
      }),
    uploadAttachment: async (file: File, token?: string): Promise<SupportAttachment> => {
      const filename = file.name || "attachment.png";
      const contentType = resolveContentType(file, filename);
      const slot = await request<{ attachment_id: string; upload_url: string }>("/attachments", {
        method: "POST",
        token,
        body: { filename, content_type: contentType, size: file.size },
      });
      const headers: Record<string, string> = { "Content-Type": contentType };
      if (token) headers["X-Support-Token"] = token;
      let upRes: Response;
      try {
        upRes = await doFetch(`${basePath}/attachments/${encodeURIComponent(slot.attachment_id)}/upload`, {
          method: "POST",
          credentials: "omit",
          headers,
          body: file,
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
        size: file.size,
      };
    },
    attachmentDownloadUrl: async (number: number, attachmentId: string, token: string): Promise<string> => {
      const res = await request<{ url: string }>(`/requests/${number}/attachments/${attachmentId}`, { token });
      return res.url;
    },
  };
}
