// Site-level GA4 SiteScope v1.1 wrapper for Astro SaaS websites.
// Aligned 1:1 with SiteScope v1.1 event parameters and 5 POST correlation headers.
// Auto-installed by site-deployer/scripts/ga4-tracking.mjs (zero modifications to bundled template).

import { apiConfig } from '@/website-config';
import { authApi } from '@/lib/api';
import {
  createSiteTracking,
  type LoginState,
  type PurchaseType,
  type SiteTrackingEventName,
} from './site-tracking';

export const GA_MEASUREMENT_ID = String(import.meta.env.PUBLIC_GA_MEASUREMENT_ID || '').trim();
const API_BASE = String(apiConfig?.baseUrl || '').replace(/\/+$/, '');

// Fixed HTTPS POST allowlist for the 5 business tracking headers.
// NEVER add polling (/check), upload (/upload), GET queries, or third-party URLs here.
export const TRACKED_SUBMIT_URLS: string[] = [
  // __TRACKED_SUBMIT_PATHS__
].map((routePath) => `${API_BASE}${routePath}`);

export const siteTracking = createSiteTracking({
  siteId: String(apiConfig?.appId || 'default').trim() || 'default',
});

let readyPollTimer: number | null = null;
let configuredAllowed: boolean | null = null;

export function initSiteTracking(allowed = true): void {
  if (typeof window === 'undefined') return;
  if (!GA_MEASUREMENT_ID) return;

  if (configuredAllowed === allowed && siteTracking.isReady()) {
    return;
  }
  configuredAllowed = allowed;

  siteTracking.configure({
    streamId: GA_MEASUREMENT_ID,
    analyticsAllowed: allowed,
    allowedBusinessEndpoints: TRACKED_SUBMIT_URLS,
    debug: Boolean(import.meta.env.DEV),
  });

  if (typeof window.gtag === 'function') {
    siteTracking.refreshIds();
    return;
  }

  if (readyPollTimer !== null) return;
  let attempts = 0;
  readyPollTimer = window.setInterval(() => {
    attempts += 1;
    if (typeof window.gtag === 'function') {
      siteTracking.refreshIds();
      if (readyPollTimer !== null) {
        window.clearInterval(readyPollTimer);
        readyPollTimer = null;
      }
      return;
    }
    if (attempts >= 25 && readyPollTimer !== null) {
      window.clearInterval(readyPollTimer);
      readyPollTimer = null;
    }
  }, 200);
}

/**
 * Waits briefly (default 1500ms) for GA4 client_id to resolve before firing
 * login/register POST requests so early auth calls never miss x-ga-client-id.
 */
export async function waitForTrackingReady(timeoutMs = 1500): Promise<boolean> {
  if (typeof window === 'undefined' || !GA_MEASUREMENT_ID) return false;
  initSiteTracking(true);
  return siteTracking.waitUntilReady(timeoutMs);
}

export function getLoginState(): LoginState {
  if (typeof window === 'undefined') return 'unknown';
  try {
    return authApi.readSession() ? 'signed_in' : 'guest';
  } catch {
    return 'unknown';
  }
}

export function normalizePagePath(rawPath?: string): string {
  const input =
    typeof rawPath === 'string' && rawPath.trim()
      ? rawPath.trim()
      : typeof window !== 'undefined'
        ? window.location.pathname
        : '/';
  const withoutOrigin = input.replace(/^https?:\/\/[^/]+/i, '');
  const withoutQuery = withoutOrigin.split(/[?#]/, 1)[0] || '/';
  const leadingSlash = withoutQuery.startsWith('/') ? withoutQuery : `/${withoutQuery}`;
  const cleaned = leadingSlash
    .replace(/\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}(?=\/|$)/gi, '/id')
    .replace(/\/\d+(?=\/|$)/g, '/id')
    .replace(/[^a-zA-Z0-9_/-]/g, '')
    .replace(/\/{2,}/g, '/')
    .replace(/\/+$/, '')
    .slice(0, 96);
  return cleaned.startsWith('/') && cleaned.length > 0 ? cleaned : '/';
}

export function createAttemptId(): string {
  return siteTracking.attemptId();
}

export function detectPaymentMethodFromUrl(checkoutUrl: string): 'paypal' | 'stripe' {
  try {
    const host = new URL(checkoutUrl).hostname.toLowerCase();
    if (host.includes('paypal')) return 'paypal';
  } catch {
    // fallback to stripe
  }
  return 'stripe';
}

/**
 * Merges SiteScope v1.1 5 tracking headers onto allowlisted HTTPS POST requests.
 * Supports both (url, headers, attemptId) and (url, method, headers, attemptId).
 */
export function withTrackingHeaders(
  url: string,
  methodOrHeaders: string | Record<string, string> = 'POST',
  headersOrAttempt?: Record<string, string> | string,
  maybeAttemptId?: string
): Record<string, string> {
  const isMethodFirst = typeof methodOrHeaders === 'string';
  const method = isMethodFirst ? methodOrHeaders : 'POST';
  const baseHeaders = isMethodFirst
    ? (typeof headersOrAttempt === 'object' && headersOrAttempt !== null ? headersOrAttempt : {})
    : (methodOrHeaders || {});
  const attempt = isMethodFirst
    ? maybeAttemptId
    : (typeof headersOrAttempt === 'string' ? headersOrAttempt : undefined);

  if (typeof window === 'undefined') return baseHeaders;
  const id = attempt ?? siteTracking.attemptId();
  const extra = siteTracking.businessHeaders(url, method, id);
  return {
    ...baseHeaders,
    ...extra,
  };
}

function omitEmpty(raw: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(raw)) {
    if (v !== undefined && v !== null && v !== '') {
      out[k] = v;
    }
  }
  return out;
}

function safeTrack(key: SiteTrackingEventName, rawParams: Record<string, unknown>, pagePath?: string): boolean {
  if (typeof window === 'undefined') return false;
  try {
    initSiteTracking(true);
    return siteTracking.track(key, omitEmpty(rawParams), getLoginState(), normalizePagePath(pagePath));
  } catch {
    return false;
  }
}

export function trackGenerateClick(
  params: { model_id: string; model_name?: string; feature_name?: string },
  pagePath?: string
): boolean {
  return safeTrack('generate_click', params, pagePath);
}

export function trackGenerateSubmitFailed(
  params: {
    failure_type: string;
    model_id?: string;
    model_name?: string;
    error_code?: string;
  },
  pagePath?: string
): boolean {
  return safeTrack('generate_submit_failed', params, pagePath);
}

export function trackPaymentClick(
  params: {
    plan_code: string;
    purchase_type?: PurchaseType;
    plan_name?: string;
    value?: number;
    currency?: string;
    credits?: number;
  },
  pagePath?: string
): boolean {
  return safeTrack(
    'payment_click',
    {
      ...params,
      purchase_type: params.purchase_type ?? 'topup',
    },
    pagePath
  );
}

export function trackPaymentStart(
  params: {
    plan_code: string;
    purchase_type?: PurchaseType;
    payment_method: string;
    plan_name?: string;
    value?: number;
    currency?: string;
    credits?: number;
  },
  pagePath?: string
): boolean {
  return safeTrack(
    'payment_start',
    {
      ...params,
      purchase_type: params.purchase_type ?? 'topup',
    },
    pagePath
  );
}

export function trackShareStart(
  params: {
    share_channel: string;
    content_type?: string;
    model_id?: string;
  },
  pagePath?: string
): boolean {
  return safeTrack(
    'share_start',
    {
      share_channel: params.share_channel,
      content_type: params.content_type ?? 'generated_video',
      model_id: params.model_id,
    },
    pagePath
  );
}
