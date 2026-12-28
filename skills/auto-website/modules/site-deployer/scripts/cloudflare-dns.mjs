// Cross-platform Cloudflare DNS helper for web-skills site-deployer
const CF_API_BASE = 'https://api.cloudflare.com/client/v4';
const GENERIC_VERCEL_CNAME_RE = /^cname\.vercel-dns(?:-0)?\.com$/i;
const PROJECT_VERCEL_CNAME_RE = /^[a-z0-9-]+\.vercel-dns-\d+\.com$/i;

export function discoverCloudflareTokens(env = {}) {
  const entries = [];
  if (env.CLOUDFLARE_API_TOKEN?.trim()) {
    entries.push({ key: 'CLOUDFLARE_API_TOKEN', token: env.CLOUDFLARE_API_TOKEN.trim(), order: 0 });
  }
  for (const [key, raw] of Object.entries(env)) {
    const match = key.match(/^CLOUDFLARE_API_TOKEN_?(\d+)$/);
    if (!match || !raw || !String(raw).trim()) continue;
    entries.push({ key, token: String(raw).trim(), order: Number(match[1]) });
  }
  entries.sort((a, b) => a.order - b.order);
  return entries;
}

async function cfRequest(token, endpoint, { method = 'GET', body = null, fetchImpl = fetch } = {}) {
  const res = await fetchImpl(`${CF_API_BASE}${endpoint}`, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const payload = await res.json().catch(() => ({}));
  if (!res.ok || payload.success === false) {
    const detail = (payload.errors || []).map((e) => `${e.code || ''}:${e.message || ''}`).join('; ');
    throw new Error(`Cloudflare API ${method} ${endpoint} 失败 (HTTP ${res.status}): ${detail || res.statusText}`);
  }
  return payload;
}

export async function findCloudflareZone(apexDomain, env, { fetchImpl = fetch } = {}) {
  const domain = String(apexDomain || '').trim().toLowerCase().replace(/\.$/, '');
  const tokens = discoverCloudflareTokens(env);
  if (tokens.length === 0) {
    throw new Error('未配置 CLOUDFLARE_API_TOKEN（或 CLOUDFLARE_API_TOKEN_1 / _2 等）。');
  }

  const checked = [];
  for (const item of tokens) {
    try {
      const data = await cfRequest(
        item.token,
        `/zones?name=${encodeURIComponent(domain)}&status=active&per_page=10`,
        { fetchImpl }
      );
      const exact = (data.result || []).find((z) => String(z.name || '').toLowerCase() === domain);
      if (exact) {
        return {
          tokenKey: item.key,
          token: item.token,
          zoneId: exact.id,
          zoneName: exact.name,
          nameServers: exact.name_servers || [],
        };
      }
      checked.push(`${item.key}:未命中`);
    } catch (err) {
      checked.push(`${item.key}:校验失败(${err.message})`);
    }
  }

  throw new Error(
    `未在已配置的 ${tokens.length} 个 Cloudflare 账号中找到活跃域名 Zone "${domain}"（${checked.join('，')}）。请确认该域名已托管至 Cloudflare 或补充新的 CLOUDFLARE_API_TOKEN_N。`
  );
}

export async function listDnsRecords(zone, { type = '', name = '', fetchImpl = fetch } = {}) {
  const params = new URLSearchParams({ per_page: '100' });
  if (type) params.set('type', type.toUpperCase());
  if (name) params.set('name', name.toLowerCase().replace(/\.$/, ''));
  const data = await cfRequest(zone.token, `/zones/${zone.zoneId}/dns_records?${params}`, { fetchImpl });
  return data.result || [];
}

function normalizeRecordContent(type, content) {
  const clean = String(content || '').trim();
  if (type === 'TXT') {
    return clean.replace(/^"|"$/g, '');
  }
  return clean.toLowerCase().replace(/\.$/, '');
}

export async function ensureDnsRecord(
  zone,
  { type, name, content, proxied = false, ttl = 1, allowReplaceVercelCname = true },
  { fetchImpl = fetch } = {}
) {
  const upperType = String(type).toUpperCase();
  const cleanName = String(name).trim().toLowerCase().replace(/\.$/, '');
  const expectedVal = normalizeRecordContent(upperType, content);

  const existingAll = await listDnsRecords(zone, { name: cleanName, fetchImpl });

  if (upperType === 'TXT') {
    const hit = existingAll.find(
      (r) => r.type === 'TXT' && normalizeRecordContent('TXT', r.content) === expectedVal
    );
    if (hit) {
      return { action: 'reused', record: hit };
    }
    const created = await cfRequest(zone.token, `/zones/${zone.zoneId}/dns_records`, {
      method: 'POST',
      body: { type: 'TXT', name: cleanName, content: expectedVal, ttl },
      fetchImpl,
    });
    return { action: 'created', record: created.result };
  }

  const routeConflicts = existingAll.filter((r) => ['A', 'AAAA', 'CNAME'].includes(r.type));
  const exactMatch = routeConflicts.find(
    (r) =>
      r.type === upperType &&
      normalizeRecordContent(r.type, r.content) === expectedVal &&
      Boolean(r.proxied) === Boolean(proxied)
  );
  if (exactMatch) {
    return { action: 'reused', record: exactMatch };
  }

  // If same type exists with matching value but wrong proxied flag, or generic Vercel CNAME -> project CNAME, update in place
  if (routeConflicts.length === 1) {
    const only = routeConflicts[0];
    const onlyVal = normalizeRecordContent(only.type, only.content);
    const isSameValueWrongProxy = only.type === upperType && onlyVal === expectedVal;
    const isMigratableVercelCname =
      allowReplaceVercelCname &&
      upperType === 'CNAME' &&
      only.type === 'CNAME' &&
      (GENERIC_VERCEL_CNAME_RE.test(onlyVal) || PROJECT_VERCEL_CNAME_RE.test(onlyVal));

    if (isSameValueWrongProxy || isMigratableVercelCname) {
      const updated = await cfRequest(zone.token, `/zones/${zone.zoneId}/dns_records/${only.id}`, {
        method: 'PUT',
        body: { type: upperType, name: cleanName, content: expectedVal, proxied: Boolean(proxied), ttl },
        fetchImpl,
      });
      return { action: 'updated', record: updated.result };
    }
  }

  if (routeConflicts.length > 0) {
    const summary = routeConflicts.map((r) => `${r.type} ${r.name} -> ${r.content} (proxied=${r.proxied})`).join('; ');
    throw new Error(
      `Cloudflare 存在冲突的解析记录，已中止自动覆盖以防破坏现有服务: ${summary}`
    );
  }

  const created = await cfRequest(zone.token, `/zones/${zone.zoneId}/dns_records`, {
    method: 'POST',
    body: { type: upperType, name: cleanName, content: expectedVal, proxied: Boolean(proxied), ttl },
    fetchImpl,
  });
  return { action: 'created', record: created.result };
}
