#!/usr/bin/env node
import { existsSync, readFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { atomicWriteJson, getCacheDir, loadWebSkillsEnv, sha256Hex } from '../../../scripts/_lib/runtime.mjs';

const VOLUME_ENDPOINT = 'https://api.dataforseo.com/v3/keywords_data/google_ads/search_volume/live';
const KD_ENDPOINT = 'https://api.dataforseo.com/v3/dataforseo_labs/google/bulk_keyword_difficulty/live';

async function callDataForSeo(endpoint, payload, { basicAuthToken, fetchImpl }) {
  const response = await fetchImpl(endpoint, {
    method: 'POST',
    headers: {
      Authorization: `Basic ${basicAuthToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    throw new Error(`DataForSEO HTTP ${response.status} (${endpoint})`);
  }

  const json = await response.json();
  if (json.status_code !== 20000) {
    throw new Error(`DataForSEO 外层状态异常 (${json.status_code}): ${json.status_message || '未知错误'}`);
  }
  const task = json.tasks?.[0];
  if (!task || task.status_code !== 20000) {
    throw new Error(`DataForSEO 任务状态异常 (${task?.status_code}): ${task?.status_message || '空任务结果'}`);
  }
  return {
    costUsd: typeof task.cost === 'number' ? task.cost : 0,
    result: task.result || [],
  };
}

export async function fetchDataForSeoMetrics({
  keywords = [],
  fromSerperPath = '',
  confirmOptIn = false,
  locationCode = 2840,
  languageCode = 'en',
  maxKeywords = 50,
  refresh = false,
  maxAgeHours = 168,
  outputPath = '',
  envFile = null,
  cwd = process.cwd(),
  homeDir = os.homedir(),
  fetchImpl = globalThis.fetch,
} = {}) {
  if (!confirmOptIn) {
    const err = new Error(
      'DataForSEO 调用已拦截：系统默认仅使用 Serper；只有在用户明确发送 /seo-dataforseo 指令时才允许传入 --confirm-opt-in 执行。'
    );
    err.code = 'DATAFORSEO_OPT_IN_REQUIRED';
    throw err;
  }

  let mergedKeywords = [...keywords];
  if (fromSerperPath && fromSerperPath.trim()) {
    const serperFile = path.resolve(cwd, fromSerperPath.trim());
    if (!existsSync(serperFile)) {
      throw new Error(`未找到 Serper 证据文件: ${serperFile}`);
    }
    const serperBundle = JSON.parse(readFileSync(serperFile, 'utf8'));
    if (Array.isArray(serperBundle.candidateKeywords)) {
      mergedKeywords.push(...serperBundle.candidateKeywords.map((item) => item.keyword));
    }
  }

  const normalizedList = [
    ...new Set(
      mergedKeywords
        .map((kw) => String(kw ?? '').trim().toLowerCase().replace(/\s+/g, ' '))
        .filter((kw) => kw.length >= 2 && kw.length <= 80 && !/\bapi\b/.test(kw))
    ),
  ].slice(0, maxKeywords);

  if (normalizedList.length === 0) {
    throw new Error('没有可查询的有效长尾关键词列表。');
  }

  const cacheDir = getCacheDir('dataforseo', homeDir);
  const cachePayload = { keywords: normalizedList, locationCode, languageCode };
  const cacheFile = path.join(cacheDir, `${sha256Hex(JSON.stringify(cachePayload))}.json`);

  if (!refresh && existsSync(cacheFile)) {
    try {
      const cached = JSON.parse(readFileSync(cacheFile, 'utf8'));
      const ageMs = Date.now() - new Date(cached.observedAt).getTime();
      if (Number.isFinite(ageMs) && ageMs >= 0 && ageMs <= maxAgeHours * 3600 * 1000) {
        const hitResult = { ...cached, cacheHit: true, currentRunCostUsd: 0 };
        if (outputPath && outputPath.trim()) {
          atomicWriteJson(path.resolve(cwd, outputPath.trim()), hitResult);
        }
        return hitResult;
      }
    } catch {
      // Ignore corrupt cache
    }
  }

  const { env } = loadWebSkillsEnv({ cwd, envFile, homeDir });
  const apiKeyBase64 = env.DATAFORSEO_API_KEY?.trim() || '';
  const login = env.DATAFORSEO_LOGIN?.trim() || '';
  const password = env.DATAFORSEO_PASSWORD?.trim() || '';
  const basicAuthToken = apiKeyBase64 || (login && password ? Buffer.from(`${login}:${password}`, 'utf8').toString('base64') : '');
  if (!basicAuthToken) {
    throw new Error('缺少 DATAFORSEO_API_KEY（或 DATAFORSEO_LOGIN + DATAFORSEO_PASSWORD），请在 .env 中配置。');
  }

  const [volumeRes, kdRes] = await Promise.all([
    callDataForSeo(
      VOLUME_ENDPOINT,
      [{ keywords: normalizedList, location_code: locationCode, language_code: languageCode }],
      { basicAuthToken, fetchImpl }
    ),
    callDataForSeo(
      KD_ENDPOINT,
      [{ keywords: normalizedList, location_code: locationCode, language_code: languageCode }],
      { basicAuthToken, fetchImpl }
    ),
  ]);

  const metricsMap = new Map();
  for (const kw of normalizedList) {
    metricsMap.set(kw, {
      keyword: kw,
      searchVolume: null,
      cpcUsd: null,
      competition: null,
      keywordDifficulty: null,
    });
  }

  for (const row of volumeRes.result) {
    const key = String(row?.keyword ?? '').trim().toLowerCase();
    if (metricsMap.has(key)) {
      const entry = metricsMap.get(key);
      entry.searchVolume = typeof row.search_volume === 'number' ? row.search_volume : null;
      entry.cpcUsd = typeof row.cpc === 'number' ? row.cpc : null;
      entry.competition = row.competition || null;
    }
  }

  const kdItems = kdRes.result?.[0]?.items || kdRes.result || [];
  for (const item of kdItems) {
    const key = String(item?.keyword ?? '').trim().toLowerCase();
    if (metricsMap.has(key)) {
      const entry = metricsMap.get(key);
      entry.keywordDifficulty = typeof item.keyword_difficulty === 'number' ? item.keyword_difficulty : null;
    }
  }

  const items = [...metricsMap.values()].sort((a, b) => (b.searchVolume ?? -1) - (a.searchVolume ?? -1));
  const totalCostUsd = Number((volumeRes.costUsd + kdRes.costUsd).toFixed(6));

  const output = {
    schemaVersion: '1.0.0',
    provider: 'dataforseo',
    optInConfirmed: true,
    locationCode,
    languageCode,
    observedAt: new Date().toISOString(),
    totalKeywords: items.length,
    totalCostUsd,
    currentRunCostUsd: totalCostUsd,
    cacheHit: false,
    items,
  };

  atomicWriteJson(cacheFile, output);
  if (outputPath && outputPath.trim()) {
    atomicWriteJson(path.resolve(cwd, outputPath.trim()), output);
  }
  return output;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      keywords: { type: 'string' },
      'from-serper': { type: 'string' },
      'confirm-opt-in': { type: 'boolean', default: false },
      'location-code': { type: 'string', default: '2840' },
      'language-code': { type: 'string', default: 'en' },
      'max-keywords': { type: 'string', default: '50' },
      refresh: { type: 'boolean', default: false },
      output: { type: 'string' },
      'env-file': { type: 'string' },
    },
  });

  const explicitKeywords = [
    ...(values.keywords ? values.keywords.split(',') : []),
    ...positionals,
  ];

  try {
    const result = await fetchDataForSeoMetrics({
      keywords: explicitKeywords,
      fromSerperPath: values['from-serper'] || '',
      confirmOptIn: values['confirm-opt-in'],
      locationCode: Number(values['location-code']),
      languageCode: values['language-code'],
      maxKeywords: Number(values['max-keywords']),
      refresh: values.refresh,
      outputPath: values.output || '',
      envFile: values['env-file'] || null,
    });
    console.log(
      `DataForSEO 长尾词指标查询完成: 共 ${result.totalKeywords} 个词（本次费用: $${result.currentRunCostUsd}，缓存命中: ${result.cacheHit}）。`
    );
  } catch (err) {
    console.error(err.message);
    process.exit(err.code === 'DATAFORSEO_OPT_IN_REQUIRED' ? 2 : 1);
  }
}
