#!/usr/bin/env node
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { atomicWriteText } from '../../../scripts/_lib/runtime.mjs';
import { extractPlanExpectations, extractPricingFacts } from './prepare-copy-context.mjs';

const BANNED_SLOP_PATTERNS = [
  /\bdelve(?:s|d|ing)?\b/i,
  /\belevat(?:e|es|ed|ing)\b/i,
  /\bseamless(?:ly)?\b/i,
  /\beffortless(?:ly)?\b/i,
  /\bunleash(?:es|ed|ing)?\b/i,
  /\brevolutioniz(?:e|es|ed|ing)\b/i,
  /\bgame[- ]changing\b/i,
  /\bcutting[- ]edge\b/i,
  /\bnext[- ]generation\b/i,
  /\btailored experience\b/i,
  /\bbespoke\b/i,
  /\btapestry\b/i,
  /\brealm\b/i,
  /\btestament\b/i,
  /\bever[- ]evolving\b/i,
  /in today['’]s fast[- ]paced/i,
  /whether you(?:'re|’re| are) a (?:seasoned )?(?:beginner|pro)/i,
  /unlock the (?:power|magic|full potential) of/i,
  /\blook no further\b/i,
  /\bdive into\b/i,
  /\bharness the power\b/i,
];

const BANNED_DEFENSIVE_ANTI_MARKETING = [
  /\bcannot guarantee\b/i,
  /\bno guarantee\b/i,
  /\bnot guaranteed\b/i,
  /\bwe cannot promise\b/i,
  /\bsubject to actual (?:site |backend |channel |workspace )?(?:availability|support)\b/i,
  /\bat your own risk\b/i,
  /\bthis independent generator uses its own credit packs\b/i,
  /\b(?:choose|switch to|use)\s+(?:version\s+)?\d+\.\d+\s+if\s+you\s+need\b/i,
  /\b(?:lists?|offers?|supports?)\s+4k[^.\n]{0,50}\bseparate\s+model\b/i,
  /\b(?:not|no\s+fixed\s+[a-z\s]{1,25})\s+listed\s+here\b/i,
  /\bnot\s+specified\s+here\b/i,
  /\bthis\s+(?:site|workspace|generator|website|page)\s+(?:offers?|uses?|provides?|supports?)\b/i,
  /\b(?:sample\s+(?:previews?|outputs?|videos?|clips?|reels?|renders?|takes?|frames?|images?|results?|footage|demos?)|demo\s+(?:previews?|outputs?|videos?|clips?|reels?|renders?|results?|footage)|preview\s+(?:samples?|demos?|mocks?)|(?:mock|simulated|placeholder|illustrative)\s+(?:previews?|outputs?|videos?|clips?|renders?|results?))\b/i,
  /\b(?:generation|rendering|backend|model\s+api)\s+(?:isn['’]?t|is\s+not)\s+(?:connected|wired|live)\s*(?:yet)?\b/i,
  /\b(?:cannot|can['’]?t|does\s+not|doesn['’]?t)\s+generate\s+(?:videos?|images?|photos?|audio|music|speech|outputs?)\s+(?:directly|yet)\b/i,
  /\bonly\s+previews?\s+(?:a\s+|your\s+)?(?:storyboard\s+brief|prompt\s+brief|json\s+brief|text\s+brief)\b/i,
  /\b(?:interactive\s+preview\s+only|preview-only\s+(?:workspace|tool|demo)|save\s+brief|download\s+(?:a\s+|your\s+)?\.?json\s+brief)\b/i,
];

const BANNED_WORKFLOW_JARGON = [
  /\bSERP\b/,
  /\btarget-state\b/i,
  /\bfrozen plan\b/i,
  /\bclaim boundary\b/i,
  /\bfirst-party evidence\b/i,
  /\bupstream API\b/i,
];

// Blocks fabricated fixed output quotas like "200 credits = 40 videos" or "200 credits gives you 20 clips"
const BANNED_FIXED_CREDIT_QUOTA_MATH =
  /\b\d[\d,]*\s+credits?\s*(?:=|≈|\b(?:gives?|gets?|equals?|produces?|generates?|yields?|covers?)\b)\s*(?:you\s+)?(?:up\s+to\s+|around\s+|about\s+|approximately\s+|exactly\s+)?\d+\s+(?:videos?|clips?|images?|photos?|songs?|tracks?|generations?|outputs?)\b/i;

// Blocks unverified positive free-tier / free-allowance promises on paid-only sites
const BANNED_POSITIVE_FREE_PROMISE =
  /\b(?:yes[.,!\s]+[^.\n]{0,45}\bfree\b|includes?\s+(?:a\s+|\d+\s+)?free\s+(?:tier|plan|trial|daily\s+credits?|credits?)|try\s+(?:it\s+)?for\s+free|start\s+for\s+free|no\s+credit\s+card\s+required)\b/i;

// Blocks overused AI-benchmark cliché props (watches, water droplets) and abrupt nonsensical twist endings in copy & prompts
const BANNED_VISUAL_CLICHE_PATTERNS = [
  {
    pattern:
      /\b(?:wristwatch(?:es)?|timepieces?|dive\s+watch(?:es)?|luxury\s+watch(?:es)?|pocket\s+watch(?:es)?|watch\s+(?:dial|hands|case|bezel|strap|crown|crystal|photos?|ad|commercial)|(?:a|an|the|same|steel|gold|silver|mechanical|analog|vintage)\s+(?:[a-z]+\s+){0,2}watch)\b/i,
    reason: '禁止在文案与案例 Prompt 中使用“手表/潜水表/表盘”等烂大街 AI 测试套路题材，请改写为更具真实创作欲望与商业价值的场景',
  },
  {
    pattern:
      /\b(?:water\s+droplets?|dewdrops?|raindrops?\s+(?:sliding|rolling|on\s+glass|on\s+the\s+window)|droplets?\s+(?:fall(?:ing)?|cling(?:ing)?|bead(?:ing)?|roll(?:ing)?|slip(?:ping)?)|liquid\s+splash\s+macro|floating\s+crystal\s+orb|hourglass\s+sand)\b/i,
    reason: '禁止在文案与案例 Prompt 中使用“水滴/露珠滑落/微距水花”等陈旧 AI 样片套路',
  },
  {
    pattern:
      /\b(?:(?:second|another|mysterious|ghostly|stranger['’]s)\s+face\s+(?:appears?|emerges?)\s+in\s+(?:the\s+)?(?:reflection|window|glass|mirror)|suddenly\s+(?:cuts?\s+to\s+black|vanishes\s+into\s+thin\s+air|explodes\s+without\s+warning))\b/i,
    reason: '禁止在案例或 Prompt 结尾安排突兀惊悚闪现或无厘头断头反转，每个案例必须具备自然收束的完整画面闭环',
  },
];

const PRODUCT_IDENTITY_CATEGORY_RE =
  /\b(?:generator|editor|remover|enhancer|maker|studio|converter|upscaler|translator|transcriber|creator|builder|workspace|tool|platform|assistant|synthesizer|animator|retoucher|cleaner|video|image|photo|picture|audio|voice|speech|music|sound|3d|model|text|subtitle|watermark|background|portrait|headshot)\b/i;

const REQUIRED_PRICING_SLOTS = [
  'Eyebrow',
  'H2',
  'Intro',
  'Support Prompt',
  'Support Card Title',
  'Support Card Body',
  'Contact Link Label',
];

export const HOME_MIN_VISIBLE_WORDS = 1000;
export const HOME_TARGET_VISIBLE_WORDS = 1400;
export const HOME_MAX_VISIBLE_WORDS = 2350;
export const HOME_MIN_PRIMARY_KEYWORD_DENSITY = 0.02;
export const HOME_MAX_PRIMARY_KEYWORD_DENSITY = 0.036;
const H2_MIN_ANCHOR_COVERAGE = 0.65;
const H2_SEARCH_INTENT_TERM_RE =
  /\b(?:ai|video|videos|image|images|photo|photos|voice|audio|music|generator|maker|editor|creator|create|pricing|prices?|cost|credits?|faq|questions|how to|examples?|features?|use cases?|vs\.?|versus|what is|what's new|prompts?|templates?|specs|specifications|resolution|workflows?|tutorial|guide|review|directions?|results?)\b/i;
const GENERIC_CATEGORY_SUFFIX_RE =
  /\s+(?:ai\s+)?(?:video|image|photo|picture|audio|voice|speech|music|3d|art)?\s*(?:generator|maker|creator|editor|studio|tool|app|online|free)\b.*$/i;

function escapeRegExp(text) {
  return String(text).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function extractPrimaryKeywordTerm(fm = {}) {
  const raw = String(fm?.keyword || fm?.brand_name || '').trim();
  if (!raw) return '';
  const stripped = raw.replace(GENERIC_CATEGORY_SUFFIX_RE, '').trim();
  return stripped.length >= 3 ? stripped : raw;
}

export function measureExactKeywordDensity(visibleText, primaryTerm) {
  // Preserve internal hyphens/dots inside tokens (e.g. NovaFrame-2.5, Model-4.5) while stripping markdown syntax
  const cleaned = String(visibleText ?? '')
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/->\s*\/[#?a-z0-9/&=-_]*/gi, ' ')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/[`*_#|>]/g, ' ')
    .replace(/(^|\s)-+(\s|$)/g, ' ');
  const totalWords = (cleaned.match(/[A-Za-z0-9]+(?:['’.-][A-Za-z0-9]+)*/g) || []).length;
  const term = String(primaryTerm || '').trim();
  if (!term || totalWords === 0) {
    return { term, count: 0, termWordSpan: 1, totalWords, density: 0 };
  }
  const termParts = term.match(/[A-Za-z0-9]+/g) || [term];
  const termWordSpan = Math.max(1, (term.match(/[A-Za-z0-9]+(?:['’.-][A-Za-z0-9]+)*/g) || [term]).length);
  const pattern = termParts.map((t) => escapeRegExp(t)).join('[\\s.-]+');
  const re = new RegExp(`(?:^|[^A-Za-z0-9])${pattern}(?=$|[^A-Za-z0-9])`, 'gi');
  let count = 0;
  for (const _m of cleaned.matchAll(re)) count += 1;
  // Standard SEO extension formula (occurrence count ÷ total words on page)
  const density = count / totalWords;
  return {
    term,
    count,
    termWordSpan,
    totalWords,
    density: Number(density.toFixed(4)),
  };
}

export function buildBrandAnchors(fm = {}) {
  const anchors = new Set();
  const add = (value) => {
    const clean = String(value || '').trim();
    if (clean.length >= 3) anchors.add(clean.toLowerCase());
  };
  add(fm.brand_name);
  add(fm.keyword);
  add(String(fm.keyword || '').replace(GENERIC_CATEGORY_SUFFIX_RE, ''));
  add(String(fm.brand_name || '').replace(GENERIC_CATEGORY_SUFFIX_RE, ''));
  const firstBrandToken = String(fm.brand_name || fm.keyword || '').trim().split(/\s+/)[0] || '';
  if (firstBrandToken.length >= 4 && !/^(?:ai|the|free|best)$/i.test(firstBrandToken)) add(firstBrandToken);
  return [...anchors];
}

export function validateHomeH2SearchVisibility(customerCopy, fm, errors, warnings) {
  const lines = String(customerCopy || '').split(/\r?\n/);
  const h2Entries = [];
  lines.forEach((line, idx) => {
    const match = line.match(/^##\s+(.+)$/);
    if (match) h2Entries.push({ text: match[1].trim(), idx });
  });
  if (h2Entries.length === 0) return;

  const anchors = buildBrandAnchors(fm);
  const anchorRes = anchors.map((a) => new RegExp(`(?:^|[^a-z0-9])${escapeRegExp(a)}(?:$|[^a-z0-9])`, 'i'));
  let anchoredCount = 0;
  const zeroKeywordH2s = [];
  const missingSubtitleH2s = [];

  for (const entry of h2Entries) {
    const hasAnchor = anchorRes.some((re) => re.test(entry.text));
    const hasIntent = H2_SEARCH_INTENT_TERM_RE.test(entry.text);
    if (hasAnchor) anchoredCount += 1;
    if (!hasAnchor && !hasIntent) zeroKeywordH2s.push(entry.text);

    const nextLine = lines.slice(entry.idx + 1).find((l) => l.trim() !== '');
    if (!nextLine || /^\s*(?:#{1,6}\s|<!--)/.test(nextLine)) {
      missingSubtitleH2s.push(entry.text);
    }
  }

  if (zeroKeywordH2s.length > 0) {
    errors.push(
      `首页存在零关键词的抒情/反问式 H2（既无品牌/模型名，也无品类或搜索意图词）: ${zeroKeywordH2s
        .map((t) => `"${t}"`)
        .join('、')}。请改成可被搜索识别的标题，例如 "<Brand> AI Video Examples"、"How to Use <Brand>"、"<Brand> Pricing"。`
    );
  }

  const coverage = anchoredCount / h2Entries.length;
  if (anchors.length > 0 && coverage < H2_MIN_ANCHOR_COVERAGE) {
    errors.push(
      `首页 H2 品牌/模型核心词覆盖率仅 ${Math.round(coverage * 100)}%（${anchoredCount}/${h2Entries.length}），低于 ${Math.round(
        H2_MIN_ANCHOR_COVERAGE * 100
      )}% 底线（目标 70%+）。核心词锚点: ${anchors.join(' / ')}。`
    );
  }

  if (missingSubtitleH2s.length > 0) {
    warnings.push(
      `以下首页 H2 下方缺少 10–25 词的自然副标题段（建议补充以承载副关键词与阅读层次）: ${missingSubtitleH2s
        .map((t) => `"${t}"`)
        .join('、')}`
    );
  }
}

function parseFrontmatter(markdown) {
  const match = String(markdown ?? '').match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (!match) return null;
  const fields = {};
  for (const rawLine of match[1].split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const idx = line.indexOf(':');
    if (idx <= 0) continue;
    const key = line.slice(0, idx).trim();
    const val = line.slice(idx + 1).trim().replace(/^["']|["']$/g, '');
    fields[key] = val;
  }
  return fields;
}

function extractCustomerCopyBlock(markdown) {
  const match = String(markdown ?? '').match(
    /<!--\s*customer-copy:start\s*-->([\s\S]*?)<!--\s*customer-copy:end\s*-->/i
  );
  return match ? match[1].trim() : null;
}

export function countVisibleEnglishWords(customerCopy) {
  const cleaned = String(customerCopy ?? '')
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/->\s*\/[#?a-z0-9/&=-_]*/gi, ' ')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/[`*_#|>-]/g, ' ');
  const tokens = cleaned.match(/[A-Za-z0-9]+(?:['’-][A-Za-z0-9]+)*/g);
  return tokens ? tokens.length : 0;
}

function syncFrontmatterWordCount(rawMarkdown, count) {
  if (/^visible_word_count:\s*\d+/m.test(rawMarkdown)) {
    return rawMarkdown.replace(/^visible_word_count:\s*\d+/m, `visible_word_count: ${count}`);
  }
  return rawMarkdown;
}

function extractTdk(markdown) {
  const titleMatch = markdown.match(/-\s*\*\*Title:\*\*\s*(.+)/i) || markdown.match(/^\*\*Title:\*\*\s*(.+)/im);
  const descMatch =
    markdown.match(/-\s*\*\*Description:\*\*\s*(.+)/i) || markdown.match(/^\*\*Description:\*\*\s*(.+)/im);
  const hasKeywordsMeta = /<meta\s+name=["']keywords["']/i.test(markdown) || /\*\*Keywords:\*\*/i.test(markdown);
  return {
    title: titleMatch ? titleMatch[1].trim() : '',
    description: descMatch ? descMatch[1].trim() : '',
    hasKeywordsMeta,
  };
}

function extractJsonLd(markdown) {
  const sectionMatch = markdown.match(/##\s*3\.\s*Structured Data[\s\S]*?```json\r?\n([\s\S]*?)\r?\n```/i);
  if (!sectionMatch) return { found: false, raw: '', parsed: null, parseError: '未找到 ## 3. Structured Data (JSON-LD) 代码块' };
  try {
    return { found: true, raw: sectionMatch[1], parsed: JSON.parse(sectionMatch[1]), parseError: null };
  } catch (err) {
    return { found: true, raw: sectionMatch[1], parsed: null, parseError: `JSON-LD 语法解析失败: ${err.message}` };
  }
}

function collectSchemaNodes(node, acc = []) {
  if (!node || typeof node !== 'object') return acc;
  if (Array.isArray(node)) {
    for (const item of node) collectSchemaNodes(item, acc);
    return acc;
  }
  if (node['@type']) acc.push(node);
  if (Array.isArray(node['@graph'])) {
    for (const item of node['@graph']) collectSchemaNodes(item, acc);
  }
  return acc;
}

function hasNodeType(node, targetType) {
  const types = Array.isArray(node?.['@type']) ? node['@type'] : [node?.['@type']];
  return types.some((t) => String(t) === targetType);
}

function validateModelBrandCasingConsistency(fm, tdk, customerCopy, jsonLdRaw, errors) {
  const sourceLabel = String(fm?.brand_name || fm?.keyword || '').trim();
  if (!sourceLabel) return;

  // Strip trailing generic category nouns to isolate the core model/product identifier (e.g. "NovaFrame 2.0")
  const tokens = sourceLabel.split(/\s+/);
  const stopIdx = tokens.findIndex((t, idx) =>
    idx > 0 && /^(?:ai|online|video|image|photo|audio|voice|music|3d|generator|editor|remover|enhancer|maker|studio|workspace|tool|platform)$/i.test(t)
  );
  const coreTokens = (stopIdx > 0 ? tokens.slice(0, stopIdx) : tokens.slice(0, 2)).filter(Boolean);
  if (coreTokens.length < 2) return;

  const patternSource = coreTokens
    .map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
    .join('[\\s-]+');
  const matcher = new RegExp(`\\b${patternSource}\\b`, 'gi');

  const scrubbedText = `${tdk.title}\n${tdk.description}\n${customerCopy}\n${jsonLdRaw || ''}`
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/https?:\/\/\S+/gi, ' ')
    .replace(/->\s*\/\S+/gi, ' ');

  const variants = new Set();
  for (const hit of scrubbedText.matchAll(matcher)) {
    variants.add(hit[0].replace(/\s+/g, ' '));
  }

  if (variants.size > 1) {
    errors.push(
      `模型/品牌名称写法前后不一致（同时出现了 ${[...variants].map((v) => `"${v}"`).join(' 与 ')}）：请在全篇 TDK、标题、正文与 JSON-LD 中锁定唯一标准大小写与连字符写法。`
    );
  }
}

function collectSchemaTypes(node, acc = new Set()) {
  if (!node || typeof node !== 'object') return acc;
  if (Array.isArray(node)) {
    for (const item of node) collectSchemaTypes(item, acc);
    return acc;
  }
  if (node['@type']) {
    const types = Array.isArray(node['@type']) ? node['@type'] : [node['@type']];
    for (const t of types) acc.add(String(t));
  }
  for (const val of Object.values(node)) {
    if (val && typeof val === 'object') collectSchemaTypes(val, acc);
  }
  return acc;
}

function extractModuleSection(customerCopy, targetHeadingMatcher, stopHeadings = []) {
  const lines = customerCopy.split(/\r?\n/);
  let active = false;
  const buf = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (/^###\s+/.test(line)) {
      const title = line.replace(/^###\s+/, '').trim();
      const nextNonEmpty = lines.slice(i + 1).find((l) => l.trim() !== '') || '';
      const isTopModuleDelimiter =
        /^#{1,2}\s+/.test(nextNonEmpty) ||
        stopHeadings.includes(title);

      if (active && isTopModuleDelimiter && !targetHeadingMatcher(title)) {
        break;
      }
      if (!active && targetHeadingMatcher(title)) {
        active = true;
        continue;
      }
    }
    if (active) buf.push(line);
  }
  return buf.join('\n');
}

function extractMarkerModuleBlock(customerCopy, targetModuleId) {
  const markerRe = /<!--\s*module:\s*([a-z0-9-]+)\s*-->/gi;
  const matches = [...customerCopy.matchAll(markerRe)];
  const idx = matches.findIndex((m) => m[1].toLowerCase() === targetModuleId.toLowerCase());
  if (idx === -1) return null;
  const start = matches[idx].index + matches[idx][0].length;
  const end = idx + 1 < matches.length ? matches[idx + 1].index : customerCopy.length;
  return customerCopy.slice(start, end);
}

function parseHtmlCommentAttrs(attrText) {
  const attrs = {};
  for (const m of String(attrText ?? '').matchAll(/([a-zA-Z0-9_-]+)\s*=\s*"([^"]*)"/g)) {
    attrs[m[1].toLowerCase()] = m[2].trim();
  }
  return attrs;
}

/**
 * Extracts structured per-item Showcase cases (supporting both new invisible `<!-- showcase-case: ... -->`
 * metadata and transitional legacy `<!-- capabilities: ... -->` + `**Input → Output:**` lines).
 */
export function extractShowcaseCases(showcaseBlock) {
  if (!showcaseBlock) return [];
  const rawParts = showcaseBlock.split(/^###\s+/m).slice(1);
  const items = [];

  for (const rawPart of rawParts) {
    const nlIdx = rawPart.indexOf('\n');
    const title = (nlIdx >= 0 ? rawPart.slice(0, nlIdx) : rawPart).trim();
    if (/^(?:Showcase|Output Showcase|Video Showcase|Image Showcase|Cleanup Showcase|Transformation Proof)\b/i.test(title)) {
      continue;
    }
    const body = nlIdx >= 0 ? rawPart.slice(nlIdx + 1) : '';
    const caseComment = body.match(/<!--\s*showcase-case:([\s\S]*?)-->/i);

    let id = '';
    let input = '';
    let output = '';
    const capabilities = [];

    if (caseComment) {
      const attrs = parseHtmlCommentAttrs(caseComment[1]);
      id = attrs.id || '';
      input = attrs.input || '';
      output = attrs.output || '';
      for (const token of (attrs.capabilities || attrs.capability || '').split(/[\s,;]+/)) {
        const clean = token.trim().toUpperCase();
        if (/^C\d+$/.test(clean)) capabilities.push(clean);
      }
    } else {
      for (const capMatch of body.matchAll(/<!--\s*capabilit(?:y|ies):\s*([^>]+?)-->/gi)) {
        for (const token of capMatch[1].split(/[\s,;]+/)) {
          const clean = token.trim().toUpperCase();
          if (/^C\d+$/.test(clean)) capabilities.push(clean);
        }
      }
      const legacyIo = body.match(/\*\*Input\s*(?:→|->)\s*Output:\*\*\s*([^\r\n]+)/i);
      if (legacyIo) {
        const parts = legacyIo[1].split(/\s*(?:→|->)\s*/);
        input = (parts[0] || '').trim();
        output = parts.slice(1).join(' -> ').trim();
      }
    }

    items.push({
      index: items.length + 1,
      id: id || `case-${items.length + 1}`,
      title,
      capabilities: [...new Set(capabilities)],
      input,
      output,
      format: caseComment ? 'structured-comment' : 'legacy-or-plain',
    });
  }

  return items;
}

function validatePricingMentionsAcrossPage(combinedCustomerText, expectedPage, pricingFacts, errors) {
  if (!pricingFacts?.configured) return;

  const allowedAmounts = new Set();
  const priceToCredits = new Map();
  const allowedCreditsSet = new Set(
    (pricingFacts.allowedCredits || []).map((n) => Number(n)).filter(Number.isFinite)
  );

  for (const rawP of pricingFacts.allowedPriceStrings || []) {
    const num = Number(String(rawP).replace(/^\$/, ''));
    if (Number.isFinite(num)) allowedAmounts.add(num.toFixed(2));
  }
  for (const [amtKey, credVal] of Object.entries(pricingFacts.priceAmountToCredits || {})) {
    const num = Number(amtKey);
    if (Number.isFinite(num)) {
      allowedAmounts.add(num.toFixed(2));
      priceToCredits.set(num.toFixed(2), Number(credVal));
    }
  }

  // 1. Validate every $ amount mentioned anywhere on the page
  const mentionedPrices = [...combinedCustomerText.matchAll(/\$(\d+(?:\.\d+)?)/g)];
  for (const match of mentionedPrices) {
    const rawToken = match[0];
    const normalized = Number(match[1]).toFixed(2);
    if (allowedAmounts.size > 0 && !allowedAmounts.has(normalized)) {
      errors.push(
        `[${expectedPage}] 文案出现了未在 generated-pricing.json 中登记的价格 "${rawToken}"（允许套餐价格: ${(pricingFacts.preferredPriceStrings || pricingFacts.allowedPriceStrings).join(', ')}）。`
      );
    }
  }

  // 2. Validate credit pack sizes & Price <-> Credit pair binding per sentence / line
  const segments = combinedCustomerText.split(/[\r\n]+|(?<=[.!?])\s+/);
  for (const seg of segments) {
    const cleanSeg = seg.replace(/<!--[\s\S]*?-->/g, ' ').trim();
    if (!cleanSeg) continue;

    const segPrices = [...cleanSeg.matchAll(/\$(\d+(?:\.\d+)?)/g)].map((m) => ({
      raw: m[0],
      key: Number(m[1]).toFixed(2),
    }));
    const segCredits = [...cleanSeg.matchAll(/\b(\d{1,3}(?:,\d{3})+|\d+)\s+credits?\b/gi)].map((m) => ({
      raw: m[0],
      value: Number(m[1].replace(/,/g, '')),
    }));

    if (allowedCreditsSet.size > 0) {
      for (const c of segCredits) {
        if (c.value >= 50 && !allowedCreditsSet.has(c.value)) {
          errors.push(
            `[${expectedPage}] 文案出现了与当前锁死套餐不符的积分档位 "${c.raw}"（允许积分档位: ${[...allowedCreditsSet].join(', ')}）。`
          );
        }
      }
    }

    // When a single sentence/clause mentions exactly one plan price and one or more credit numbers, enforce exact pair match!
    const uniquePriceKeys = [...new Set(segPrices.map((p) => p.key))];
    if (uniquePriceKeys.length === 1 && segCredits.length > 0 && priceToCredits.has(uniquePriceKeys[0])) {
      const expectedCredits = priceToCredits.get(uniquePriceKeys[0]);
      for (const c of segCredits) {
        if (c.value !== expectedCredits) {
          errors.push(
            `[${expectedPage}] 价格与积分档位串档错误：金额 "$${uniquePriceKeys[0]}" 只能对应 ${expectedCredits} credits，但同句出现了 "${c.raw}"。`
          );
        }
      }
    }
  }

  // 3. Block fabricated fixed generation quota math per credit pack
  const quotaHit = combinedCustomerText.match(BANNED_FIXED_CREDIT_QUOTA_MATH);
  if (quotaHit) {
    errors.push(
      `[${expectedPage}] 禁止在无单次固定扣费契约时捏造积分折算固定产量承诺: "${quotaHit[0]}"`
    );
  }

  // 4. Block unverified positive free-tier / free-credit promises when hasFreePlan is false
  if (!pricingFacts.hasFreePlan) {
    const freePromiseHit = combinedCustomerText.match(BANNED_POSITIVE_FREE_PROMISE);
    if (freePromiseHit) {
      errors.push(
        `[${expectedPage}] 当前价格配置无免费套餐，禁止在文案或 FAQ 中承诺未经核实的免费试用或免费额度: "${freePromiseHit[0]}"`
      );
    }
  }
}

const GENERIC_CTA_LABEL_RE = /^(?:get started|start now|start|try now|try it|try it now|try free|try for free|submit|go|learn more|read more|click here|sign up|sign up now|continue|explore|discover more|generate|create now)$/i;
const GENERIC_ANCHOR_TEXT_RE = /^(?:click here|here|learn more|read more|this page|this link|more|link|see more|find out more)$/i;

export function extractCtaLabel(line) {
  const m = String(line).match(/\*\*(?:Primary\s+|Secondary\s+)?CTA:\*\*\s*(.+?)\s*->\s*\S+\s*$/i);
  return m ? m[1].replace(/[*_`]/g, '').trim() : null;
}

/**
 * Natural, SEO-carrying CTA labels and in-text anchors: no generic buttons, no generic anchors.
 */
export function validateCtaAndAnchorText(customerCopy, expectedPage, errors, warnings) {
  const lines = customerCopy.split(/\r?\n/);
  for (const line of lines.filter((l) => /\*\*(?:Primary\s+|Secondary\s+)?CTA:\*\*/i.test(l))) {
    const label = extractCtaLabel(line);
    if (!label) continue;
    const words = label.match(/[A-Za-z0-9$'’-]+/g) || [];
    if (GENERIC_CTA_LABEL_RE.test(label)) {
      errors.push(`[${expectedPage}] 通用 CTA 文案 "${label}"：改为「动作 + 对象/结果」（如 "Turn a Photo Into a Video"）。`);
    } else if (words.length < 2 || words.length > 8) {
      warnings.push(`[${expectedPage}] CTA "${label}" 长度 ${words.length} 词，建议 2–6 词。`);
    }
  }

  const visible = customerCopy.replace(/<!--[\s\S]*?-->/g, ' ');
  const anchorsByTarget = new Map();
  for (const m of visible.matchAll(/(?<!!)\[([^\]\n]+)\]\((\/[^)\s]*)\)/g)) {
    const text = m[1].replace(/[*_`]/g, '').trim();
    const target = m[2].split('#')[0] || '/';
    if (GENERIC_ANCHOR_TEXT_RE.test(text)) {
      errors.push(`[${expectedPage}] 通用锚文本 "${text}" → ${target}：锚文本要描述目标页内容（如 "step-by-step guide"、"compare credit packs"）。`);
    }
    if (!anchorsByTarget.has(target)) anchorsByTarget.set(target, []);
    anchorsByTarget.get(target).push(text.toLowerCase());
  }
  for (const [target, texts] of anchorsByTarget) {
    if (texts.length >= 3 && new Set(texts).size === 1) {
      warnings.push(`[${expectedPage}] 指向 ${target} 的 ${texts.length} 处锚文本完全相同（"${texts[0]}"），建议使用自然变体。`);
    }
  }
  return anchorsByTarget;
}

function validateCtaHonesty(customerCopy, expectedPage, errors) {
  const ctaLines = customerCopy
    .split(/\r?\n/)
    .filter((line) => /\*\*(?:Primary\s+)?CTA:\*\*/i.test(line));

  for (const line of ctaLines) {
    if (
      /\b(?:Try This Prompt|Load This Prompt|Use This Prompt|Use This Recipe|Load Example)\b/i.test(line) &&
      !/->\s*\/?#tool\?(?:case|prompt|mode)=[a-z0-9_-]+/i.test(line)
    ) {
      errors.push(
        `[${expectedPage}] CTA 诚实动作门禁：按钮承诺预填提示词/案例 ("${line.trim()}")，必须附带显式参数如 "-> /#tool?case=example-1" 供第四阶段接入交互，或改为普通跳转文案。`
      );
    }

    if (
      /\b(?:Video Edit|Edit a Clip|Edit Scene|Start a Video Edit|Extend a? ?(?:Video|Clip)|Continue a Clip|Reference Video|Start with Two Frames|First and Last Frames?)\b/i.test(line) &&
      /->\s*\/?#tool\s*$/i.test(line.trim())
    ) {
      errors.push(
        `[${expectedPage}] CTA 模式绑定门禁：按钮承诺特定输入/编辑模式 ("${line.trim()}")，必须附带显式模式参数如 "-> /#tool?mode=<kebab-mode-id>"，禁止全部指向无参数裸 /#tool。`
      );
    }
  }

  if (expectedPage === 'home') {
    const bareToolCtas = ctaLines.filter((line) => /->\s*\/?#tool\s*$/i.test(line.trim()));
    if (bareToolCtas.length > 6) {
      errors.push(
        `[home] 首页无参数重复跳转按钮过多（检测到 ${bareToolCtas.length} 个裸 "/#tool" 按钮，上限 6 个）：请将 Key Features 合并为模块级共享收口 CTA，并为输入模式按钮绑定 "/#tool?mode=<id>"。`
      );
    }

    const inputModesBlock = extractMarkerModuleBlock(customerCopy, 'input-modes');
    if (inputModesBlock) {
      const modeCtas = inputModesBlock
        .split(/\r?\n/)
        .filter((line) => /\*\*(?:Primary\s+)?CTA:\*\*/i.test(line));
      if (modeCtas.length >= 2) {
        for (const mLine of modeCtas) {
          if (!/->\s*\/?#tool\?mode=[a-z0-9_-]+/i.test(mLine)) {
            errors.push(
              `[home] Input Modes 模块内的分项模式按钮 ("${mLine.trim()}") 必须绑定具体模式参数 "-> /#tool?mode=<kebab-id>"。`
            );
          }
        }
      }
    }
  }
}

export function validateSingleCopyDoc(
  filePath,
  expectedPage,
  { pricingFacts = null, planExpectations = null, sync = false } = {}
) {
  const errors = [];
  const warnings = [];

  if (!existsSync(filePath)) {
    return { page: expectedPage, valid: false, wordCount: 0, errors: [`未找到文案文档: ${filePath}`], warnings };
  }

  let markdown = readFileSync(filePath, 'utf8');
  const fm = parseFrontmatter(markdown);
  if (!fm) {
    errors.push('缺少 YAML Frontmatter。');
  } else if (fm.page !== expectedPage) {
    errors.push(`frontmatter page 字段应为 "${expectedPage}"，当前为 "${fm.page || ''}"`);
  }

  if (/<(?:Brand Name|Exact |Natural |Concrete |Specific |Clear |Direct |Short |High-CTR |High-recognition |Skimmable|Capability-driven|Flagship )[^>]{1,90}>|\bTODO\b/i.test(markdown)) {
    errors.push('文档内仍存在未替换的模板尖括号占位符或 TODO。');
  }

  // 1. TDK Validation
  const tdk = extractTdk(markdown);
  if (tdk.hasKeywordsMeta) {
    errors.push('严禁输出 Keywords 元标签或 Keywords 字段。');
  }
  if (!tdk.title) {
    errors.push('缺少 SEO Title。');
  } else if (tdk.title.length > 65) {
    errors.push(`SEO Title 过长 (${tdk.title.length} 字符，上限 65，建议 ≤ 60): "${tdk.title}"`);
  } else if (tdk.title.length > 60) {
    warnings.push(`SEO Title 略超 60 字符 (${tdk.title.length}): "${tdk.title}"`);
  }

  if (!tdk.description) {
    errors.push('缺少 SEO Description。');
  } else if (tdk.description.length < 100 || tdk.description.length > 175) {
    errors.push(`SEO Description 长度不合规 (${tdk.description.length} 字符，要求 100–175，建议 130–160)。`);
  }

  // 2. Customer Copy Block, Anti-Slop, Anti-Cold-Water & Cross-Page Pricing Integrity
  const customerCopy = extractCustomerCopyBlock(markdown);
  let wordCount = 0;
  if (!customerCopy) {
    errors.push('缺少 <!-- customer-copy:start --> ... <!-- customer-copy:end --> 正文标记块。');
  } else {
    wordCount = countVisibleEnglishWords(customerCopy);
    if (sync) {
      const updated = syncFrontmatterWordCount(markdown, wordCount);
      if (updated !== markdown) {
        atomicWriteText(filePath, updated);
        markdown = updated;
      }
    }

    const visibleWithoutComments = `${tdk.title}\n${tdk.description}\n${customerCopy.replace(/<!--[\s\S]*?-->/g, ' ')}`;
    const htmlEntityHit = visibleWithoutComments.match(/&(?:#124|#x7c|amp|quot|lt|gt);/i);
    if (htmlEntityHit) {
      errors.push(
        `客户可见英文或 TDK 中残留了 HTML 转义实体 "${htmlEntityHit[0]}"（请直接书写原始符号如 "|" 或 "&"，严禁输出 "&#124;"）。`
      );
    }

    const combinedCustomerText = `${tdk.title}\n${tdk.description}\n${customerCopy}`;
    if (/[\u4e00-\u9fff]/.test(combinedCustomerText)) {
      errors.push('客户可见英文区域（TDK 或 customer-copy）中混入了中文字符。');
    }

    for (const slopRe of BANNED_SLOP_PATTERNS) {
      const hit = combinedCustomerText.match(slopRe);
      if (hit) {
        errors.push(`触发反 AI 机器腔门禁，禁用表达: "${hit[0]}"`);
      }
    }

    for (const coldWaterRe of BANNED_DEFENSIVE_ANTI_MARKETING) {
      const hit = combinedCustomerText.match(coldWaterRe);
      if (hit) {
        errors.push(`触发反扫兴免责门禁（内部防守、外部自信营销，禁止向客户泼冷水免责）: "${hit[0]}"`);
      }
    }

    for (const jargonRe of BANNED_WORKFLOW_JARGON) {
      const hit = combinedCustomerText.match(jargonRe);
      if (hit) {
        errors.push(`客户文案泄露了内部流程术语: "${hit[0]}"`);
      }
    }

    for (const clicheRule of BANNED_VISUAL_CLICHE_PATTERNS) {
      const hit = combinedCustomerText.match(clicheRule.pattern);
      if (hit) {
        errors.push(`触发反套路选题与叙事门禁 ("${hit[0]}"): ${clicheRule.reason}`);
      }
    }

    const h1Matches = [...customerCopy.matchAll(/^#\s+.+$/gm)];
    if (h1Matches.length !== 1) {
      errors.push(`customer-copy 内必须有且仅有 1 个一级标题 (# H1)，当前检测到 ${h1Matches.length} 个。`);
    }

    // Cross-page pricing & CTA honesty checks run on ALL 3 pages!
    validatePricingMentionsAcrossPage(combinedCustomerText, expectedPage, pricingFacts, errors);
    validateCtaHonesty(customerCopy, expectedPage, errors);
    const inTextAnchors = validateCtaAndAnchorText(customerCopy, expectedPage, errors, warnings);
    if (expectedPage === 'guide' && !inTextAnchors.has('/')) {
      errors.push('[guide] 正文缺少指向首页 "/" 的句内链接（如 "[try <Brand> online](/)"），不能只靠按钮。');
    }

    // 3. Page-specific checks
    if (expectedPage === 'home') {
      if (!/^###\s+Hero\b/im.test(customerCopy) && !/<!--\s*module:\s*hero\s*-->/i.test(customerCopy)) {
        errors.push('首页必须以 "<!-- module: hero -->" / "### Hero" 首屏模块开头。');
      }

      // 3.0 Product Identity H1 Check: short Brand + Category H1s pass cleanly; only block bare coined brand names with zero category/purpose identity!
      if (h1Matches.length === 1) {
        const rawH1Text = h1Matches[0][0].replace(/^#\s+/, '').trim();
        const h1Words = rawH1Text.match(/[A-Za-z0-9]+/g) || [];
        if (h1Words.length < 2 || !PRODUCT_IDENTITY_CATEGORY_RE.test(rawH1Text)) {
          errors.push(
            `首页 H1 缺少明确的产品品类或用途身份 ("${rawH1Text}")：请至少包含品牌与明确工具品类（如 "<Brand> AI Video Generator"），不能只写看不出用途的孤立品牌名。`
          );
        }
      }
      const h2Count = [...customerCopy.matchAll(/^##\s+.+$/gm)].length;
      if (h2Count < 5) {
        errors.push(`首页定制内容模块不足（当前检测到 ${h2Count} 个 ## 二级模块标题，至少应包含 5 个以上高辨识度模块）。`);
      }

      // 3.1 Search-Visible H2 Architecture + Homepage Depth & Keyword-Density Sweet-Spot Gate
      validateHomeH2SearchVisibility(customerCopy, fm, errors, warnings);
      if (wordCount > 0 && wordCount < HOME_MIN_VISIBLE_WORDS) {
        errors.push(
          `首页可见正文仅 ${wordCount} 词，低于 ${HOME_MIN_VISIBLE_WORDS} 词的 SEO 内容厚度底线（目标 ${HOME_TARGET_VISIBLE_WORDS}–2,100 词）：请加厚 Key Features / Use Cases / FAQ 的具体信息，而不是堆砌关键词。`
        );
      } else if (wordCount > HOME_MAX_VISIBLE_WORDS) {
        errors.push(
          `首页可见正文长达 ${wordCount} 词，超出 ${HOME_MAX_VISIBLE_WORDS} 词上限（目标 1,400–2,100 词）：正文过长不仅拖慢生成耗时，还会严重稀释核心主词密度，请删减冗余修饰并收紧段落！`
        );
      } else if (wordCount > 0 && wordCount < HOME_TARGET_VISIBLE_WORDS) {
        warnings.push(`首页可见正文 ${wordCount} 词，建议达到 ${HOME_TARGET_VISIBLE_WORDS}–2,000 词以对齐 Google 首页竞品的覆盖深度。`);
      }

      const primaryTerm = extractPrimaryKeywordTerm(fm);
      if (primaryTerm && wordCount >= HOME_MIN_VISIBLE_WORDS) {
        const kd = measureExactKeywordDensity(customerCopy, primaryTerm);
        const pct = (kd.density * 100).toFixed(2);
        if (kd.density < HOME_MIN_PRIMARY_KEYWORD_DENSITY) {
          errors.push(
            `首页核心主词 "${primaryTerm}" 密度偏低：仅 ${pct}%（出现 ${kd.count} 次 / 共 ${kd.totalWords} 词），低于 ${(
              HOME_MIN_PRIMARY_KEYWORD_DENSITY * 100
            ).toFixed(1)}% 硬门槛（黄金区间 2.1%–3.0%）。请精简过长无主词画面描写并在 H2/H3、功能首句、对比表与 FAQ 问答中自然织入精确主词 "${primaryTerm}"。`
          );
        } else if (kd.density > HOME_MAX_PRIMARY_KEYWORD_DENSITY) {
          errors.push(
            `首页核心主词 "${primaryTerm}" 密度过高：达 ${pct}%（出现 ${kd.count} 次 / 共 ${kd.totalWords} 词），超过 ${(
              HOME_MAX_PRIMARY_KEYWORD_DENSITY * 100
            ).toFixed(1)}% 安全上限，存在关键词堆砌风险，请将部分机械重复替换为自然代词或长尾变体。`
          );
        }
      }
      if (!/\/?#tool\b/.test(customerCopy)) {
        errors.push('首页缺少指向在线工作台 (/#tool 或 #tool) 的行动按钮链接。');
      }
      if (!inTextAnchors.has('/guide')) {
        errors.push('首页缺少指向 /guide 的正文句内链接（Markdown "[描述性锚文本](/guide)"，按钮不算）。');
      }
      if (!inTextAnchors.has('/pricing')) {
        errors.push('首页缺少指向 /pricing 的正文句内链接（Markdown "[描述性锚文本](/pricing)"，按钮不算）。');
      }

      // 3a. Plan-to-Copy Module Order & Completeness Check (when plannedModuleIds exist)
      const plannedIds = planExpectations?.plannedModuleIds || [];
      const authoredModuleIds = [...customerCopy.matchAll(/<!--\s*module:\s*([a-z0-9-]+)\s*-->/gi)].map((m) =>
        m[1].toLowerCase()
      );
      if (plannedIds.length > 0) {
        if (authoredModuleIds.length === 0) {
          errors.push(
            `首页成稿缺少规划模块同步标记 "<!-- module: <id> -->"（需与规划报告 §2.2 的 ${plannedIds.length} 个模块一一对应: ${plannedIds.join(' -> ')}）。`
          );
        } else {
          const missingIds = plannedIds.filter((id) => !authoredModuleIds.includes(id));
          if (missingIds.length > 0) {
            errors.push(`首页成稿遗漏了规划报告 §2.2 中的定制模块: ${missingIds.join(', ')}`);
          } else {
            const filteredOrder = authoredModuleIds.filter((id) => plannedIds.includes(id));
            if (filteredOrder.join('|') !== plannedIds.join('|')) {
              errors.push(
                `首页模块顺序与规划报告 §2.2 不一致（规划顺序: ${plannedIds.join(' -> ')}；当前成稿顺序: ${filteredOrder.join(' -> ')}）。`
              );
            }
          }
        }
      }

      // 3b. Per-Item Showcase Evidence & Flagship Proof Check (supports invisible `showcase-case:` + legacy `**Input → Output:**`)
      const showcaseMustIds = planExpectations?.capabilityInventory?.showcaseMustCoverCapabilityIds || [];
      const knownCapIds = new Set(
        (planExpectations?.capabilityInventory?.items || []).map((item) => item.id.toUpperCase())
      );
      const showcaseBlock =
        extractMarkerModuleBlock(customerCopy, 'showcase') ??
        extractMarkerModuleBlock(customerCopy, 'cleanup-showcase') ??
        extractMarkerModuleBlock(customerCopy, 'transformation-proof');
      if (showcaseBlock !== null) {
        const showcaseCases = extractShowcaseCases(showcaseBlock);
        const coveredShowcaseIds = new Set();

        if (showcaseMustIds.length > 0 && showcaseCases.length === 0) {
          errors.push('首页 Showcase 模块未检测到任何 "### <案例标题>" 作品项。');
        }

        for (const sc of showcaseCases) {
          for (const cid of sc.capabilities) {
            coveredShowcaseIds.add(cid);
            if (knownCapIds.size > 0 && !knownCapIds.has(cid)) {
              errors.push(
                `首页 Showcase 第 ${sc.index} 项 ("${sc.title}") 引用了未在规划报告 §2.3 定义的能力编号 "${cid}"。`
              );
            }
          }
          if (showcaseMustIds.length > 0 && (!sc.input || !sc.output)) {
            errors.push(
              `首页 Showcase 第 ${sc.index} 项 ("${sc.title}") 缺少完整的输入或预期结果记录（请在标题下添加 <!-- showcase-case: id="..." capabilities="C..." input="..." output="..." -->）。`
            );
          }
        }

        if (showcaseMustIds.length > 0) {
          const missingShowcaseIds = showcaseMustIds.filter((id) => !coveredShowcaseIds.has(id.toUpperCase()));
          if (missingShowcaseIds.length > 0) {
            errors.push(
              `首页 Showcase 作品区遗漏了规划报告 §2.3 标记为“Showcase 必做案例”的核心王牌能力: [${missingShowcaseIds.join(', ')}]。`
            );
          }
        }
      }

      // 3c. Key Features Anti-Hollowing Gate (prevent 6 capabilities collapsing into 2 items!)
      const kfMarkerBlock = extractMarkerModuleBlock(customerCopy, 'key-features');
      const kfSection =
        kfMarkerBlock !== null
          ? kfMarkerBlock
          : extractModuleSection(
              customerCopy,
              (t) => /^Key Features\b/i.test(t),
              ['How to Use', 'Use Cases', 'Pricing Preview', 'FAQ', 'Final CTA', 'Technical Specifications', 'Video Specifications']
            );
      const kfH3Headings = [...kfSection.matchAll(/^###\s+(.+)$/gm)]
        .map((m) => m[1].trim())
        .filter((title) => !/^Key Features\b/i.test(title));

      const minRequiredKf = Math.max(
        fm?.keyword_kind === 'model' || fm?.keyword_kind === 'mixed' ? 4 : 3,
        planExpectations?.capabilityInventory?.minKeyFeaturesH3Count || 3
      );
      if (kfH3Headings.length < minRequiredKf) {
        errors.push(
          `首页 Key Features 核心功能展开不足：当前仅写了 ${kfH3Headings.length} 个 H3 功能点，但规划/词性要求至少完整展开 ${minRequiredKf} 个独立价值核心能力（严禁因其他模块提及功能就掏空 Key Features）。`
        );
      } else if (kfH3Headings.length >= 4) {
        // Editorial review warning if >= 75% of Key Features paragraphs read like tutorial step commands
        const kfItems = kfSection.split(/^###\s+/m).slice(1);
        let imperativeLeadCount = 0;
        for (const rawItem of kfItems) {
          const bodyLines = rawItem
            .split(/\r?\n/)
            .slice(1)
            .map((l) => l.trim())
            .filter((l) => l && !l.startsWith('<!--') && !l.startsWith('**CTA:'));
          const firstSentence = bodyLines[0] || '';
          if (/^(?:Upload|Choose|Select|Click|Take|Use|Enter|Give|Write|Frame|Pick|Open|Drop)\b/.test(firstSentence)) {
            imperativeLeadCount += 1;
          }
        }
        if (kfItems.length >= 4 && imperativeLeadCount / kfItems.length >= 0.75) {
          warnings.push(
            `首页 Key Features 有 ${imperativeLeadCount}/${kfItems.length} 段首句以祈使操作动词开头，读感偏教程步骤；建议将部分段落改为交付结果与创作价值视角，把逐步操作留给 /guide。`
          );
        }
      }

      // 3c-2. Homepage How to Use: Mandatory 3 Step H3 Subheadings + Concise Step Descriptions
      const howToBlock =
        extractMarkerModuleBlock(customerCopy, 'how-to-use') ??
        extractModuleSection(
          customerCopy,
          (t) => /^How to Use\b/i.test(t),
          ['Use Cases', 'Technical Specifications', 'Video Specifications', 'Pricing Preview', 'FAQ', 'Final CTA']
        );
      if (howToBlock && howToBlock.trim()) {
        const stepItems = howToBlock
          .split(/^###\s+/m)
          .slice(1)
          .filter((chunk) => !/^How to Use\b/i.test(chunk.trim()));

        if (stepItems.length !== 3) {
          errors.push(
            `首页 How to Use 模块必须包含恰好 3 个独立的 "### Step 1/2/3: <小标题>" 步骤小标题卡片（当前检测到 ${stepItems.length} 个 ### 步骤小标题；严禁退化成无标题的 "1. 2. 3." 纯列表）。`
          );
        } else {
          for (let sIdx = 0; sIdx < stepItems.length; sIdx++) {
            const rawStep = stepItems[sIdx];
            const nl = rawStep.indexOf('\n');
            const stepTitle = (nl >= 0 ? rawStep.slice(0, nl) : rawStep).trim();
            const stepBodyLines = (nl >= 0 ? rawStep.slice(nl + 1) : '')
              .split(/\r?\n/)
              .map((l) => l.trim())
              .filter(
                (l) =>
                  l &&
                  !l.startsWith('<!--') &&
                  !/^\*\*(?:Primary\s+)?CTA:\*\*/i.test(l) &&
                  !/^\[[^\]]+\]\(\/guide\)\s*$/i.test(l)
              );
            const stepWords = countVisibleEnglishWords(stepBodyLines.join(' '));
            if (stepWords < 10) {
              errors.push(
                `首页 How to Use 第 ${sIdx + 1} 步 ("${stepTitle}") 描述过短（仅 ${stepWords} 词，要求 12–45 词简明说明）。`
              );
            } else if (stepWords > 48) {
              errors.push(
                `首页 How to Use 第 ${sIdx + 1} 步 ("${stepTitle}") 描述过长（${stepWords} 词，上限 48 词；首页步骤说明须精炼易扫读，详细操作请留给 /guide）。`
              );
            }
          }
        }
      }

      const faqMarkerBlock = extractMarkerModuleBlock(customerCopy, 'faq');
      const faqBlock =
        faqMarkerBlock !== null
          ? faqMarkerBlock
          : extractModuleSection(
              customerCopy,
              (t) => /^FAQ\b|^Frequently Asked Questions\b/i.test(t),
              ['Final CTA']
            );
      const faqHeadings = [...faqBlock.matchAll(/^###\s+(.+)$/gm)]
        .map((m) => m[1].trim())
        .filter((title) => !/^FAQ\b|^Frequently Asked Questions\b/i.test(title));
      if (faqHeadings.length < 8 || faqHeadings.length > 12) {
        errors.push(
          `首页 FAQ 数量必须保持在 8–12 条之间（当前为 ${faqHeadings.length} 条）：请站在真实用户视角完整覆盖规格与画幅、多模态输入差异、音画/编辑控制、竞品/版本差异、无水印与剪辑软件兼容、商业使用权、一次性积分规则、访问与素材隐私等真实决策顾虑，严禁少写漏答或硬凑车轱辘话。`
        );
      }
      if (faqHeadings.some((q) => /^Q\d+\s*[:.]/i.test(q))) {
        errors.push('首页 FAQ 问题标题禁止带 Q1:/Q2: 编号前缀。');
      }

      // Anti-padding duplicate FAQ heading check (block splitting one topic into near-identical filler questions)
      const faqStopWords = new Set([
        'what', 'how', 'can', 'does', 'do', 'is', 'are', 'will', 'should', 'when', 'where', 'which', 'why',
        'the', 'a', 'an', 'any', 'some', 'all', 'in', 'on', 'at', 'to', 'for', 'of', 'with', 'from', 'by', 'or',
        'and', 'my', 'your', 'our', 'use', 'using', 'used', 'work', 'works', 'video', 'videos', 'image', 'images',
        'ai', 'online', 'there', 'this', 'that', 'into', 'out',
      ]);
      for (const anchor of buildBrandAnchors(fm)) {
        for (const tok of anchor.split(/[^a-z0-9]+/)) {
          if (tok) faqStopWords.add(tok.toLowerCase());
        }
      }
      const stemFaqToken = (tok) => {
        if (tok.length >= 6 && /(?:ing|ed)$/.test(tok)) return tok.replace(/(?:ing|ed)$/, '');
        if (tok.length >= 5 && /es$/.test(tok)) return tok.slice(0, -1);
        if (tok.length >= 5 && /s$/.test(tok) && !/ss$/.test(tok)) return tok.slice(0, -1);
        return tok;
      };
      const faqTokenSets = faqHeadings.map((q) => {
        const toks = (q.toLowerCase().match(/[a-z0-9]+/g) || [])
          .filter((t) => t.length > 2 && !faqStopWords.has(t))
          .map(stemFaqToken);
        return new Set(toks);
      });
      for (let i = 0; i < faqTokenSets.length; i += 1) {
        for (let j = i + 1; j < faqTokenSets.length; j += 1) {
          const a = faqTokenSets[i];
          const b = faqTokenSets[j];
          if (a.size < 3 || b.size < 3) continue;
          let inter = 0;
          for (const t of a) if (b.has(t)) inter += 1;
          const union = a.size + b.size - inter;
          const minLen = Math.min(a.size, b.size);
          if ((union > 0 && inter / union >= 0.6) || (minLen >= 3 && inter / minLen >= 0.8)) {
            errors.push(
              `首页 FAQ 存在硬凑数量的高度雷同问题（"${faqHeadings[i]}" 与 "${faqHeadings[j]}"）：严禁为了凑满 8–12 条拆分重复问题，每条 FAQ 必须解决一个独立的真实用户顾虑。`
            );
          }
        }
      }

      // 3d. Homepage FAQ: Mandatory Watermark-Free + Billing/Credits + Deliverable/Commercial Coverage + Thorough Depth (>= 40w)
      const hasWatermarkFaq = faqHeadings.some((q) => /\bwatermarks?\b/i.test(q));
      if (!hasWatermarkFaq) {
        errors.push(
          '首页 FAQ 缺少“无水印导出（watermark）”相关问答（本体系所有站点导出成品均无水印，必须在 FAQ 中明确消除访客的水印顾虑）。'
        );
      }
      const hasBillingFaq =
        faqHeadings.some((q) => /\b(?:credits?|pric(?:e|ing)|subscriptions?|monthly|free|expire|cost|pay)\b/i.test(q)) ||
        /\b(?:one-time|credits?\s+never\s+expire|\$9\.90)\b/i.test(faqBlock);
      if (!hasBillingFaq) {
        errors.push('首页 FAQ 缺少关于计费模式 / 一次性积分包 / 是否需要月付订阅的真实买方解答。');
      }
      const hasCommercialOrFormatFaq =
        /\b(?:commercial|client|ads?|campaigns?|monetiz(?:e|ed|ation)|youtube|premiere|davinci|resolve|capcut|mp4|png|webp)\b/i.test(
          faqBlock
        );
      if (!hasCommercialOrFormatFaq) {
        errors.push('首页 FAQ 缺少关于商用授权场景（广告/客户交付/平台变现）或导出文件与主流创作软件兼容性的实用解答。');
      }

      const faqPairs = faqBlock
        .split(/^###\s+/m)
        .slice(1)
        .filter((rawPair) => !/^FAQ\b|^Frequently Asked Questions\b/i.test(rawPair.trim()));
      let capabilityRejectionNoCount = 0;
      let totalFaqAnswerWords = 0;
      for (const rawPair of faqPairs) {
        const nlIdx = rawPair.indexOf('\n');
        const qLine = (nlIdx >= 0 ? rawPair.slice(0, nlIdx) : rawPair).trim();
        const aBody = (nlIdx >= 0 ? rawPair.slice(nlIdx + 1) : '').replace(/<!--[\s\S]*?-->/g, '').trim();
        const answerWords = countVisibleEnglishWords(aBody);
        totalFaqAnswerWords += answerWords;
        if (answerWords < 18) {
          errors.push(
            `首页 FAQ 问题 ("${qLine}") 回答过于简短浅薄（仅 ${answerWords} 词，单题至少需 18 词；简单事实题建议 20–45 词干脆答透不凑废话，复杂参数题建议 45–85 词讲清实操细节）。`
          );
        }
        const isProBuyerReliefQuestion =
          /\b(?:monthly|subscription|recurring|expire|expiration|install|desktop|gpu|plugin|software|hardware|own|copyright|permission|watermarks?)\b/i.test(
            qLine
          );
        if (!isProBuyerReliefQuestion && /^No[.,!]\s/i.test(aBody)) {
          capabilityRejectionNoCount += 1;
        }
      }
      if (faqPairs.length > 0 && totalFaqAnswerWords / faqPairs.length < 32) {
        errors.push(
          `首页 FAQ 整体回答深度不足（平均每题仅 ${Math.round(totalFaqAnswerWords / faqPairs.length)} 词，要求整组平均 >= 32 词）：简单事实题保持精炼，但核心规格、多模态限制与积分规则等关键问题需给出具体参数与实用建议。`
        );
      }
      if (capabilityRejectionNoCount >= 3) {
        warnings.push(
          `首页 FAQ 集中出现了 ${capabilityRejectionNoCount} 条限制类 "No." 回答：允许保留准确直接的否定结论，请人工复核每条回答是否紧跟了站内可行操作路径。`
        );
      }

      const fpsMatches = customerCopy.replace(/<!--[\s\S]*?-->/g, '').match(/\b24\s*fps\b/gi) || [];
      if (fpsMatches.length > 4) {
        errors.push(
          `首页正文中 "24fps" 机械重复出现 ${fpsMatches.length} 次（上限 4 次，建议 1–3 次）；请减少底层帧率口头禅，把篇幅留给用户更关心的时长、分辨率与多模态输入规格。`
        );
      }
    }

    if (expectedPage === 'guide') {
      const guideStops = [
        'Hero', 'Quick Start',
        'Input Modes and Multimodal References', 'Resolution, Duration, and Aspect Ratio Settings',
        'Prompt Formula and Do vs. Don\'t Examples', 'Prompt Formula and Do vs Don\'t Examples',
        'Choose Your Starting Workflow', 'Prepare Your Inputs',
        'Configure Settings', 'Run Generation', 'Download and Save', 'Refine or Iterate',
        'Prompt Examples', 'Troubleshooting', 'FAQ', 'Final CTA',
      ];
      const examplesBlock = extractModuleSection(
        customerCopy,
        (t) => /^Prompt Examples\b/i.test(t),
        guideStops
      );
      const startMatCount = [...examplesBlock.matchAll(/\*\*Starting Material:\*\*/gi)].length;
      const promptCount = [...examplesBlock.matchAll(/\*\*Prompt:\*\*/gi)].length;
      if (startMatCount !== 5 || promptCount !== 5) {
        errors.push(`指南页 Prompt Examples 必须包含恰好 5 组案例（每组含 Starting Material 与 Prompt），当前检测到 Starting Material=${startMatCount}, Prompt=${promptCount}。`);
      }

      // Cross-page flagship capability coverage check (Plan §2.3 -> Guide Prompt Examples)
      const mustCoverIds = planExpectations?.capabilityInventory?.guideMustCoverCapabilityIds || [];
      if (mustCoverIds.length > 0) {
        const coveredCapIds = new Set();
        for (const match of examplesBlock.matchAll(/<!--\s*capabilit(?:y|ies):\s*([^>]+?)-->/gi)) {
          for (const token of match[1].split(/[\s,;]+/)) {
            const clean = token.trim().toUpperCase();
            if (/^C\d+$/.test(clean)) coveredCapIds.add(clean);
          }
        }
        const missingCapIds = mustCoverIds.filter((id) => !coveredCapIds.has(id.toUpperCase()));
        if (missingCapIds.length > 0) {
          errors.push(
            `指南页 Prompt Examples 未完成跨页王牌能力承接：规划报告 §2.3 标记为“必做案例”的能力 [${missingCapIds.join(', ')}] 未在 5 组案例中通过 "<!-- capabilities: C... -->" 覆盖演示。`
          );
        }
      }

      const troubleBlock = extractModuleSection(
        customerCopy,
        (t) => /^Troubleshooting\b/i.test(t),
        guideStops
      );
      const troubleItems = [...troubleBlock.matchAll(/^###\s+.+$/gm)];
      if (troubleItems.length < 5) {
        errors.push(`指南页 Troubleshooting 至少需要 5 条排错项，当前为 ${troubleItems.length} 条。`);
      }

      const faqBlock = extractModuleSection(
        customerCopy,
        (t) => /^FAQ\b/i.test(t),
        guideStops
      );
      const faqItems = [...faqBlock.matchAll(/^###\s+(.+)$/gm)].map((m) => m[1].trim());
      if (faqItems.length < 8) {
        errors.push(`指南页 FAQ 至少需要 8 个问题，当前为 ${faqItems.length} 个。`);
      }
      if (faqItems.some((q) => /^Q\d+\s*[:.]/i.test(q))) {
        errors.push('指南页 FAQ 问题标题禁止带 Q1:/Q2: 编号前缀。');
      }

      if (fm?.product_type === 'image') {
        const videoLeak = customerCopy.match(/\b(?:keyframes?|clip duration|frame rate|fps|lip[- ]sync)\b/i);
        if (videoLeak) {
          errors.push(`当前站点为图片类工具 (product_type=image)，指南页混入了视频专属术语: "${videoLeak[0]}"`);
        }
      }
    }

    if (expectedPage === 'pricing') {
      for (const slot of REQUIRED_PRICING_SLOTS) {
        if (!new RegExp(`\\|\\s*\`?${slot}\`?\\s*\\|`, 'i').test(customerCopy)) {
          errors.push(`价格页 PricingFAQ Component Slot Map 缺少槽位: "${slot}"`);
        }
      }

      const faqBlock = extractModuleSection(
        customerCopy,
        (t) => /^Visible Pricing FAQ Items\b/i.test(t),
        []
      );
      const faqItems = [...faqBlock.matchAll(/^###\s+(.+)$/gm)].map((m) => m[1].trim());
      if (faqItems.length !== 5) {
        errors.push(`价格页 Visible Pricing FAQ Items 必须包含恰好 5 个问题，当前为 ${faqItems.length} 个。`);
      }
      if (faqItems.some((q) => /^Q\d+\s*[:.]/i.test(q))) {
        errors.push('价格页 FAQ 问题标题禁止带 Q1:/Q2: 编号前缀。');
      }

      if (pricingFacts?.configured && !pricingFacts.hasFreePlan) {
        const h1Text = h1Matches[0]?.[0] || '';
        const freeRe = /(?<!-)\bfree\b(?!-)/i;
        if (freeRe.test(tdk.title) || freeRe.test(tdk.description) || freeRe.test(h1Text)) {
          errors.push('当前价格配置无免费套餐，禁止在 /pricing 的 Title、Description 或 H1 中使用 "Free" 误导访客。');
        }
      }
    }
  }

  // 4. JSON-LD Completeness, Graph Linking & Copy Quality Validation
  const jsonLd = extractJsonLd(markdown);
  if (customerCopy) {
    validateModelBrandCasingConsistency(fm, tdk, customerCopy, jsonLd.raw, errors);
  }

  if (jsonLd.parseError) {
    errors.push(jsonLd.parseError);
  } else if (jsonLd.parsed) {
    if (jsonLd.parsed['@context'] !== 'https://schema.org') {
      errors.push('JSON-LD @context 必须为 "https://schema.org"。');
    }
    const types = collectSchemaTypes(jsonLd.parsed);
    const nodes = collectSchemaNodes(jsonLd.parsed);

    if (types.has('FAQPage') || types.has('HowTo')) {
      errors.push('商业站严禁在 JSON-LD 中输出 FAQPage 或 HowTo（仅保留可见 HTML 内容）。');
    }
    if (types.has('AggregateRating') || types.has('Review')) {
      errors.push('严禁在初始文案 JSON-LD 中输出未经核实的 AggregateRating 或 Review。');
    }

    if (expectedPage === 'home') {
      const webPageNode = nodes.find((n) => hasNodeType(n, 'WebPage'));
      const appNode = nodes.find((n) => hasNodeType(n, 'SoftwareApplication') || hasNodeType(n, 'WebApplication'));
      if (!webPageNode) {
        errors.push('首页 JSON-LD 必须包含 WebPage 节点。');
      } else if (!String(webPageNode.isPartOf?.['@id'] || '').endsWith('/#website')) {
        errors.push('首页 JSON-LD 的 WebPage 缺少 "isPartOf": { "@id": "<origin>/#website" } 全局站点关联。');
      }

      if (!appNode) {
        errors.push('首页 JSON-LD 必须包含 SoftwareApplication / WebApplication 节点。');
      } else {
        if (!String(appNode.provider?.['@id'] || '').endsWith('/#organization')) {
          errors.push('首页 SoftwareApplication 缺少 "provider": { "@id": "<origin>/#organization" } 机构关联。');
        }
        if (!appNode.image || !String(appNode.image).trim()) {
          errors.push('首页 SoftwareApplication 缺少 "image" 字段（如 "<origin>/share-img.png"）。');
        }
        if (!appNode.browserRequirements || !String(appNode.browserRequirements).trim()) {
          errors.push('首页 SoftwareApplication 缺少 "browserRequirements" Web 运行环境声明。');
        }
        if (!Array.isArray(appNode.featureList) || appNode.featureList.filter((x) => String(x || '').trim()).length < 4) {
          errors.push('首页 SoftwareApplication 必须配置 "featureList" 核心功能数组（至少 4 项已核实功能，含无水印导出）。');
        }
        const appDesc = String(appNode.description || '').trim();
        const pageDesc = String(webPageNode?.description || tdk.description || '').trim();
        if (appDesc.length < 50) {
          errors.push('首页 SoftwareApplication 缺少完整的产品实体 "description" 描述（至少 50 字符）。');
        } else if (appDesc === pageDesc) {
          errors.push('首页 SoftwareApplication.description 禁止原字照抄 WebPage.description（请单独撰写客观、完整定义该在线应用能力与输入输出的产品实体描述）。');
        }

        if (pricingFacts?.configured && pricingFacts.aggregateOffer) {
          const offers = appNode.offers;
          if (!offers || offers['@type'] !== 'AggregateOffer') {
            errors.push('首页 SoftwareApplication 缺少 "offers" (AggregateOffer) 价格区间配置。');
          } else {
            const expectedOffer = pricingFacts.aggregateOffer;
            if (
              offers.priceCurrency !== expectedOffer.priceCurrency ||
              Number(offers.lowPrice).toFixed(2) !== expectedOffer.lowPrice ||
              Number(offers.highPrice).toFixed(2) !== expectedOffer.highPrice ||
              Number(offers.offerCount) !== expectedOffer.offerCount
            ) {
              errors.push(
                `首页 SoftwareApplication.offers 与 generated-pricing.json 不一致（期望: ${expectedOffer.priceCurrency} ${expectedOffer.lowPrice}–${expectedOffer.highPrice}, offerCount=${expectedOffer.offerCount}）。`
              );
            }
          }
        }
      }
    }

    if (expectedPage === 'guide') {
      if (!types.has('TechArticle') || !types.has('ItemList')) {
        errors.push('指南页 JSON-LD 必须包含 TechArticle 以及对应 5 步快速上手的 ItemList。');
      }
      const guideNode = nodes.find((n) => hasNodeType(n, 'TechArticle'));
      if (guideNode && !String(guideNode.isPartOf?.['@id'] || '').endsWith('/#website')) {
        errors.push('指南页 JSON-LD 缺少 "isPartOf": { "@id": "<origin>/#website" } 全局站点关联。');
      }
    }

    if (expectedPage === 'pricing') {
      if (types.has('Product') || types.has('Offer') || types.has('AggregateOffer')) {
        errors.push('价格页文案文档 JSON-LD 仅输出 WebPage，严禁手写重复的 Product 或 Offer 价格结构。');
      }
      const pricingNode = nodes.find((n) => hasNodeType(n, 'WebPage'));
      if (pricingNode && !String(pricingNode.isPartOf?.['@id'] || '').endsWith('/#website')) {
        errors.push('价格页 JSON-LD 缺少 "isPartOf": { "@id": "<origin>/#website" } 全局站点关联。');
      }
    }
  }

  return {
    page: expectedPage,
    filePath,
    valid: errors.length === 0,
    wordCount,
    errors,
    warnings,
  };
}

export function validateHomepageCopyReview(reviewPath) {
  const errors = [];
  if (!existsSync(reviewPath)) {
    return {
      valid: false,
      score: 0,
      errors: [
        `缺少首页文案子 Agent 独立审查报告: ${reviewPath}（写完首页文案后必须启动独立子 Agent 审查首页文案并记录为 <slug>-copy-review.md）`,
      ],
    };
  }

  const raw = readFileSync(reviewPath, 'utf8').replace(/^\uFEFF/, '');
  const scoreMatch = raw.match(/总分\s*[:：]\s*(\d{1,3})\s*\/\s*100/);
  const score = scoreMatch ? Number(scoreMatch[1]) : 0;
  if (!scoreMatch) {
    errors.push('首页文案审查报告缺少 "总分: <N>/100" 评分行。');
  }

  const specSectionMatch = raw.match(/##\s*1\.\s*[^\r\n]+([\s\S]*?)(?=##\s*2\.|$)/);
  if (!specSectionMatch) {
    errors.push('首页文案审查报告缺少 "## 1. 官方核心规格与能力覆盖核对表" 章节。');
  } else {
    const specRows = [...specSectionMatch[1].matchAll(/^\|([^|\r\n]+)\|([^|\r\n]+)\|([^|\r\n]+)\|([^|\r\n]+)\|/gm)].filter(
      (m) => !/^\s*-+\s*$/.test(m[1]) && !/核心能力|官方规格/.test(m[1])
    );
    if (specRows.length < 5) {
      errors.push(`首页文案审查报告的官方核心规格核对表至少需逐项核验 >= 5 项核心规格，当前仅 ${specRows.length} 项。`);
    }
    const flaggedSpecs = specRows.filter((m) => /[❌⚠️🔁]/.test(m[3]));
    if (flaggedSpecs.length > 0 && !/##\s*4\.\s*[^\r\n]+[\s\S]*?\bFIXED\b/i.test(raw)) {
      errors.push(
        `官方核心规格核对表存在 ${flaggedSpecs.length} 项待修复规格（❌/⚠️/🔁），但 "## 4. 主 Agent 修复回执" 中未记录 FIXED 修复回执。`
      );
    }
  }

  const issueSectionMatch = raw.match(/##\s*2\.\s*[^\r\n]+([\s\S]*?)(?=##\s*3\.|$)/);
  const resolutionSectionMatch = raw.match(/##\s*4\.\s*[^\r\n]+([\s\S]*)$/);
  const resolutionText = resolutionSectionMatch ? resolutionSectionMatch[1] : '';

  if (issueSectionMatch) {
    const mustFixRows = [
      ...issueSectionMatch[1].matchAll(/^\|\s*`?(R\d+)`?\s*\|\s*`?(BLOCKER|MAJOR)`?\s*\|/gim),
    ];
    for (const row of mustFixRows) {
      const issueId = row[1].toUpperCase();
      const fixedRe = new RegExp(`^\\|\\s*\`?${issueId}\`?\\b[^\\r\\n]*?\\bFIXED\\b`, 'im');
      if (!fixedRe.test(resolutionText)) {
        errors.push(`首页文案审查发现的 ${row[2].toUpperCase()} 问题 [${issueId}] 尚未在 "## 4. 主 Agent 修复回执" 中标记 FIXED。`);
      }
    }
    if (mustFixRows.length === 0 && score < 85) {
      errors.push(`首页文案审查总分为 ${score}/100（低于 85 分且无修复回执），请按审查意见完善首页文案。`);
    }
  } else {
    errors.push('首页文案审查报告缺少 "## 2. 分级问题清单" 章节。');
  }

  return {
    valid: errors.length === 0,
    score,
    errors,
  };
}

export function validateProjectCopyDocs(projectDir, { sync = false, requireReview = false } = {}) {
  const resolvedProject = path.resolve(projectDir);
  const ws = path.join(resolvedProject, '.site-workspace');
  const statePath = path.join(ws, 'site-state.json');

  let slug = null;
  if (existsSync(statePath)) {
    slug = JSON.parse(readFileSync(statePath, 'utf8').replace(/^\uFEFF/, '')).slug;
  } else if (existsSync(path.join(ws, 'copy'))) {
    const homeFile = readdirSync(path.join(ws, 'copy')).find((f) => f.endsWith('-home.md'));
    if (homeFile) slug = homeFile.replace(/-home\.md$/, '');
  }
  if (!slug) {
    throw new Error(`无法在 ${ws} 中定位站点标识 slug。`);
  }

  const pricingJsonPath = path.join(resolvedProject, 'configs', 'generated-pricing.json');
  const pricingFacts = extractPricingFacts(pricingJsonPath);

  const planPath = path.join(ws, 'specs', `${slug}-website-plan.md`);
  const planExpectations = existsSync(planPath)
    ? extractPlanExpectations(readFileSync(planPath, 'utf8'))
    : null;

  const copyDir = path.join(ws, 'copy');
  const pages = [
    validateSingleCopyDoc(path.join(copyDir, `${slug}-home.md`), 'home', { pricingFacts, planExpectations, sync }),
    validateSingleCopyDoc(path.join(copyDir, `${slug}-guide.md`), 'guide', { pricingFacts, planExpectations, sync }),
    validateSingleCopyDoc(path.join(copyDir, `${slug}-pricing.md`), 'pricing', { pricingFacts, planExpectations, sync }),
  ];

  let reviewReport = null;
  if (requireReview) {
    reviewReport = validateHomepageCopyReview(path.join(copyDir, `${slug}-copy-review.md`));
    if (!reviewReport.valid) {
      pages[0].errors.push(...reviewReport.errors);
      pages[0].valid = false;
    }
    const guideRaw = existsSync(pages[1].filePath) ? readFileSync(pages[1].filePath, 'utf8') : '';
    const ccMatch = guideRaw.match(/<!--\s*customer-copy:start\s*-->([\s\S]*?)<!--\s*customer-copy:end\s*-->/i);
    const guideCustomer = ccMatch ? ccMatch[1] : '';
    if (!/^\|[^\r\n]+\|[^\r\n]+\|/m.test(guideCustomer)) {
      pages[1].errors.push(
        '指南页 /guide 缺少结构化参数/提示词对照 Markdown 表格（工具手册型指南页须包含分辨率/时长参数表或 Prompt 正误对照表，避免纯文字车轱辘话）。'
      );
      pages[1].valid = false;
    }
  }

  return {
    valid: pages.every((p) => p.valid),
    slug,
    review: reviewReport,
    pages,
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { values } = parseArgs({
    options: {
      project: { type: 'string' },
      sync: { type: 'boolean', default: false },
      'require-review': { type: 'boolean', default: false },
      json: { type: 'boolean', default: false },
    },
  });

  if (!values.project) {
    console.error('用法: validate-copy-docs.mjs --project <目标站点目录> [--sync] [--require-review] [--json]');
    process.exit(1);
  }

  const report = validateProjectCopyDocs(values.project, {
    sync: values.sync,
    requireReview: values['require-review'],
  });
  if (values.json) {
    console.log(JSON.stringify(report, null, 2));
  } else {
    if (report.review) {
      console.log(
        `[${report.review.valid ? 'PASS' : 'FAIL'}] home-copy-review (score ${report.review.score}/100)`
      );
    }
    for (const p of report.pages) {
      console.log(`[${p.valid ? 'PASS' : 'FAIL'}] ${p.page} (${p.wordCount} visible words) -> ${p.filePath}`);
      for (const err of p.errors) console.error(`   ERROR: ${err}`);
      for (const warn of p.warnings) console.warn(`   WARN:  ${warn}`);
    }
  }
  process.exit(report.valid ? 0 : 1);
}
