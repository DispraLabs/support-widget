import type { CustomerState, ImpactOption, PortalForm, SupportContextMap } from "./types";

export const ATTACHMENT_ACCEPT = "image/*,.txt,.log,.json,.pdf,.csv";

export const DEFAULT_IMPACT_OPTIONS: ImpactOption[] = [
  { code: "blocked", label: "I can't work at all" },
  { code: "major", label: "It's badly affecting my work" },
  { code: "minor", label: "It's a small problem" },
  { code: "question", label: "I just have a question" },
];

export function errorMessage(err: unknown): string {
  if (err instanceof Error && err.message) return err.message;
  return "Something went wrong. Please try again.";
}

export function formatContextEntries(ctx?: SupportContextMap): Array<[string, string]> {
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

export function appendContext(description: string, entries: Array<[string, string]>): string {
  const body = description.trim();
  if (entries.length === 0) return body;
  const lines = entries.map(([k, v]) => `- ${k}: ${v}`).join("\n");
  return `${body}\n\n---\nContext:\n${lines}`;
}

export function formatRelative(iso: string): string {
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

export function pillClass(state: CustomerState): string {
  if (state === "pending") return "dsw-pill dsw-pill--pending";
  if (state === "solved" || state === "closed") return "dsw-pill dsw-pill--solved";
  return "dsw-pill dsw-pill--open";
}

export function pickInitialTopic(forms: PortalForm[], defaultTopic?: string): string {
  if (forms.length === 0) return "";
  if (defaultTopic) {
    const match = forms.find((f) => f.topic.toLowerCase() === defaultTopic.toLowerCase());
    if (match) return match.topic;
  }
  return forms[0].topic;
}

export function formatReplyWindow(minutes: number): string {
  if (!minutes || minutes <= 0) return "";
  if (minutes < 60) return `Typical first reply within ${minutes} minutes.`;
  const hrs = Math.round(minutes / 60);
  return `Typical first reply within ${hrs} hour${hrs === 1 ? "" : "s"}.`;
}
