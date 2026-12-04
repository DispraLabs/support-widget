import type { ReactNode } from "react";

export interface PortalField {
  id?: string;
  key: string;
  label: string;
  type: string;
  options?: string[] | null;
  required?: boolean;
  position?: number;
}

export interface PortalDocRef {
  slug: string;
  title: string;
  updated_at: string;
}

export interface PortalForm {
  topic: string;
  description?: string;
  fields?: PortalField[];
}

export interface ImpactOption {
  code: string;
  label: string;
}

export interface PortalViewer {
  name: string;
  email: string;
  company?: string | null;
}

export interface PortalInfo {
  name: string;
  tagline?: string;
  brand?: { accent?: string; logo_url?: string; logo_key?: string; tagline?: string };
  popular_docs: PortalDocRef[];
  forms: PortalForm[];
  impact_options: ImpactOption[];
  first_reply_minutes: number;
  access_mode?: "signed_in" | "open";
  signin_url?: string | null;
  viewer?: PortalViewer | null;
}

export interface DocSuggestion {
  slug: string;
  title: string;
  snippet?: string;
}

export interface SupportAttachment {
  id: string;
  filename: string;
  content_type: string;
  size: number;
}

export type CustomerState = "new" | "open" | "pending" | "on_hold" | "solved" | "closed" | string;

export interface RequestRow {
  number: number;
  subject: string;
  state: CustomerState;
  state_label: string;
  created_at: string;
  updated_at: string;
}

export interface SupportMessage {
  id: string;
  from: "you" | "support";
  author_name: string;
  body: string;
  created_at: string;
  attachments: SupportAttachment[];
}

export interface RequestDetail extends RequestRow {
  reopen_until?: string | null;
  can_reply: boolean;
  can_solve: boolean;
  can_reopen: boolean;
  rating?: { score: number; comment?: string } | null;
  messages: SupportMessage[];
}

export interface NewRequestInput {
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

export interface CreatedRequest {
  number: number;
  ticket_token: string;
  follow_path?: string;
}

export interface SupportSSOSession {
  session_token: string;
  expires_at: string;
  viewer: PortalViewer;
}

export interface SupportClientOptions {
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

export type SupportContextMap = Record<string, string | number | boolean | null | undefined>;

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
