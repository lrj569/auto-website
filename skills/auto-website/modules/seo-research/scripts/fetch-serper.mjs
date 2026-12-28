#!/usr/bin/env node
import { existsSync, readFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { atomicWriteJson, getCacheDir, loadWebSkillsEnv, sha256Hex } from '../../../scripts/_lib/runtime.mjs';

const SERPER_ENDPOINT = 'https://google.serper.dev/search';

export function normalizeSerperResponse(raw, requestPayload, observedAt) {
  if (!raw || !Array.isArray(raw.organic)) {
    throw new Error('Serper 返回数据缺少有效的 organic 自然结果列表。');
  }

  const organic = raw.organic.map((item, idx) => ({
    position: typeof item.position === 'number' ? item.position : idx + 1,
    title: item.title || '',
    url: item.link || '',
    snippet: item.snippet || '',
  })).filter((item) => Boolean(item.url));

  const peopleAlsoAsk = Array.isArray(raw.peopleAlsoAsk)
    ? raw.peopleAlsoAsk
        .filter((item) => item && item.question)
        .map((item) => ({
          question: item.question,
          snippet: item.snippet || '',
          title: item.title || '',
          url: item.link || '',
        }))
    : [];

  const relatedSearches = Array.isArray(raw.relatedSearches)
    ? raw.relatedSearches
        .map((item) => item?.query?.trim() || '')
        .filter(Boolean)
    : [];

  let directAnswer = null;
  if (raw.answerBox && typeof raw.answerBox === 'object') {
    directAnswer = {
      type: 'answerBox',
      title: raw.answerBox.title || '',
      snippet: raw.answerBox.snippet || raw.answerBox.answer || '',
      url: raw.answerBox.link || '',
    };
  } else if (raw.knowledgeGraph && typeof raw.knowledgeGraph === 'object') {
    directAnswer = {
      type: 'knowledgeGraph',
      title: raw.knowledgeGraph.title || '',
      snippet: raw.knowledgeGraph.description || '',
      url: raw.knowledgeGraph.website || '',
    };
  }

  return {
    provider: 'serper',
    query: requestPayload.q,
    gl: requestPayload.gl,
    hl: requestPayload.hl,
    observedAt,
    creditsUsed: typeof raw.credits === 'number' ? raw.credits : 1,
    directAnswer,
    organicCount: organic.length,
    organic,
    peopleAlsoAsk,
    relatedSearches,
  };
}

export async function fetchSingleSerperQuery(
  query,
  {
    gl = 'us',
    hl = 'en',
    num = 10,
    refresh = false,
    maxAgeHours = 168,
    apiKey = '',
    cacheDir = null,
    fetchImpl = globalThis.fetch,
  } = {}
) {
  const cleanQuery = String(query ?? '').trim();
  if (!cleanQuery) throw new Error('Serper 查询关键词不能为空。');

  const requestPayload = { q: cleanQuery, gl: gl.toLowerCase(), hl: hl.toLowerCase(), num, page: 1 };
  const resolvedCacheDir = cacheDir || getCacheDir('serper');
  const cacheKey = sha256Hex(JSON.stringify(requestPayload));
  const cacheFile = path.join(resolvedCacheDir, `${cacheKey}.json`);

  if (!refresh && existsSync(cacheFile)) {
    try {
      const cached = JSON.parse(readFileSync(cacheFile, 'utf8'));
      const ageMs = Date.now() - new Date(cached.observedAt).getTime();
      if (Number.isFinite(ageMs) && ageMs >= 0 && ageMs <= maxAgeHours * 3600 * 1000) {
        return { ...cached, cacheHit: true, currentRunCredits: 0 };
      }
    } catch {
      // Ignore corrupt cache and fetch fresh
    }
  }

  if (!apiKey || !apiKey.trim()) {
    throw new Error('未检测到 SERPER_API_KEY（请在 ~/.web-skills/.env 或当前工作区 .env 中配置）。');
  }

  const response = await fetchImpl(SERPER_ENDPOINT, {
    method: 'POST',
    headers: {
      'X-API-KEY': apiKey.trim(),
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(requestPayload),
  });

  if (!response.ok) {
    throw new Error(`Serper 请求失败 (HTTP ${response.status})，为保护配额未自动重试。`);
  }

  const raw = await response.json();
  const normalized = normalizeSerperResponse(raw, requestPayload, new Date().toISOString());
  atomicWriteJson(cacheFile, normalized);
  return { ...normalized, cacheHit: false, currentRunCredits: normalized.creditsUsed };
}

const AUTOCOMPLETE_ENDPOINT = 'https://suggestqueries.google.com/complete/search';

/**
 * Default model-keyword seed set: covers the modifier clusters where model-keyword traffic actually splits.
 * `kind` lets downstream reports separate core SERP intent from community (Reddit / YouTube) signals.
 */
export function buildDefaultSeedQueries(base) {
  const k = String(base ?? '').trim();
  return [
    { q: k, kind: 'primary' },
    { q: `${k} free`, kind: 'modifier:free' },
    { q: `${k} vs`, kind: 'modifier:vs' },
    { q: `${k} prompts`, kind: 'modifier:prompts' },
    { q: `how to use ${k}`, kind: 'modifier:guide' },
    { q: `what is ${k}`, kind: 'modifier:what-is' },
    { q: `${k} pricing`, kind: 'modifier:pricing' },
    { q: `site:reddit.com ${k}`, kind: 'community:reddit' },
    { q: `site:youtube.com ${k}`, kind: 'community:youtube' },
  ];
}

/**
 * Google Autocomplete (free, no key). Non-blocking: any failure is recorded and research continues.
 */
export async function fetchAutocompleteSuggestions(
  base,
  { gl = 'us', hl = 'en', suffixes = ['', ' vs', ' how', ' free', ' prompt'], fetchImpl = globalThis.fetch, cacheDir = null, maxAgeHours = 168, refresh = false } = {}
) {
  const k = String(base ?? '').trim();
  const resolvedCacheDir = cacheDir || getCacheDir('autocomplete');
  const results = [];
  const errors = [];
  for (const suffix of suffixes) {
    const q = `${k}${suffix}`;
    const cacheFile = path.join(resolvedCacheDir, `${sha256Hex(JSON.stringify({ q, gl, hl }))}.json`);
    if (!refresh && existsSync(cacheFile)) {
      try {
        const cached = JSON.parse(readFileSync(cacheFile, 'utf8'));
        const ageMs = Date.now() - new Date(cached.observedAt).getTime();
        if (Number.isFinite(ageMs) && ageMs >= 0 && ageMs <= maxAgeHours * 3600 * 1000) {
          results.push({ ...cached, cacheHit: true });
          continue;
        }
      } catch {
        // fall through to fresh fetch
      }
    }
    try {
      const url = `${AUTOCOMPLETE_ENDPOINT}?client=firefox&hl=${encodeURIComponent(hl)}&gl=${encodeURIComponent(gl)}&q=${encodeURIComponent(q)}`;
      const res = await fetchImpl(url, { method: 'GET' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      const suggestions = Array.isArray(data?.[1]) ? data[1].map((s) => String(s).trim()).filter(Boolean) : [];
      const entry = { query: q, observedAt: new Date().toISOString(), suggestions };
      atomicWriteJson(cacheFile, entry);
      results.push({ ...entry, cacheHit: false });
    } catch (err) {
      errors.push({ query: q, error: String(err?.message || err) });
    }
  }
  return { provider: 'google-autocomplete', results, errors };
}

/**
 * Assign stable citation IDs (S1..Sn) to every unique URL in the evidence so reports can cite `[S#]`.
 */
export function buildSourceIndex(snapshots) {
  const byUrl = new Map();
  const sources = [];
  const add = (url, title, from, type) => {
    const clean = String(url ?? '').trim();
    if (!clean || byUrl.has(clean)) return;
    const id = `S${sources.length + 1}`;
    byUrl.set(clean, id);
    sources.push({ id, url: clean, title: title || '', from, type });
  };
  for (const snap of snapshots) {
    const type = String(snap.kind || 'primary').startsWith('community') ? 'community' : 'serp';
    for (const item of snap.organic || []) add(item.url, item.title, snap.query, type);
    for (const paa of snap.peopleAlsoAsk || []) add(paa.url, paa.question, snap.query, 'paa');
  }
  return sources;
}

export function extractCandidateKeywords(snapshots, primaryKeyword, autocomplete = null) {
  const seen = new Set();
  const candidates = [];
  const addCandidate = (term, source) => {
    const clean = String(term ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
    if (!clean || clean.length < 3 || clean.length > 90) return;
    // Automatically filter product API queries
    if (/\bapi\b/.test(clean)) return;
    if (seen.has(clean)) return;
    seen.add(clean);
    candidates.push({ keyword: clean, source });
  };

  addCandidate(primaryKeyword, 'seed:primary');
  addCandidate(`how to use ${primaryKeyword}`, 'seed:guide');
  addCandidate(`${primaryKeyword} pricing`, 'seed:pricing');

  for (const snap of snapshots) {
    if (String(snap.kind || '').startsWith('community')) continue;
    for (const rel of snap.relatedSearches || []) {
      addCandidate(rel, `serper:related(${snap.query})`);
    }
    for (const paa of snap.peopleAlsoAsk || []) {
      addCandidate(paa.question.replace(/[?？]+$/, ''), `serper:paa(${snap.query})`);
    }
  }
  for (const entry of autocomplete?.results || []) {
    for (const s of entry.suggestions || []) {
      addCandidate(s, `autocomplete(${entry.query})`);
    }
  }
  return candidates;
}

export async function fetchSerperBundle({
  caseKeyword = '',
  queries = [],
  gl = 'us',
  hl = 'en',
  refresh = false,
  maxAgeHours = 168,
  outputPath = '',
  envFile = null,
  cwd = process.cwd(),
  homeDir = os.homedir(),
  fetchImpl = globalThis.fetch,
  autocompleteFetchImpl = null,
  skipAutocomplete = false,
} = {}) {
  const { env } = loadWebSkillsEnv({ cwd, envFile, homeDir });
  const apiKey = env.SERPER_API_KEY || '';
  const cacheDir = getCacheDir('serper', homeDir);

  let targetQueries = [...queries].map((q) => ({ q: String(q).trim(), kind: 'custom' })).filter((x) => x.q);
  const seedKeyword = caseKeyword?.trim() || targetQueries[0]?.q || '';
  if (!seedKeyword) {
    throw new Error('请通过 --case-keyword 或 --query 提供至少一个查询关键词。');
  }
  if (caseKeyword && caseKeyword.trim() && targetQueries.length === 0) {
    targetQueries = buildDefaultSeedQueries(caseKeyword.trim());
  }

  const seen = new Set();
  const uniqueQueries = targetQueries.filter((x) => (seen.has(x.q) ? false : (seen.add(x.q), true)));
  const snapshots = [];
  for (const { q, kind } of uniqueQueries) {
    const snap = await fetchSingleSerperQuery(q, {
      gl,
      hl,
      refresh,
      maxAgeHours,
      apiKey,
      cacheDir,
      fetchImpl,
    });
    snapshots.push({ ...snap, kind });
  }

  const autocomplete = skipAutocomplete
    ? { provider: 'google-autocomplete', results: [], errors: [{ query: seedKeyword, error: 'skipped' }] }
    : await fetchAutocompleteSuggestions(seedKeyword, {
        gl,
        hl,
        refresh,
        maxAgeHours,
        cacheDir: getCacheDir('autocomplete', homeDir),
        fetchImpl: autocompleteFetchImpl || fetchImpl,
      });

  const totalRunCredits = snapshots.reduce((sum, s) => sum + (s.currentRunCredits || 0), 0);
  const candidateKeywords = extractCandidateKeywords(snapshots, seedKeyword, autocomplete);
  const sources = buildSourceIndex(snapshots);

  const bundle = {
    schemaVersion: '2.0.0',
    provider: 'serper',
    dataMode: 'serper-only',
    primaryKeyword: seedKeyword,
    market: { gl: gl.toLowerCase(), hl: hl.toLowerCase() },
    generatedAt: new Date().toISOString(),
    totalQueries: snapshots.length,
    coreQueryCount: snapshots.filter((s) => !String(s.kind).startsWith('community')).length,
    communityQueryCount: snapshots.filter((s) => String(s.kind).startsWith('community')).length,
    totalRunCredits,
    snapshots,
    autocomplete,
    sources,
    candidateKeywords,
  };

  if (outputPath && outputPath.trim()) {
    atomicWriteJson(path.resolve(cwd, outputPath.trim()), bundle);
  }
  return bundle;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      'case-keyword': { type: 'string' },
      query: { type: 'string', multiple: true },
      gl: { type: 'string', default: 'us' },
      hl: { type: 'string', default: 'en' },
      refresh: { type: 'boolean', default: false },
      'max-age-hours': { type: 'string', default: '168' },
      output: { type: 'string' },
      'env-file': { type: 'string' },
      'skip-autocomplete': { type: 'boolean', default: false },
    },
  });

  const queries = [...(values.query || []), ...positionals];
  const bundle = await fetchSerperBundle({
    caseKeyword: values['case-keyword'] || '',
    queries,
    gl: values.gl,
    hl: values.hl,
    refresh: values.refresh,
    maxAgeHours: Number(values['max-age-hours']),
    outputPath: values.output || '',
    envFile: values['env-file'] || null,
    skipAutocomplete: values['skip-autocomplete'],
  });

  console.log(
    `Serper 调研完成: 共 ${bundle.totalQueries} 个查询（核心 ${bundle.coreQueryCount} / 社区 ${bundle.communityQueryCount}，本次消耗 credits: ${bundle.totalRunCredits}），来源 ${bundle.sources.length} 条（S1..S${bundle.sources.length}），候选词 ${bundle.candidateKeywords.length} 个。`
  );
  if (bundle.autocomplete.errors.length) {
    console.warn(`Autocomplete 部分失败（不阻断）: ${bundle.autocomplete.errors.map((e) => e.query).join(', ')}`);
  }
  if (values.output) {
    console.log(`已保存至: ${path.resolve(values.output)}`);
  }
}
