import * as react from 'react';
import { SVGProps } from 'react';
import { S as SupportWidgetProps } from './client-BXWv6V2J.cjs';
export { C as CreatedRequest, a as CustomerState, D as DocSuggestion, I as ImpactOption, N as NewRequestInput, P as PortalDocRef, b as PortalField, c as PortalForm, d as PortalInfo, e as PortalViewer, R as RequestDetail, f as RequestRow, g as SupportApiError, h as SupportAttachment, i as SupportClient, j as SupportClientOptions, k as SupportContextMap, l as SupportMessage, m as SupportSSOSession, n as createSupportClient } from './client-BXWv6V2J.cjs';

/**
 * Floating Customer Support trigger + popover (desktop) / bottom sheet (phone).
 * Connects directly to Dispra Customer Support's public portal endpoints via `signed_in` SSO or `open` mode.
 */
declare function SupportWidget({ apiBase, portalSlug, getSsoToken, userKey, user, getContext, contextNote, defaultTopic, portalUrl, label, triggerIcon, bottom, right, mobileBottom, mobileRight, zIndex, }: SupportWidgetProps): react.JSX.Element;

type IconProps = SVGProps<SVGSVGElement> & {
    size?: number;
};
/** Quiet monochrome lifebuoy icon — meaningful support trigger without loud chat-bubble clutter. */
declare function LifebuoyIcon({ size, ...props }: IconProps): react.JSX.Element;

export { LifebuoyIcon, SupportWidget, SupportWidgetProps };
