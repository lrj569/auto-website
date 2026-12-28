#!/usr/bin/env node
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { atomicWriteJson } from '../../../scripts/_lib/runtime.mjs';

function stripTags(html) {
  return String(html ?? '')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function extractCompetitorSeoOutline(html) {
  const raw = String(html ?? '');
  const bodyWithoutNavFooter = raw
    .replace(/<nav[\s\S]*?<\/nav>/gi, ' ')
    .replace(/<footer[\s\S]*?<\/footer>/gi, ' ');

  const titleMatch = raw.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const descMatch =
    raw.match(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']*)["']/i) ||
    raw.match(/<meta[^>]+content=["']([^"']*)["'][^>]+name=["']description["']/i);
  const canonicalMatch =
    raw.match(/<link[^>]+rel=["']canonical["'][^>]+href=["']([^"']*)["']/i) ||
    raw.match(/<link[^>]+href=["']([^"']*)["'][^>]+rel=["']canonical["']/i);

  const headings = [];
  for (const match of bodyWithoutNavFooter.matchAll(/<(h[1-3])\b[^>]*>([\s\S]*?)<\/\1>/gi)) {
    const text = stripTags(match[2]);
    if (text) {
      headings.push({
        level: match[1].toLowerCase(),
        text: text.slice(0, 240),
      });
    }
  }

  const schemaTypes = [];
  for (const match of raw.matchAll(/<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      const parsed = JSON.parse(match[1]);
      const items = Array.isArray(parsed) ? parsed : parsed?.['@graph'] || [parsed];
      for (const item of items) {
        if (item?.['@type']) {
          const types = Array.isArray(item['@type']) ? item['@type'] : [item['@type']];
          schemaTypes.push(...types);
        }
      }
    } catch {
      // Ignore malformed JSON-LD blocks
    }
  }

  const mainMatch =
    bodyWithoutNavFooter.match(/<main\b[^>]*>([\s\S]*?)<\/main>/i) ||
    bodyWithoutNavFooter.match(/<article\b[^>]*>([\s\S]*?)<\/article>/i);
  const cleanedMainText = stripTags(mainMatch ? mainMatch[1] : bodyWithoutNavFooter);
  const specMatches = [
    ...cleanedMainText.matchAll(
      /\b(?:\d{1,3}\s*(?:s|sec|seconds?)|4k|2k|1080p|720p|480p|\d{2,3}\s*fps|text[- ]to[- ]video|image[- ]to[- ]video|video[- ]to[- ]video|video\s+reference|audio\s+reference|first[- ]and[- ]last[- ]frame|multimodal)\b/gi
    ),
  ].map((m) => m[0].trim());

  return {
    title: titleMatch ? stripTags(titleMatch[1]) : '',
    metaDescription: descMatch ? descMatch[1].trim() : '',
    canonical: canonicalMatch ? canonicalMatch[1].trim() : '',
    headingOutline: headings.slice(0, 40),
    schemaTypes: [...new Set(schemaTypes)],
    specSignals: [...new Set(specMatches.map((s) => s.toLowerCase()))].slice(0, 30),
    visibleTextExcerpt: cleanedMainText.slice(0, 8000),
  };
}

export async function fetchCompetitorSeo({
  url,
  mode = 'competitor',
  outputPath = '',
  fetchImpl = globalThis.fetch,
} = {}) {
  const cleanUrl = String(url ?? '').trim();
  if (!/^https?:\/\//i.test(cleanUrl)) {
    throw new Error(`网址必须以 http:// 或 https:// 开头: "${url}"`);
  }

  const res = await fetchImpl(cleanUrl, {
    headers: {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/130.0.0.0 Safari/537.36',
    },
  });
  if (!res.ok) {
    throw new Error(`网页请求失败 (HTTP ${res.status}): ${cleanUrl}`);
  }

  const html = await res.text();
  const payload = {
    url: cleanUrl,
    fetchedAt: new Date().toISOString(),
    scope:
      mode === 'official'
        ? 'official-first-party-spec-verification'
        : 'seo-copy-and-topic-modules-only',
    seoOutline: extractCompetitorSeoOutline(html),
  };

  if (outputPath && outputPath.trim()) {
    atomicWriteJson(path.resolve(outputPath.trim()), payload);
  }
  return payload;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { values } = parseArgs({
    options: {
      url: { type: 'string' },
      mode: { type: 'string', default: 'competitor' },
      output: { type: 'string' },
    },
  });

  if (!values.url) {
    console.error('用法: fetch-competitor-seo.mjs --url <https://...> [--mode competitor|official] [--output <json路径>]');
    process.exit(1);
  }

  const payload = await fetchCompetitorSeo({
    url: values.url,
    mode: values.mode || 'competitor',
    outputPath: values.output || '',
  });
  console.log(
    `${values.mode === 'official' ? '官方一手规格页' : '竞品 SEO 文案与话题结构'}提取完成: Title="${payload.seoOutline.title}", 提取 H1-H3 标题共 ${payload.seoOutline.headingOutline.length} 条, 规格信号: [${payload.seoOutline.specSignals.join(', ')}]。`
  );
}
