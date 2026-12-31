// Cross-platform Google Analytics 4 + Google Search Console + Site Verification module
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { atomicWriteText, parseDotEnvText } from '../../../scripts/_lib/runtime.mjs';
import { ensureDnsRecord } from './cloudflare-dns.mjs';

const GOOGLE_TOKEN_URL = 'https://oauth2.googleapis.com/token';
const GA4_ADMIN_BASE = 'https://analyticsadmin.googleapis.com/v1beta';
const SITE_VERIFICATION_BASE = 'https://www.googleapis.com/siteVerification/v1';
const GSC_API_BASE = 'https://www.googleapis.com/webmasters/v3';

// Complete SiteScope v1.1 event-scoped custom dimensions (excludes GA4 built-in currency/value)
export const SITESCOPE_GA4_CUSTOM_DIMENSIONS = [
  { parameterName: 'site_id', displayName: 'Site ID', description: '站点业务 AppID 标识' },
  { parameterName: 'schema_version', displayName: 'Tracking Schema Version', description: 'SiteScope 埋点契约版本' },
  { parameterName: 'is_signed_in', displayName: 'Login State', description: '触发事件时的登录态 (signed_in/guest/unknown)' },
  { parameterName: 'page_path', displayName: 'Normalized Page Path', description: '归一化页面路由模板' },
  { parameterName: 'model_id', displayName: 'Model ID', description: '用户选择的模型稳定标识' },
  { parameterName: 'model_name', displayName: 'Model Name', description: '模型展示名称' },
  { parameterName: 'feature_name', displayName: 'Feature Name', description: '生成功能模式 (如 text_to_video/image_to_video)' },
  { parameterName: 'failure_stage', displayName: 'Failure Stage', description: '失败阶段 (client_validation 或服务端阶段)' },
  { parameterName: 'failure_type', displayName: 'Failure Type', description: '生成提交拦截或失败的具体原因分类' },
  { parameterName: 'error_code', displayName: 'Error Code', description: '约定错误短码' },
  { parameterName: 'plan_code', displayName: 'Plan Code', description: '套餐代码 / Price ID' },
  { parameterName: 'plan_name', displayName: 'Plan Name', description: '套餐展示名称' },
  { parameterName: 'purchase_type', displayName: 'Purchase Type', description: '购买类型 (topup/subscription/renewal/upgrade)' },
  { parameterName: 'payment_method', displayName: 'Payment Method', description: '支付渠道 (stripe/paypal)' },
  { parameterName: 'share_channel', displayName: 'Share Channel', description: '分享渠道 (copy_link/x/facebook 等)' },
  { parameterName: 'content_type', displayName: 'Share Content Type', description: '分享内容类型 (generated_video/generated_image)' },
];

export const SITESCOPE_GA4_CUSTOM_METRICS = [
  {
    parameterName: 'credits',
    displayName: 'Package Credits',
    description: '套餐包含的积分数量',
    measurementUnit: 'STANDARD',
  },
];

export async function ensureGa4CustomDefinitions({
  accessToken,
  propertyName,
  dimensions = SITESCOPE_GA4_CUSTOM_DIMENSIONS,
  metrics = SITESCOPE_GA4_CUSTOM_METRICS,
  fetchImpl = fetch,
}) {
  const cleanProp = String(propertyName || '').trim().startsWith('properties/')
    ? String(propertyName).trim()
    : `properties/${String(propertyName || '').trim()}`;

  const createdDimensions = [];
  const existingDimensions = [];
  const skippedDimensions = [];

  const dimListRes = await googleJsonRequest(
    accessToken,
    `${GA4_ADMIN_BASE}/${cleanProp}/customDimensions?pageSize=200`,
    { fetchImpl }
  );
  if (dimListRes.ok) {
    const existingSet = new Set(
      (dimListRes.data.customDimensions || []).map((d) => String(d.parameterName || '').trim())
    );
    for (const spec of dimensions) {
      if (existingSet.has(spec.parameterName)) {
        existingDimensions.push(spec.parameterName);
        continue;
      }
      const createRes = await googleJsonRequest(accessToken, `${GA4_ADMIN_BASE}/${cleanProp}/customDimensions`, {
        method: 'POST',
        body: {
          parameterName: spec.parameterName,
          displayName: spec.displayName,
          description: spec.description,
          scope: 'EVENT',
        },
        fetchImpl,
      });
      if (createRes.ok) {
        createdDimensions.push(spec.parameterName);
      } else {
        skippedDimensions.push({
          parameterName: spec.parameterName,
          status: createRes.status,
          reason: createRes.data?.error?.message || JSON.stringify(createRes.data),
        });
      }
    }
  }

  const createdMetrics = [];
  const existingMetrics = [];
  const skippedMetrics = [];

  const metListRes = await googleJsonRequest(
    accessToken,
    `${GA4_ADMIN_BASE}/${cleanProp}/customMetrics?pageSize=200`,
    { fetchImpl }
  );
  if (metListRes.ok) {
    const existingMetricSet = new Set(
      (metListRes.data.customMetrics || []).map((m) => String(m.parameterName || '').trim())
    );
    for (const spec of metrics) {
      if (existingMetricSet.has(spec.parameterName)) {
        existingMetrics.push(spec.parameterName);
        continue;
      }
      const createRes = await googleJsonRequest(accessToken, `${GA4_ADMIN_BASE}/${cleanProp}/customMetrics`, {
        method: 'POST',
        body: {
          parameterName: spec.parameterName,
          displayName: spec.displayName,
          description: spec.description,
          measurementUnit: spec.measurementUnit || 'STANDARD',
          scope: 'EVENT',
        },
        fetchImpl,
      });
      if (createRes.ok) {
        createdMetrics.push(spec.parameterName);
      } else {
        skippedMetrics.push({
          parameterName: spec.parameterName,
          status: createRes.status,
          reason: createRes.data?.error?.message || JSON.stringify(createRes.data),
        });
      }
    }
  }

  return {
    propertyName: cleanProp,
    createdDimensions,
    existingDimensions,
    skippedDimensions,
    createdMetrics,
    existingMetrics,
    skippedMetrics,
  };
}

export async function refreshGoogleAccessToken(env, { fetchImpl = fetch } = {}) {
  const clientId = String(env.GOOGLE_OAUTH_CLIENT_ID || '').trim();
  const clientSecret = String(env.GOOGLE_OAUTH_CLIENT_SECRET || '').trim();
  const refreshToken = String(env.GOOGLE_OAUTH_REFRESH_TOKEN || '').trim();
  if (!clientId || !clientSecret || !refreshToken) {
    throw new Error(
      '缺少 Google OAuth 自动化凭证（GOOGLE_OAUTH_CLIENT_ID / GOOGLE_OAUTH_CLIENT_SECRET / GOOGLE_OAUTH_REFRESH_TOKEN）。'
    );
  }

  const res = await fetchImpl(GOOGLE_TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      refresh_token: refreshToken,
      grant_type: 'refresh_token',
    }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.access_token) {
    throw new Error(
      `刷新 Google Access Token 失败 (HTTP ${res.status}): ${data.error || 'unknown'} ${data.error_description || ''}`.trim()
    );
  }
  return data.access_token;
}

async function googleJsonRequest(accessToken, url, { method = 'GET', body = null, fetchImpl = fetch } = {}) {
  const res = await fetchImpl(url, {
    method,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const text = await res.text();
  let data = {};
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = { raw: text };
    }
  }
  return { ok: res.ok, status: res.status, data };
}

function normalizeHostFromUri(uri) {
  try {
    return new URL(uri).hostname.toLowerCase().replace(/^www\./, '');
  } catch {
    return '';
  }
}

export async function ensureGa4WebStream({
  accessToken,
  accountId,
  displayName,
  canonicalOrigin,
  apexDomain,
  timeZone = 'Asia/Shanghai',
  currencyCode = 'USD',
  fetchImpl = fetch,
}) {
  const cleanAccountId = String(accountId || '').trim().replace(/^accounts\//, '');
  if (!cleanAccountId) {
    throw new Error('缺少 GA4_ACCOUNT_ID（公司 GA4 总账户纯数字 ID）。');
  }

  const targetApex = String(apexDomain || normalizeHostFromUri(canonicalOrigin)).toLowerCase();

  // 1. Check existing properties under GA4 account for idempotent reuse
  let pageToken = '';
  const properties = [];
  do {
    const query = new URLSearchParams({
      filter: `parent:accounts/${cleanAccountId}`,
      pageSize: '200',
    });
    if (pageToken) query.set('pageToken', pageToken);
    const listRes = await googleJsonRequest(accessToken, `${GA4_ADMIN_BASE}/properties?${query}`, { fetchImpl });
    if (!listRes.ok) {
      throw new Error(`查询 GA4 媒体资源失败 (HTTP ${listRes.status}): ${JSON.stringify(listRes.data)}`);
    }
    properties.push(...(listRes.data.properties || []));
    pageToken = listRes.data.nextPageToken || '';
  } while (pageToken);

  for (const prop of properties) {
    const streamsRes = await googleJsonRequest(accessToken, `${GA4_ADMIN_BASE}/${prop.name}/dataStreams`, { fetchImpl });
    if (!streamsRes.ok) continue;
    for (const stream of streamsRes.data.dataStreams || []) {
      if (stream.type !== 'WEB_DATA_STREAM') continue;
      const streamApex = normalizeHostFromUri(stream.webStreamData?.defaultUri || '');
      if (streamApex && streamApex === targetApex && stream.webStreamData?.measurementId) {
        const customDefinitions = await ensureGa4CustomDefinitions({
          accessToken,
          propertyName: prop.name,
          fetchImpl,
        });
        return {
          reused: true,
          accountId: cleanAccountId,
          propertyName: prop.name,
          displayName: prop.displayName,
          timeZone: prop.timeZone || timeZone,
          streamName: stream.name,
          measurementId: stream.webStreamData.measurementId,
          defaultUri: stream.webStreamData.defaultUri,
          customDefinitions,
        };
      }
    }
  }

  // 2. Create new GA4 Property
  const propRes = await googleJsonRequest(accessToken, `${GA4_ADMIN_BASE}/properties`, {
    method: 'POST',
    body: {
      parent: `accounts/${cleanAccountId}`,
      displayName: displayName || targetApex,
      timeZone,
      currencyCode,
    },
    fetchImpl,
  });
  if (!propRes.ok || !propRes.data.name) {
    throw new Error(`创建 GA4 媒体资源失败 (HTTP ${propRes.status}): ${JSON.stringify(propRes.data)}`);
  }

  // 3. Create Web Data Stream to obtain G-XXXXXXXXXX measurementId
  const streamRes = await googleJsonRequest(accessToken, `${GA4_ADMIN_BASE}/${propRes.data.name}/dataStreams`, {
    method: 'POST',
    body: {
      type: 'WEB_DATA_STREAM',
      displayName: `${displayName || targetApex} Web`,
      webStreamData: {
        defaultUri: canonicalOrigin,
      },
    },
    fetchImpl,
  });
  if (!streamRes.ok || !streamRes.data.webStreamData?.measurementId) {
    throw new Error(`创建 GA4 Web 数据流失败 (HTTP ${streamRes.status}): ${JSON.stringify(streamRes.data)}`);
  }

  // 4. Provision full SiteScope v1.1 custom dimensions & metrics upfront (since GA4 does not backfill history)
  const customDefinitions = await ensureGa4CustomDefinitions({
    accessToken,
    propertyName: propRes.data.name,
    fetchImpl,
  });

  return {
    reused: false,
    accountId: cleanAccountId,
    propertyName: propRes.data.name,
    displayName: propRes.data.displayName,
    timeZone: propRes.data.timeZone || timeZone,
    streamName: streamRes.data.name,
    measurementId: streamRes.data.webStreamData.measurementId,
    defaultUri: streamRes.data.webStreamData.defaultUri,
    customDefinitions,
  };
}

export function injectGa4IntoAstroProject(projectDir, measurementId) {
  const root = path.resolve(projectDir);
  const cleanId = String(measurementId || '').trim();
  if (!/^G-[A-Z0-9]+$/i.test(cleanId)) {
    throw new Error(`无效的 GA4 衡量 ID: "${cleanId}"（必须为 G-XXXXXXXXXX 格式）。`);
  }

  // 1. Write PUBLIC_GA_MEASUREMENT_ID into untracked local .env
  const envPath = path.join(root, '.env');
  const originalEnv = existsSync(envPath) ? readFileSync(envPath, 'utf8') : '';
  const nl = originalEnv.includes('\r\n') ? '\r\n' : '\n';
  const envLineRe = /^(\uFEFF?)[\t ]*(?:export[\t ]+)?PUBLIC_GA_MEASUREMENT_ID[\t ]*=[^\r\n]*/m;
  const updatedEnv = envLineRe.test(originalEnv)
    ? originalEnv.replace(envLineRe, `$1PUBLIC_GA_MEASUREMENT_ID=${cleanId}`)
    : `${originalEnv}${originalEnv && !originalEnv.endsWith('\n') ? nl : ''}PUBLIC_GA_MEASUREMENT_ID=${cleanId}${nl}`;
  const verifiedEnv = parseDotEnvText(updatedEnv);
  if (verifiedEnv.PUBLIC_GA_MEASUREMENT_ID !== cleanId) {
    throw new Error('回读校验失败：未能将 PUBLIC_GA_MEASUREMENT_ID 正确写入目标 .env。');
  }
  atomicWriteText(envPath, updatedEnv, { mode: 0o600 });

  // 2. Idempotently wire PUBLIC_GA_MEASUREMENT_ID into src/layouts/BaseLayout.astro
  const layoutPath = path.join(root, 'src', 'layouts', 'BaseLayout.astro');
  let layoutUpdated = false;
  if (existsSync(layoutPath)) {
    const layoutText = readFileSync(layoutPath, 'utf8');
    if (!layoutText.includes('PUBLIC_GA_MEASUREMENT_ID') && !layoutText.includes('googletagmanager.com/gtag/js')) {
      const headCloseIdx = layoutText.indexOf('</head>');
      const frontmatterEndIdx = layoutText.indexOf('\n---', 3);
      if (headCloseIdx !== -1 && frontmatterEndIdx !== -1) {
        const gaFrontmatter = `\nconst gaMeasurementId = (import.meta.env.PUBLIC_GA_MEASUREMENT_ID || '').trim();`;
        const gaHeadSnippet = [
          '    {gaMeasurementId && (',
          '      <>',
          '        <script async src={`https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(gaMeasurementId)}`}></script>',
          '        <script is:inline define:vars={{ gaMeasurementId }}>',
          '          window.dataLayer = window.dataLayer || [];',
          '          window.gtag = window.gtag || function gtag(){window.dataLayer.push(arguments);};',
          '          window.gtag("js", new Date());',
          '          window.gtag("config", gaMeasurementId);',
          '        </script>',
          '      </>',
          '    )}',
          '  ',
        ].join('\n');

        let patched =
          layoutText.slice(0, frontmatterEndIdx) +
          gaFrontmatter +
          layoutText.slice(frontmatterEndIdx);
        const newHeadCloseIdx = patched.indexOf('</head>');
        patched = patched.slice(0, newHeadCloseIdx) + gaHeadSnippet + patched.slice(newHeadCloseIdx);
        atomicWriteText(layoutPath, patched);
        layoutUpdated = true;
      }
    }
  }

  return { envPath, layoutPath, layoutUpdated, measurementId: cleanId };
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function configureGscForSite({
  accessToken,
  apexDomain,
  canonicalOrigin,
  cloudflareZone = null,
  shareEmail = '',
  sleepFn = sleep,
  verifyRetryDelaysMs = [8000, 12000, 15000, 20000, 25000],
  fetchImpl = fetch,
}) {
  const domain = String(apexDomain || '').trim().toLowerCase().replace(/\.$/, '');
  const siteUrl = `sc-domain:${domain}`;
  const encodedSiteUrl = encodeURIComponent(siteUrl);

  // 1. Check existing GSC sites
  const sitesRes = await googleJsonRequest(accessToken, `${GSC_API_BASE}/sites`, { fetchImpl });
  if (!sitesRes.ok) {
    throw new Error(`查询 GSC 站点列表失败 (HTTP ${sitesRes.status}): ${JSON.stringify(sitesRes.data)}`);
  }
  const existingSite = (sitesRes.data.siteEntry || []).find(
    (entry) => String(entry.siteUrl || '').toLowerCase() === siteUrl && entry.permissionLevel === 'siteOwner'
  );

  let verificationStatus = existingSite ? 'already_owner' : 'pending';
  let txtRecordAction = 'skipped';
  let verificationToken = null;
  let webResourceId = null;

  if (!existingSite) {
    if (!cloudflareZone) {
      throw new Error(`域名 ${domain} 尚未在 GSC 中验证，且未提供 Cloudflare Zone 以自动写入 DNS TXT 记录。`);
    }

    // 2. Request DNS TXT verification token
    const tokRes = await googleJsonRequest(accessToken, `${SITE_VERIFICATION_BASE}/token`, {
      method: 'POST',
      body: {
        site: { type: 'INET_DOMAIN', identifier: domain },
        verificationMethod: 'DNS_TXT',
      },
      fetchImpl,
    });
    if (!tokRes.ok || !tokRes.data.token) {
      throw new Error(`获取 Google Site Verification TXT 令牌失败 (HTTP ${tokRes.status}): ${JSON.stringify(tokRes.data)}`);
    }
    verificationToken = tokRes.data.token;

    // 3. Write DNS TXT record in Cloudflare
    const dnsWrite = await ensureDnsRecord(
      cloudflareZone,
      { type: 'TXT', name: domain, content: verificationToken, proxied: false },
      { fetchImpl }
    );
    txtRecordAction = dnsWrite.action;

    // 4. Verify with backoff retries to allow DNS propagation
    let verified = false;
    let lastError = null;
    for (let attempt = 0; attempt <= verifyRetryDelaysMs.length; attempt += 1) {
      if (attempt > 0) {
        await sleepFn(verifyRetryDelaysMs[attempt - 1]);
      }
      const verifyRes = await googleJsonRequest(
        accessToken,
        `${SITE_VERIFICATION_BASE}/webResource?verificationMethod=DNS_TXT`,
        {
          method: 'POST',
          body: {
            site: { type: 'INET_DOMAIN', identifier: domain },
          },
          fetchImpl,
        }
      );
      if (verifyRes.ok) {
        verified = true;
        webResourceId = verifyRes.data.id || `dns://${domain}`;
        verificationStatus = 'verified';
        break;
      }
      lastError = `HTTP ${verifyRes.status}: ${JSON.stringify(verifyRes.data)}`;
    }
    if (!verified) {
      throw new Error(`GSC DNS TXT 所有权验证超时未通过（可稍后重试续跑）: ${lastError}`);
    }

    // 5. Register sc-domain property in Search Console
    const addSiteRes = await googleJsonRequest(accessToken, `${GSC_API_BASE}/sites/${encodedSiteUrl}`, {
      method: 'PUT',
      fetchImpl,
    });
    if (!addSiteRes.ok && addSiteRes.status !== 204) {
      throw new Error(`向 Search Console 注册站点失败 (HTTP ${addSiteRes.status}): ${JSON.stringify(addSiteRes.data)}`);
    }
  }

  // 6. Optional: share Delegated Owner access with operator email if distinct from existing owners
  let sharedWith = null;
  let shareStatus = 'skipped';
  let shareError = null;
  let ownersAfter = null;
  const cleanShareEmail = String(shareEmail || '').trim().toLowerCase();
  if (cleanShareEmail && cleanShareEmail.includes('@')) {
    // Google may return the resource id already URL-encoded (e.g. "dns%3A%2F%2Fexample.com"); encode exactly once.
    const resourceId = encodeSiteVerificationResourceId(webResourceId || `dns://${domain}`);
    const resourceUrl = `${SITE_VERIFICATION_BASE}/webResource/${resourceId}`;
    const getRes = await googleJsonRequest(accessToken, resourceUrl, { fetchImpl });
    if (!getRes.ok || !Array.isArray(getRes.data.owners)) {
      shareStatus = 'failed';
      shareError = `读取站点所有者失败 (HTTP ${getRes.status}): ${JSON.stringify(getRes.data)}`;
    } else {
      const currentOwners = getRes.data.owners.map((e) => String(e).trim());
      if (currentOwners.some((e) => e.toLowerCase() === cleanShareEmail)) {
        sharedWith = cleanShareEmail;
        shareStatus = 'already_owner';
        ownersAfter = currentOwners;
      } else {
        const putRes = await googleJsonRequest(accessToken, resourceUrl, {
          method: 'PUT',
          body: {
            id: getRes.data.id || `dns://${domain}`,
            site: getRes.data.site || { type: 'INET_DOMAIN', identifier: domain },
            owners: [...currentOwners, cleanShareEmail],
          },
          fetchImpl,
        });
        if (!putRes.ok) {
          shareStatus = 'failed';
          shareError = `追加 GSC 委派所有者失败 (HTTP ${putRes.status}): ${JSON.stringify(putRes.data)}`;
        } else {
          // Post-write verification: re-read owners and confirm the operator email is really there
          const verifyRes = await googleJsonRequest(accessToken, resourceUrl, { fetchImpl });
          ownersAfter = Array.isArray(verifyRes.data?.owners) ? verifyRes.data.owners.map((e) => String(e).trim()) : null;
          if (ownersAfter && ownersAfter.some((e) => e.toLowerCase() === cleanShareEmail)) {
            sharedWith = cleanShareEmail;
            shareStatus = 'shared_verified';
          } else {
            shareStatus = 'failed';
            shareError = `写入后回查所有者列表未包含 ${cleanShareEmail}`;
          }
        }
      }
    }
  }

  // 7. Discover & submit sitemap (matches nest-template-astro /sitemap.xml default)
  let sitemapUrl = `${canonicalOrigin.replace(/\/+$/, '')}/sitemap.xml`;
  try {
    const robotsRes = await fetchImpl(`${canonicalOrigin.replace(/\/+$/, '')}/robots.txt`);
    if (robotsRes.ok) {
      const robotsTxt = await robotsRes.text();
      const match = robotsTxt.match(/^\s*Sitemap:\s*(https?:\/\/\S+)/im);
      if (match) sitemapUrl = match[1].trim();
    }
  } catch {
    // Fallback to default sitemap.xml
  }

  const sitemapApiUrl = `${GSC_API_BASE}/sites/${encodedSiteUrl}/sitemaps/${encodeURIComponent(sitemapUrl)}`;
  const submitRes = await googleJsonRequest(accessToken, sitemapApiUrl, { method: 'PUT', fetchImpl });
  const sitemapSubmitted = submitRes.ok || submitRes.status === 204;

  // Post-submit verification: read the sitemap back from Search Console
  let sitemapVerified = false;
  let sitemapState = null;
  if (sitemapSubmitted) {
    const readRes = await googleJsonRequest(accessToken, sitemapApiUrl, { fetchImpl });
    if (readRes.ok && readRes.data?.path) {
      sitemapVerified = true;
      sitemapState = {
        path: readRes.data.path,
        lastSubmitted: readRes.data.lastSubmitted || null,
        isPending: Boolean(readRes.data.isPending),
        errors: Number(readRes.data.errors || 0),
        warnings: Number(readRes.data.warnings || 0),
      };
    }
  }

  return {
    siteUrl,
    verificationStatus,
    txtRecordAction,
    verificationTokenPresent: Boolean(verificationToken),
    sharedWith,
    shareStatus,
    shareError,
    ownersAfter,
    sitemapUrl,
    sitemapSubmitted,
    sitemapStatus: submitRes.status,
    sitemapVerified,
    sitemapState,
  };
}

export function encodeSiteVerificationResourceId(rawId) {
  let decoded = String(rawId || '');
  // Fully decode any pre-encoded id (guards against single or double prior encoding)
  for (let i = 0; i < 3 && /%[0-9A-Fa-f]{2}/.test(decoded); i += 1) {
    try {
      decoded = decodeURIComponent(decoded);
    } catch {
      break;
    }
  }
  return encodeURIComponent(decoded);
}
