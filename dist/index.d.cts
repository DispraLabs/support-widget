import * as react from 'react';
import { ReactNode, SVGProps } from 'react';
import { S as SupportContextMap } from './client-B1lI3_ad.cjs';
export { C as CreatedRequest, a as CustomerState, D as DocSuggestion, I as ImpactOption, N as NewRequestInput, P as PortalDocRef, b as PortalField, c as PortalForm, d as PortalInfo, e as PortalViewer, R as RequestDetail, f as RequestRow, g as SupportApiError, h as SupportAttachment, i as SupportClient, j as SupportClientOptions, k as SupportMessage, l as SupportSSOSession, m as createSupportClient } from './client-B1lI3_ad.cjs';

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
/**
 * Floating Customer Support trigger + popover (desktop) and bottom sheet (phone).
 * Connects directly to Dispra Customer Support's public portal endpoints via `signed_in` SSO or `open` mode.
 */
declare function SupportWidget({ apiBase, portalSlug, getSsoToken, userKey, user, getContext, contextNote, defaultTopic, portalUrl, label, triggerIcon, bottom, right, mobileBottom, mobileRight, zIndex, }: SupportWidgetProps): react.JSX.Element;

type IconProps = SVGProps<SVGSVGElement> & {
    size?: number;
};
declare function LifebuoyIcon({ size, ...props }: IconProps): react.JSX.Element;

export { LifebuoyIcon, SupportContextMap, SupportWidget, type SupportWidgetProps };
