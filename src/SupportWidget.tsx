import { type CSSProperties, type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createSupportClient } from "./client";
import { errorMessage, formatContextEntries, formatRelative, pillClass } from "./format";
import { CloseIcon, ExternalLinkIcon, LifebuoyIcon } from "./icons";
import { ReportView } from "./ReportView";
import { ThreadView } from "./ThreadView";
import type { PortalInfo, PortalViewer, RequestDetail, RequestRow, SupportContextMap } from "./types";

export interface SupportWidgetProps {
  apiBase: string;
  portalSlug: string;
  getSsoToken?: () => Promise<string>;
  userKey?: string;
  user?: { email: string; name?: string };
  getContext?: () => SupportContextMap;
  contextNote?: string;
  defaultTopic?: string;
  portalUrl?: string;
  label?: string;
  triggerIcon?: ReactNode;
  bottom?: string;
  right?: string;
  mobileBottom?: string;
  mobileRight?: string;
  zIndex?: number;
}

type PanelView =
  | { kind: "report" }
  | { kind: "list" }
  | { kind: "thread"; number: number; status: "loading" }
  | { kind: "thread"; number: number; status: "ready"; detail: RequestDetail }
  | { kind: "thread"; number: number; status: "error"; message: string };

/**
 * Floating Customer Support trigger + popover (desktop) and bottom sheet (phone).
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
  const hasSso = Boolean(getSsoToken);
  const getSsoTokenRef = useRef(getSsoToken);
  getSsoTokenRef.current = getSsoToken;

  const client = useMemo(
    () =>
      createSupportClient({
        apiBase,
        portalSlug,
        getSsoToken: hasSso
          ? () =>
              getSsoTokenRef.current
                ? getSsoTokenRef.current()
                : Promise.reject(new Error("Sign in to continue."))
          : undefined,
        userKey,
      }),
    [apiBase, portalSlug, hasSso, userKey],
  );

  const [open, setOpen] = useState(false);
  const [view, setView] = useState<PanelView>({ kind: "report" });
  const [portal, setPortal] = useState<PortalInfo | null>(null);
  const [viewer, setViewer] = useState<PortalViewer | null>(() => client.cachedSession()?.viewer ?? null);
  const [requests, setRequests] = useState<RequestRow[]>([]);
  const [loadingList, setLoadingList] = useState(false);
  const [initError, setInitError] = useState("");
  const [contextEntries, setContextEntries] = useState<Array<[string, string]>>([]);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const reqSeqRef = useRef(0);
  const ticketTokensRef = useRef<Record<number, string>>({});

  const selectView = useCallback((next: PanelView) => {
    reqSeqRef.current += 1;
    setView(next);
  }, []);

  const requiresSession = portal?.access_mode === "signed_in" || hasSso;

  const runAuthed = useCallback(
    async <T,>(fn: (token?: string) => Promise<T>): Promise<T> => {
      if (requiresSession) {
        const out = await client.withSession((tok) => fn(tok));
        const latest = client.cachedSession()?.viewer;
        if (latest) setViewer(latest);
        return out;
      }
      return fn(client.cachedSession()?.session_token);
    },
    [client, requiresSession],
  );

  const runForTicket = useCallback(
    async <T,>(num: number, fn: (token: string) => Promise<T>): Promise<T> => {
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
    [client, requiresSession],
  );

  const loadRequests = useCallback(async () => {
    setLoadingList(true);
    try {
      const rows = await runAuthed((tok) => (tok ? client.listRequests(tok) : Promise.resolve([])));
      setRequests(rows ?? []);
    } catch (err) {
      if (requiresSession) setInitError(errorMessage(err));
    } finally {
      setLoadingList(false);
    }
  }, [client, requiresSession, runAuthed]);

  const openThread = useCallback(
    async (num: number, ticketToken?: string) => {
      if (ticketToken) ticketTokensRef.current[num] = ticketToken;
      const seq = ++reqSeqRef.current;
      setView((prev) =>
        prev.kind === "thread" && prev.number === num && prev.status === "ready"
          ? prev
          : { kind: "thread", number: num, status: "loading" },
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
    [client, runForTicket],
  );

  useEffect(() => {
    ticketTokensRef.current = {};
    setPortal(null);
    setViewer(client.cachedSession()?.viewer ?? null);
    setRequests([]);
    selectView({ kind: "report" });
    setInitError("");
    setLoadingList(false);
  }, [client, selectView]);

  useEffect(() => {
    if (!open) {
      reqSeqRef.current += 1;
      return;
    }
    setContextEntries(formatContextEntries(getContext?.()));
  }, [open, getContext]);

  useEffect(() => {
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
  const activeTab = view.kind === "report" ? "report" : "requests";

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
                aria-selected={activeTab === "report"}
                onClick={() => selectView({ kind: "report" })}
              >
                Report an issue
              </button>
              <button
                type="button"
                role="tab"
                className="dsw-tab"
                aria-selected={activeTab === "requests"}
                onClick={() => {
                  selectView({ kind: "list" });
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

              {view.kind === "report" && (
                <ReportView
                  key={`${portalSlug}:${userKey ?? "anon"}`}
                  client={client}
                  portal={portal}
                  portalUrl={portalUrl}
                  defaultTopic={defaultTopic}
                  user={user}
                  contextEntries={contextEntries}
                  contextNote={contextNote}
                  runAuthed={runAuthed}
                  onSubmitted={(created) => {
                    if (created.ticket_token) {
                      ticketTokensRef.current[created.number] = created.ticket_token;
                    }
                    void loadRequests();
                  }}
                  onViewRequest={(created) => {
                    void openThread(created.number, created.ticket_token);
                  }}
                />
              )}

              {view.kind === "thread" && view.status === "loading" && (
                <div className="dsw-empty">
                  <p>Loading request #{view.number}…</p>
                </div>
              )}

              {view.kind === "thread" && view.status === "error" && (
                <div className="dsw-stack">
                  <div className="dsw-error" role="alert">
                    {view.message}
                  </div>
                  <div className="dsw-actions" style={{ justifyContent: "flex-start" }}>
                    <button
                      type="button"
                      className="dsw-btn dsw-btn--sm"
                      onClick={() => {
                        selectView({ kind: "list" });
                        void loadRequests();
                      }}
                    >
                      All requests
                    </button>
                  </div>
                </div>
              )}

              {view.kind === "thread" && view.status === "ready" && (
                <ThreadView
                  client={client}
                  detail={view.detail}
                  runAuthed={(fn) => runForTicket(view.detail.number, fn)}
                  onBack={() => {
                    selectView({ kind: "list" });
                    void loadRequests();
                  }}
                  onReload={() => openThread(view.detail.number)}
                />
              )}

              {view.kind === "list" &&
                (loadingList && requests.length === 0 ? (
                  <div className="dsw-empty">
                    <p>Loading your requests…</p>
                  </div>
                ) : requests.length === 0 ? (
                  <div className="dsw-empty">
                    <p>You haven&apos;t sent any support requests yet.</p>
                    <button
                      type="button"
                      className="dsw-btn dsw-btn--sm"
                      onClick={() => selectView({ kind: "report" })}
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
                ))}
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
