#!/usr/bin/env node
/**
 * Quantitative auditor for On-Demand Expansion Pages (3 -> 5-8 pages).
 * Supports both static config/route validation and optional live Playwright DOM verification (--url).
 */
import { existsSync, readFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { ensurePlaywrightCore } from '../../google-oauth/scripts/create-oauth-client.mjs';

function parseCliArgs(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (!token.startsWith('--')) continue;
    const key = token.slice(2);
    const next = argv[i + 1];
    if (next && !next.startsWith('--')) {
      out[key] = next;
      i += 1;
    } else {
      out[key] = true;
    }
  }
  return out;
}

const DOORWAY_PATTERNS = [
  /^\/(?:[a-z0-9-]+-)?text-to-video\/?$/i,
  /^\/(?:[a-z0-9-]+-)?image-to-video\/?$/i,
  /^\/(?:[a-z0-9-]+-)?text-to-image\/?$/i,
  /^\/(?:[a-z0-9-]+-)?image-to-image\/?$/i,
];

const FORBIDDEN_SCHEMA_TYPES = new Set([
  'FAQPage',
  'HowTo',
  'Offer',
  'Review',
  'AggregateRating',
]);

const BANNED_AI_SLOP = [
  /\bdelve\b/i,
  /\belevate\b/i,
  /\bseamless(?:ly)?\b/i,
  /\bunlock\s+the\s+(?:magic|power|full\s+potential)\b/i,
  /\bunleash\b/i,
  /\bgame[- ]changer\b/i,
  /\brevolutionary\b/i,
  /\beffortless(?:ly)?\b/i,
  /\bsupercharge\b/i,
  /\bbreathtaking\b/i,
  /\bjaw[- ]dropping\b/i,
  /\btailored\s+experience\b/i,
];

const INTERNAL_LEAKAGE_PATTERNS = [
  /\bModel\s+[AB]\b/,
  /\bSample\s+pending\b/i,
  /\bResults\s+pending\b/i,
  /\bNeeds\s+Paired\s+Video\s+Proof\b/i,
  /\(DEFINED\s+BEFORE\s+GENERATION\)/i,
  /\(VERIFIED\)/i,
  /public\/media\//i,
];

export function countEnglishWords(text) {
  const cleaned = String(text || '')
    .replace(/https?:\/\/\S+/g, ' ')
    .replace(/[^A-Za-z0-9.'-]+/g, ' ')
    .trim();
  if (!cleaned) return 0;
  return cleaned.split(/\s+/).filter((w) => /[A-Za-z0-9]/.test(w)).length;
}

export function measureKeywordDensity(text, keyword) {
  const totalWords = countEnglishWords(text);
  const kw = String(keyword || '').trim();
  if (!totalWords || !kw) return { totalWords, hits: 0, densityPct: 0 };
  const escaped = kw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+');
  const re = new RegExp(`(?<![A-Za-z0-9])${escaped}(?![A-Za-z0-9])`, 'gi');
  const hits = (String(text || '').match(re) || []).length;
  const kwWords = countEnglishWords(kw) || 1;
  const densityPct = Number((((hits * kwWords) / totalWords) * 100).toFixed(2));
  return { totalWords, hits, densityPct };
}

export function checkDoorwayRoute(route, gscVerifiedOverride = false) {
  const normalized = '/' + String(route || '').replace(/^\/+|\/+$/g, '');
  const isDoorway = DOORWAY_PATTERNS.some((re) => re.test(normalized));
  if (isDoorway && !gscVerifiedOverride) {
    return {
      ok: false,
      reason: `Route ${normalized} matches doorway blacklist (set gscVerifiedOverride: true only with verified GSC data).`,
    };
  }
  return { ok: true, route: normalized };
}

function extractJsonLdTypes(node, out = new Set()) {
  if (!node || typeof node !== 'object') return out;
  if (Array.isArray(node)) {
    for (const item of node) extractJsonLdTypes(item, out);
    return out;
  }
  if (node['@type']) {
    const types = Array.isArray(node['@type']) ? node['@type'] : [node['@type']];
    for (const t of types) if (typeof t === 'string') out.add(t);
  }
  if (node['@graph']) extractJsonLdTypes(node['@graph'], out);
  return out;
}

export function auditPageSnapshot(pageCfg, snap) {
  const issues = [];
  const warnings = [];
  const route = pageCfg.route || pageCfg.path || '';
  const archetype = (pageCfg.archetype || 'B').toUpperCase();
  const isPrompts = /prompts/i.test(route);
  const isVs = /\/vs\//i.test(route);

  const doorway = checkDoorwayRoute(route, Boolean(pageCfg.gscVerifiedOverride));
  if (!doorway.ok) issues.push(doorway.reason);

  const { totalWords, hits, densityPct } = measureKeywordDensity(
    snap.mainText || '',
    pageCfg.primaryKeyword || ''
  );

  if (archetype === 'B') {
    const compAvg = Number(pageCfg.competitorAvgWords || 0);
    const minWords = compAvg > 0 ? Math.max(2000, Math.min(3000, Math.round(compAvg * 1.15))) : 2000;
    if (totalWords < minWords) {
      issues.push(`${route}: main word count ${totalWords} < required ${minWords} (Archetype B floor).`);
    }
    if (totalWords > 3600) {
      warnings.push(`${route}: main word count ${totalWords} exceeds 3,600 ceiling.`);
    }
  } else {
    if (totalWords < 950 || totalWords > 1950) {
      warnings.push(`${route}: Archetype A word count ${totalWords} outside 1,000-1,800 target band.`);
    }
  }

  if (pageCfg.primaryKeyword && (densityPct < 1.5 || densityPct > 4.2)) {
    warnings.push(
      `${route}: primary keyword "${pageCfg.primaryKeyword}" density ${densityPct}% (${hits}/${totalWords}) outside recommended 1.8%-3.8% band.`
    );
  }

  if ((snap.faqCount || 0) < 8) {
    issues.push(`${route}: visible FAQ count ${snap.faqCount || 0} < required 8.`);
  }

  const foundSchemaTypes = new Set();
  for (const raw of snap.jsonLdBlocks || []) {
    try {
      extractJsonLdTypes(JSON.parse(raw), foundSchemaTypes);
    } catch {
      issues.push(`${route}: malformed JSON-LD script block.`);
    }
  }
  for (const forbidden of FORBIDDEN_SCHEMA_TYPES) {
    if (foundSchemaTypes.has(forbidden)) {
      issues.push(`${route}: forbidden commercial JSON-LD @type "${forbidden}" detected.`);
    }
  }
  if (archetype === 'B' && !foundSchemaTypes.has('Article')) {
    warnings.push(`${route}: Archetype B page should emit Article JSON-LD.`);
  }

  if (isPrompts) {
    if ((snap.promptCaseCount || 0) < 12) {
      issues.push(`${route}: prompts page has ${snap.promptCaseCount || 0} [data-prompt-case] cards (< 12 required).`);
    }
    if ((snap.copyPromptCount || 0) < 12) {
      issues.push(`${route}: prompts page has ${snap.copyPromptCount || 0} [data-copy-prompt] buttons (< 12 required).`);
    }
  }

  if (archetype === 'B' && !isVs && !snap.hasTocSidebar) {
    issues.push(`${route}: missing sticky left TOC [data-toc-sidebar].`);
  }
  if (isVs && !snap.hasSectionNav && !snap.hasTocSidebar) {
    warnings.push(`${route}: VS page should provide sticky top [data-section-nav] or [data-toc-sidebar].`);
  }

  for (const re of BANNED_AI_SLOP) {
    const m = String(snap.mainText || '').match(re);
    if (m) issues.push(`${route}: banned AI-slop phrase "${m[0]}" detected.`);
  }
  for (const re of INTERNAL_LEAKAGE_PATTERNS) {
    const m = String(snap.mainText || '').match(re);
    if (m) issues.push(`${route}: internal copy leakage "${m[0]}" detected.`);
  }

  if ((snap.brokenImages || 0) > 0) {
    issues.push(`${route}: ${snap.brokenImages} broken image(s).`);
  }
  if ((snap.overflowViewports || []).length > 0) {
    issues.push(`${route}: horizontal overflow at viewports ${snap.overflowViewports.join(', ')}.`);
  }

  return {
    route,
    archetype,
    ok: issues.length === 0,
    metrics: {
      totalWords,
      keywordHits: hits,
      densityPct,
      faqCount: snap.faqCount || 0,
      promptCaseCount: snap.promptCaseCount || 0,
      schemaTypes: [...foundSchemaTypes],
      brokenImages: snap.brokenImages || 0,
      videoCount: snap.videoCount || 0,
    },
    issues,
    warnings,
  };
}

async function runLiveAudit(projectDir, baseUrl, pages) {
  const pwEntry = ensurePlaywrightCore({ homeDir: os.homedir(), autoInstall: true });
  const pw = await import(pathToFileURL(pwEntry).href);
  const chromium = pw.chromium || pw.default?.chromium;
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const results = [];
  try {
    for (const pageCfg of pages) {
      const routePath = pageCfg.route || pageCfg.path || '/';
      const targetUrl = baseUrl.replace(/\/+$/, '') + routePath;
      const overflowViewports = [];
      let snap = null;

      for (const vp of [
        { name: '1440', width: 1440, height: 900 },
        { name: '768', width: 768, height: 1024 },
        { name: '390', width: 390, height: 844 },
      ]) {
        const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height } });
        const page = await context.newPage();
        await page.goto(targetUrl, { waitUntil: 'networkidle', timeout: 30000 });
        if (vp.name === '1440') {
          await page.evaluate(async () => {
            const step = Math.max(500, Math.floor(window.innerHeight * 0.8));
            for (let y = 0; y <= document.body.scrollHeight; y += step) {
              window.scrollTo(0, y);
              await new Promise((r) => setTimeout(r, 80));
            }
            window.scrollTo(0, 0);
          });
          await page.waitForTimeout(450);
        } else {
          await page.waitForTimeout(250);
        }

        const data = await page.evaluate(() => {
          const overflow = document.documentElement.scrollWidth > window.innerWidth + 1;
          if (window.innerWidth !== 1440) return { overflow };
          const main = document.querySelector('main') || document.body;
          const clone = main.cloneNode(true);
          clone.querySelectorAll('script, style, noscript').forEach((el) => el.remove());
          const mainText = (clone.innerText || clone.textContent || '').trim();
          const faqSection = document.querySelector('#faq, [data-faq-section]');
          const faqCount = faqSection
            ? faqSection.querySelectorAll('details, [data-faq-item], article, dt').length
            : 0;
          const jsonLdBlocks = [...document.querySelectorAll('script[type="application/ld+json"]')].map(
            (s) => s.textContent || ''
          );
          const brokenImages = [...document.querySelectorAll('img')].filter(
            (img) => !img.complete || img.naturalWidth === 0
          ).length;
          return {
            overflow,
            mainText,
            faqCount,
            jsonLdBlocks,
            brokenImages,
            videoCount: document.querySelectorAll('video').length,
            promptCaseCount: document.querySelectorAll('[data-prompt-case]').length,
            copyPromptCount: document.querySelectorAll('[data-copy-prompt]').length,
            hasTocSidebar: Boolean(document.querySelector('[data-toc-sidebar]')),
            hasSectionNav: Boolean(document.querySelector('[data-section-nav]')),
          };
        });

        if (data.overflow) overflowViewports.push(vp.name);
        if (vp.name === '1440') snap = data;
        await context.close();
      }

      results.push(auditPageSnapshot(pageCfg, { ...(snap || {}), overflowViewports }));
    }
  } finally {
    await browser.close();
  }
  return results;
}

async function main() {
  const args = parseCliArgs(process.argv.slice(2));
  const projectDir = path.resolve(String(args.project || process.cwd()));
  const baseUrl = args.url ? String(args.url) : '';
  const manifestCandidates = [
    args.manifest ? path.resolve(String(args.manifest)) : null,
    path.join(projectDir, '.site-workspace', 'expansion-pages.json'),
    path.join(projectDir, 'config', 'expansion-pages.json'),
  ].filter(Boolean);

  const manifestPath = manifestCandidates.find((p) => existsSync(p));
  if (!manifestPath) {
    console.error(JSON.stringify({ ok: false, error: 'Missing expansion-pages.json manifest.' }, null, 2));
    process.exit(1);
  }

  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
  const pages = Array.isArray(manifest.pages) ? manifest.pages : [];

  const staticChecks = pages.map((p) => ({
    route: p.route || p.path,
    ...checkDoorwayRoute(p.route || p.path, Boolean(p.gscVerifiedOverride)),
  }));

  const report = {
    projectDir,
    manifestPath,
    staticOk: staticChecks.every((c) => c.ok),
    staticChecks,
    liveResults: [],
  };

  if (baseUrl) {
    report.liveResults = await runLiveAudit(projectDir, baseUrl, pages);
  }

  const ok = report.staticOk && report.liveResults.every((r) => r.ok);
  console.log(JSON.stringify({ ok, ...report }, null, 2));
  process.exit(ok ? 0 : 1);
}

if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  main().catch((err) => {
    console.error(err?.stack || String(err));
    process.exit(1);
  });
}
