import { ReactNode } from 'react';

interface PortalField {
    id?: string;
    key: string;
    label: string;
    type: string;
    options?: string[] | null;
    required?: boolean;
    position?: number;
}
interface PortalDocRef {
    slug: string;
    title: string;
    updated_at: string;
}
interface PortalForm {
    topic: string;
    description?: string;
    fields?: PortalField[];
}
interface ImpactOption {
    code: string;
    label: string;
}
interface PortalViewer {
    name: string;
    email: string;
    company?: string | null;
}
interface PortalInfo {
    name: string;
    tagline?: string;
    brand?: {
        accent?: string;
        logo_url?: string;
        logo_key?: string;
        tagline?: string;
    };
    popular_docs: PortalDocRef[];
    forms: PortalForm[];
    impact_options: ImpactOption[];
    first_reply_minutes: number;
    access_mode?: "signed_in" | "open";
    signin_url?: string | null;
    viewer?: PortalViewer | null;
}
interface DocSuggestion {
    slug: string;
    title: string;
    snippet?: string;
}
interface SupportAttachment {
    id: string;
    filename: string;
    content_type: string;
    size: number;
}
type CustomerState = "new" | "open" | "pending" | "on_hold" | "solved" | "closed" | string;
interface RequestRow {
    number: number;
    subject: string;
    state: CustomerState;
    state_label: string;
    created_at: string;
    updated_at: string;
}
interface SupportMessage {
    id: string;
    from: "you" | "support";
    author_name: string;
    body: string;
    created_at: string;
    attachments: SupportAttachment[];
}
interface RequestDetail extends RequestRow {
    reopen_until?: string | null;
    can_reply: boolean;
    can_solve: boolean;
    can_reopen: boolean;
    rating?: {
        score: number;
        comment?: string;
    } | null;
    messages: SupportMessage[];
}
interface NewRequestInput {
    email?: string;
    name?: string;
    topic: string;
    impact: string;
    subject: string;
    description: string;
    fields?: Record<string, string>;
    attachment_ids?: string[];
    website?: string;
}
interface CreatedRequest {
    number: number;
    ticket_token: string;
    follow_path?: string;
}
interface SupportSSOSession {
    session_token: string;
    expires_at: string;
    viewer: PortalViewer;
}
interface SupportClientOptions {
    /** Base URL of prethm-api, e.g. https://api.dispralabs.com */
    apiBase: string;
    /** Support portal slug, e.g. dispra */
    portalSlug: string;
    /** Callback returning a short-lived ES256/RS256 SSO JWT for signed_in portals. */
    getSsoToken?: () => Promise<string>;
    /** Stable identifier of the signed-in user so cached sessions never cross users. */
    userKey?: string;
    /** Custom fetch implementation for tests or SSR shims. */
    fetcher?: typeof fetch;
}
type SupportContextMap = Record<string, string | number | boolean | null | undefined>;
interface SupportWidgetProps {
    apiBase: string;
    portalSlug: string;
    getSsoToken?: () => Promise<string>;
    userKey?: string;
    user?: {
        email: string;
        name?: string;
    };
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

declare class SupportApiError extends Error {
    status: number;
    code: string;
    details?: Record<string, unknown> | undefined;
    constructor(status: number, code: string, message: string, details?: Record<string, unknown> | undefined);
}
interface StoredSession {
    session_token: string;
    expires_at: string;
    viewer: SupportSSOSession["viewer"];
}
interface SupportClient {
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
    sendMessage(number: number, body: {
        body: string;
        attachment_ids?: string[];
    }, token: string): Promise<SupportMessage>;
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
declare function createSupportClient(opts: SupportClientOptions): SupportClient;

export { type CreatedRequest as C, type DocSuggestion as D, type ImpactOption as I, type NewRequestInput as N, type PortalDocRef as P, type RequestDetail as R, type SupportWidgetProps as S, type CustomerState as a, type PortalField as b, type PortalForm as c, type PortalInfo as d, type PortalViewer as e, type RequestRow as f, SupportApiError as g, type SupportAttachment as h, type SupportClient as i, type SupportClientOptions as j, type SupportContextMap as k, type SupportMessage as l, type SupportSSOSession as m, createSupportClient as n };
