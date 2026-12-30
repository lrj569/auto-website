// SiteScope v1.1 lightweight GA4 business event & POST correlation header core.
// Aligned 1:1 with SiteScope generated JS schema (site_id, schema_version="v1.1", is_signed_in, page_path, send_to).
// Zero external dependencies; safe for SSR, Next.js App Router, and Astro <ClientRouter />.

export const SITE_TRACKING_SCHEMA_VERSION = 'v1.1' as const;

export const ALLOWED_TRACKING_EVENTS = [
  'generate_click',
  'generate_submit_failed',
  'payment_click',
  'payment_start',
  'share_start',
] as const;

export type SiteTrackingEventName = (typeof ALLOWED_TRACKING_EVENTS)[number];
export type LoginState = 'signed_in' | 'guest' | 'unknown';
export type PurchaseType = 'topup' | 'subscription' | 'renewal' | 'upgrade';

interface ParamSpec {
  key: string;
  type: 'string' | 'number';
  required: boolean;
  values?: readonly string[];
}

const EVENT_DEFINITIONS: Record<SiteTrackingEventName, { name: SiteTrackingEventName; params: readonly ParamSpec[] }> = {
  generate_click: {
    name: 'generate_click',
    params: [
      { key: 'model_id', type: 'string', required: true },
      { key: 'model_name', type: 'string', required: false },
      { key: 'feature_name', type: 'string', required: false },
    ],
  },
  generate_submit_failed: {
    name: 'generate_submit_failed',
    params: [
      { key: 'failure_type', type: 'string', required: true },
      { key: 'model_id', type: 'string', required: false },
      { key: 'model_name', type: 'string', required: false },
      { key: 'error_code', type: 'string', required: false },
    ],
  },
  payment_click: {
    name: 'payment_click',
    params: [
      { key: 'plan_code', type: 'string', required: true },
      { key: 'purchase_type', type: 'string', required: true, values: ['topup', 'subscription', 'renewal', 'upgrade'] },
      { key: 'plan_name', type: 'string', required: false },
      { key: 'value', type: 'number', required: false },
      { key: 'currency', type: 'string', required: false },
      { key: 'credits', type: 'number', required: false },
    ],
  },
  payment_start: {
    name: 'payment_start',
    params: [
      { key: 'plan_code', type: 'string', required: true },
      { key: 'purchase_type', type: 'string', required: true, values: ['topup', 'subscription', 'renewal', 'upgrade'] },
      { key: 'payment_method', type: 'string', required: true },
      { key: 'plan_name', type: 'string', required: false },
      { key: 'value', type: 'number', required: false },
      { key: 'currency', type: 'string', required: false },
      { key: 'credits', type: 'number', required: false },
    ],
  },
  share_start: {
    name: 'share_start',
    params: [
      { key: 'share_channel', type: 'string', required: true },
      { key: 'content_type', type: 'string', required: true },
      { key: 'model_id', type: 'string', required: false },
    ],
  },
};

export interface SiteTrackingConfig {
  streamId: string;
  analyticsAllowed?: boolean;
  allowedBusinessEndpoints?: string[];
  debug?: boolean;
}

export interface SiteTrackingClient {
  readonly schemaVersion: typeof SITE_TRACKING_SCHEMA_VERSION;
  readonly siteId: string;
  configure: (config: SiteTrackingConfig) => void;
  setConsent: (allowed: boolean) => void;
  refreshIds: () => void;
  isReady: () => boolean;
  waitUntilReady: (timeoutMs?: number) => Promise<boolean>;
  attemptId: () => string;
  validateEvent: (name: string, data?: Record<string, unknown>) => string;
  track: (
    name: SiteTrackingEventName,
    data?: Record<string, unknown>,
    isSignedIn?: LoginState,
    pagePath?: string
  ) => boolean;
  businessHeaders: (url: string, method?: string, attemptId?: string) => Record<string, string>;
  getState: () => {
    siteId: string;
    streamId: string;
    analyticsAllowed: boolean;
    clientId: string;
    sessionId: string;
    allowedBusinessEndpoints: string[];
  };
}

declare global {
  interface Window {
    gtag?: (...args: unknown[]) => void;
    dataLayer?: unknown[];
  }
}

const LOGIN_STATES = new Set<string>(['signed_in', 'guest', 'unknown']);

function nonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function normalizeStaticHttpsUrl(rawUrl: string): string {
  try {
    const parsed = new URL(String(rawUrl || '').trim());
    if (parsed.protocol !== 'https:' || parsed.username || parsed.password) return '';
    const pathname = parsed.pathname.replace(/\/+$/, '') || '/';
    return `${parsed.origin}${pathname}`;
  } catch {
    return '';
  }
}

function isSafePagePath(value: unknown): value is string {
  if (!nonEmptyString(value)) return false;
  const trimmed = value.trim();
  if (!/^\/[a-zA-Z0-9_:/-]{0,96}$/.test(trimmed)) return false;
  if (trimmed.includes('//')) return false;
  return true;
}

function generateUuidV4(): string {
  if (typeof globalThis.crypto?.randomUUID === 'function') {
    return globalThis.crypto.randomUUID();
  }
  const bytes = new Uint8Array(16);
  if (typeof globalThis.crypto?.getRandomValues === 'function') {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < 16; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export function createSiteTracking(options: { siteId?: string } = {}): SiteTrackingClient {
  const siteId = nonEmptyString(options.siteId) ? options.siteId.trim() : 'default';
  let streamId = '';
  let analyticsAllowed = false;
  let debug = false;
  let clientId = '';
  let sessionId = '';
  let allowedEndpointSet = new Set<string>();

  function refreshIds(): void {
    if (typeof window === 'undefined' || typeof window.gtag !== 'function' || !streamId || !analyticsAllowed) {
      return;
    }
    try {
      window.gtag('get', streamId, 'client_id', (val: unknown) => {
        const text = String(val ?? '').trim();
        if (/^\d{1,30}\.\d{1,30}$/.test(text)) {
          clientId = text;
        }
      });
      window.gtag('get', streamId, 'session_id', (val: unknown) => {
        const num = Number(val);
        if (Number.isSafeInteger(num) && num > 0) {
          sessionId = String(num);
        }
      });
    } catch {
      // Ignore gtag readiness errors
    }
  }

  function configure(config: SiteTrackingConfig): void {
    const nextStreamId = String(config.streamId || '').trim();
    const streamChanged = Boolean(nextStreamId && nextStreamId !== streamId);
    streamId = nextStreamId;
    if (typeof config.analyticsAllowed === 'boolean') {
      analyticsAllowed = config.analyticsAllowed;
      if (!analyticsAllowed) {
        clientId = '';
        sessionId = '';
      }
    }
    if (typeof config.debug === 'boolean') {
      debug = config.debug;
    }
    if (Array.isArray(config.allowedBusinessEndpoints)) {
      const normalized = config.allowedBusinessEndpoints
        .map((entry) => normalizeStaticHttpsUrl(entry))
        .filter(Boolean);
      allowedEndpointSet = new Set(normalized);
    }
    if (streamChanged) {
      clientId = '';
      sessionId = '';
    }
    // Never wipe resolved clientId/sessionId on repeated configure() with same streamId + granted consent.
    if (analyticsAllowed && (!clientId || !sessionId)) {
      refreshIds();
    }
  }

  function setConsent(allowed: boolean): void {
    analyticsAllowed = Boolean(allowed);
    if (!analyticsAllowed) {
      clientId = '';
      sessionId = '';
      return;
    }
    refreshIds();
  }

  function isReady(): boolean {
    return Boolean(analyticsAllowed && clientId);
  }

  function waitUntilReady(timeoutMs = 1500): Promise<boolean> {
    if (typeof window === 'undefined' || !analyticsAllowed) {
      return Promise.resolve(false);
    }
    if (clientId) {
      return Promise.resolve(true);
    }
    refreshIds();
    if (clientId) {
      return Promise.resolve(true);
    }
    const deadline = Date.now() + Math.max(0, timeoutMs);
    return new Promise<boolean>((resolve) => {
      const timer = globalThis.setInterval(() => {
        if (!clientId) {
          refreshIds();
        }
        if (clientId) {
          globalThis.clearInterval(timer);
          resolve(true);
          return;
        }
        if (Date.now() >= deadline) {
          globalThis.clearInterval(timer);
          resolve(false);
        }
      }, 50);
    });
  }

  function validateEvent(name: string, data: Record<string, unknown> = {}): string {
    if (typeof name !== 'string' || !Object.hasOwn(EVENT_DEFINITIONS, name)) {
      return '本站未启用此页面事件';
    }
    if (!data || typeof data !== 'object' || Array.isArray(data)) {
      return '参数应为对象';
    }
    const spec = EVENT_DEFINITIONS[name as SiteTrackingEventName];
    for (const key of Object.keys(data)) {
      if (!spec.params.some((p) => p.key === key)) {
        return `未定义参数 ${key}`;
      }
    }
    for (const p of spec.params) {
      if (!Object.hasOwn(data, p.key)) {
        if (p.required) return `缺少必填参数 ${p.key}`;
        continue;
      }
      const v = data[p.key];
      if (
        typeof v !== p.type ||
        (p.type === 'number' && (!Number.isFinite(v) || (v as number) < 0)) ||
        (p.type === 'string' && (!(v as string).trim() || (v as string).length > 100))
      ) {
        return `参数类型或值错误 ${p.key}`;
      }
      if (p.values?.length && !p.values.includes(v as string)) {
        return `无效枚举 ${p.key}`;
      }
      if (p.key === 'currency' && !/^[A-Z]{3}$/.test(v as string)) {
        return '币种应为三位大写字母';
      }
      if (p.key === 'credits' && !Number.isSafeInteger(v)) {
        return '积分必须为非负整数';
      }
    }
    if (Object.hasOwn(data, 'value') !== Object.hasOwn(data, 'currency')) {
      return '金额与币种须一起提供';
    }
    return '';
  }

  function track(
    name: SiteTrackingEventName,
    data: Record<string, unknown> = {},
    isSignedIn: LoginState = 'unknown',
    pagePath = '/'
  ): boolean {
    const validationError = validateEvent(name, data);
    if (validationError || !LOGIN_STATES.has(isSignedIn) || !isSafePagePath(pagePath)) {
      if (debug && typeof console !== 'undefined') {
        console.warn('[site-tracking] dropped invalid event:', validationError || 'invalid login_state/page_path', {
          name,
          data,
          isSignedIn,
          pagePath,
        });
      }
      return false;
    }

    if (!analyticsAllowed || !streamId || typeof window === 'undefined' || typeof window.gtag !== 'function') {
      return false;
    }

    const spec = EVENT_DEFINITIONS[name];
    const params: Record<string, unknown> = {
      site_id: siteId,
      schema_version: SITE_TRACKING_SCHEMA_VERSION,
      is_signed_in: isSignedIn,
      page_path: pagePath,
      send_to: streamId,
    };
    for (const p of spec.params) {
      if (Object.hasOwn(data, p.key)) {
        params[p.key] = data[p.key];
      }
    }
    if (name === 'generate_submit_failed') {
      params.failure_stage = 'client_validation';
    }

    window.gtag('event', spec.name, params);
    return true;
  }

  function businessHeaders(url: string, method = 'POST', attemptIdValue?: string): Record<string, string> {
    if (String(method || 'GET').toUpperCase() !== 'POST') {
      return {};
    }
    if (!analyticsAllowed) {
      return {};
    }
    const normalized = normalizeStaticHttpsUrl(url);
    if (!normalized || !allowedEndpointSet.has(normalized)) {
      return {};
    }

    if (!clientId || !sessionId) {
      refreshIds();
    }
    // Per SiteScope v1.1 Section 5: if client_id is missing/unavailable, omit all tracking headers.
    if (!clientId) {
      return {};
    }

    const headers: Record<string, string> = {
      'x-ga-analytics-storage': 'granted',
      'x-ga-client-id': clientId,
      'x-tracking-version': SITE_TRACKING_SCHEMA_VERSION,
    };
    if (sessionId) {
      headers['x-ga-session-id'] = sessionId;
    }
    if (typeof attemptIdValue === 'string' && /^[a-zA-Z0-9_.:-]{16,64}$/.test(attemptIdValue.trim())) {
      headers['x-attempt-id'] = attemptIdValue.trim();
    }
    return headers;
  }

  return {
    schemaVersion: SITE_TRACKING_SCHEMA_VERSION,
    siteId,
    configure,
    setConsent,
    refreshIds,
    isReady,
    waitUntilReady,
    attemptId: generateUuidV4,
    validateEvent,
    track,
    businessHeaders,
    getState: () => ({
      siteId,
      streamId,
      analyticsAllowed,
      clientId,
      sessionId,
      allowedBusinessEndpoints: Array.from(allowedEndpointSet),
    }),
  };
}
