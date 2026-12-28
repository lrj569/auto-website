#!/usr/bin/env node
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { atomicWriteJson } from '../../../scripts/_lib/runtime.mjs';

function parseFrontmatter(markdown) {
  const match = String(markdown ?? '').match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (!match) return {};
  const fields = {};
  for (const rawLine of match[1].split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const idx = line.indexOf(':');
    if (idx <= 0) continue;
    fields[line.slice(0, idx).trim()] = line.slice(idx + 1).trim().replace(/^["']|["']$/g, '');
  }
  return fields;
}

function parseTdk(markdown) {
  const titleMatch = markdown.match(/-\s*\*\*Title:\*\*\s*(.+)/i);
  const descMatch = markdown.match(/-\s*\*\*Description:\*\*\s*(.+)/i);
  return {
    title: titleMatch ? titleMatch[1].trim() : '',
    description: descMatch ? descMatch[1].trim() : '',
  };
}

function parseJsonLdBlocks(markdown) {
  const blocks = [];
  const regex = /```json\s*\r?\n([\s\S]*?)\r?\n```/gi;
  let match;
  while ((match = regex.exec(markdown)) !== null) {
    try {
      const parsed = JSON.parse(match[1]);
      if (parsed && (parsed['@context'] || parsed['@graph'] || parsed['@type'])) {
        blocks.push(parsed);
      }
    } catch {
      // Ignore non-JSON-LD code blocks
    }
  }
  return blocks;
}

function extractCustomerCopyBlock(markdown) {
  const match = markdown.match(/<!--\s*customer-copy:start\s*-->([\s\S]*?)<!--\s*customer-copy:end\s*-->/i);
  return match ? match[1].trim() : '';
}

function parseShowcaseCases(moduleText) {
  const cases = [];
  const caseRegex =
    /###\s+([^\r\n]+)\r?\n<!--\s*showcase-case:\s*([^\r\n>]+?)\s*-->\r?\n([\s\S]*?)(?=\r?\n###\s+|\r?\n\*\*(?:Primary\s+)?CTA:\*\*|$)/gi;
  let match;
  while ((match = caseRegex.exec(moduleText)) !== null) {
    const title = match[1].trim();
    const attrText = match[2];
    const prose = match[3].trim();
    const attrs = {};
    const attrRe = /([a-zA-Z0-9_-]+)="([^"]*)"/g;
    let m;
    while ((m = attrRe.exec(attrText)) !== null) {
      attrs[m[1]] = m[2];
    }
    cases.push({
      id: attrs.id || `case-${cases.length + 1}`,
      title,
      capabilities: (attrs.capabilities || '')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
      inputCue: attrs.input || '',
      outputCue: attrs.output || '',
      hasExplicitStartingInput:
        Boolean(attrs.input) &&
        !/^(?:text\s+prompt(?:\s+only)?|none|single\s+sentence\s+prompt)$/i.test(attrs.input.trim()),
      editorialGuidanceOnly: prose,
    });
  }
  return cases;
}

function parseCtas(text) {
  const ctas = [];
  const re = /\*\*(?:Primary\s+)?CTA:\*\*\s*([^\r\n]+?)\s*->\s*([^\s\r\n]+)/gi;
  let m;
  while ((m = re.exec(text)) !== null) {
    ctas.push({ label: m[1].trim(), href: m[2].trim() });
  }
  return ctas;
}

function parseSubItems(moduleBody) {
  const items = [];
  const lines = moduleBody.split(/\r?\n/);
  let current = null;
  for (const rawLine of lines) {
    const h3 = rawLine.match(/^###\s+(.+)/);
    if (h3) {
      if (current) {
        current.body = current.bodyLines.join('\n').trim();
        delete current.bodyLines;
        items.push(current);
      }
      current = { heading: h3[1].trim(), bodyLines: [] };
    } else if (current) {
      if (!/^<!--\s*showcase-case:/i.test(rawLine.trim())) {
        current.bodyLines.push(rawLine);
      }
    }
  }
  if (current) {
    current.body = current.bodyLines.join('\n').trim();
    delete current.bodyLines;
    items.push(current);
  }
  return items;
}

function parseModules(customerCopy) {
  if (!customerCopy) return [];
  const parts = customerCopy.split(/<!--\s*module:\s*([a-z0-9-]+)\s*-->/i);
  const modules = [];
  for (let i = 1; i < parts.length; i += 2) {
    const moduleId = parts[i].trim().toLowerCase();
    const rawChunk = (parts[i + 1] || '').trim();
    // Strip the leading ### Module Label delimiter line if present
    const lines = rawChunk.split(/\r?\n/);
    let moduleLabel = moduleId;
    let bodyStart = 0;
    if (lines[0] && /^###\s+/.test(lines[0])) {
      moduleLabel = lines[0].replace(/^###\s+/, '').trim();
      bodyStart = 1;
    }
    const body = lines.slice(bodyStart).join('\n').trim();
    const h1Match = body.match(/^#\s+(.+)/m);
    const h2Match = body.match(/^##\s+(.+)/m);
    const subtitleMatch = body.match(/\*\*Subtitle:\*\*\s*(.+)/i);

    modules.push({
      moduleId,
      moduleLabel,
      h1: h1Match ? h1Match[1].trim() : null,
      h2: h2Match ? h2Match[1].trim() : null,
      subtitle: subtitleMatch ? subtitleMatch[1].trim() : null,
      ctas: parseCtas(body),
      showcaseCases: moduleId === 'showcase' ? parseShowcaseCases(body) : [],
      items: parseSubItems(body),
      rawBody: body,
    });
  }
  return modules;
}

function parseGuidePromptExamples(guideCopy) {
  const examples = [];
  const modules = parseModules(guideCopy);
  const promptModule = modules.find((m) => /prompt-examples|examples/i.test(m.moduleId));
  const sourceItems = promptModule ? promptModule.items : [];
  for (let idx = 0; idx < sourceItems.length; idx += 1) {
    const item = sourceItems[idx];
    const startMatch = item.body.match(/\*\*Starting\s+material:\*\*\s*(.+)/i);
    const promptMatch = item.body.match(/\*\*Prompt:\*\*\s*(.+)/i);
    const outputMatch = item.body.match(/\*\*(?:Expected\s+output|Final\s+output|Result|Output):\*\*\s*(.+)/i);
    const startingMaterial = startMatch ? startMatch[1].trim() : '';
    examples.push({
      id: `guide-example-${idx + 1}`,
      title: item.heading,
      startingMaterial,
      requiresStartingAsset:
        Boolean(startingMaterial) &&
        !/^(?:none|text\s+prompt\s+only|no\s+upload\s+needed|not\s+required)/i.test(startingMaterial),
      prompt: promptMatch ? promptMatch[1].trim().replace(/^["']|["']$/g, '') : '',
      expectedOutput: outputMatch ? outputMatch[1].trim() : '',
    });
  }
  return examples;
}

function parsePricingSlots(pricingCopy) {
  const slots = {};
  const re = /-\s*\*\*([^:*]+):\*\*\s*(.+)/g;
  let m;
  while ((m = re.exec(pricingCopy)) !== null) {
    slots[m[1].trim()] = m[2].trim();
  }
  return slots;
}

export function extractCopyPayload({ projectDir, slug = '' }) {
  const resolvedProject = path.resolve(projectDir);
  const copyDir = path.join(resolvedProject, '.site-workspace', 'copy');
  if (!existsSync(copyDir)) {
    throw new Error(`未找到第三阶段文案目录: ${copyDir}`);
  }

  let effectiveSlug = slug;
  const statePath = path.join(resolvedProject, '.site-workspace', 'site-state.json');
  const state = existsSync(statePath) ? JSON.parse(readFileSync(statePath, 'utf8')) : null;
  if (!effectiveSlug && state?.slug) {
    effectiveSlug = state.slug;
  }
  if (!effectiveSlug) {
    const homeFile = readdirSync(copyDir).find((f) => f.endsWith('-home.md'));
    if (!homeFile) throw new Error(`在 ${copyDir} 中未找到 <slug>-home.md`);
    effectiveSlug = homeFile.slice(0, -'-home.md'.length);
  }

  const readDoc = (suffix) => {
    const p = path.join(copyDir, `${effectiveSlug}-${suffix}.md`);
    if (!existsSync(p)) throw new Error(`缺少必需的锁定文案文件: ${p}`);
    return readFileSync(p, 'utf8');
  };

  const homeMd = readDoc('home');
  const guideMd = readDoc('guide');
  const pricingMd = readDoc('pricing');

  const pricingConfigPath = path.join(resolvedProject, 'configs', 'generated-pricing.json');
  const lockedPricingConfig = existsSync(pricingConfigPath)
    ? JSON.parse(readFileSync(pricingConfigPath, 'utf8'))
    : null;

  const homeCustomer = extractCustomerCopyBlock(homeMd);
  const guideCustomer = extractCustomerCopyBlock(guideMd);
  const pricingCustomer = extractCustomerCopyBlock(pricingMd);

  const payload = {
    schemaVersion: '1.0.0',
    note: 'Pure content & SEO fact payload. Zero layout widths or widget types are prescribed here—invent spatial layouts and interactive mechanics freely per site.',
    slug: effectiveSlug,
    brandName: state?.brandName || parseFrontmatter(homeMd).brand_name || effectiveSlug,
    primaryKeyword: state?.keyword || state?.primaryKeyword || parseFrontmatter(homeMd).keyword || '',
    keywordKind: state?.keywordKind || parseFrontmatter(homeMd).keyword_kind || 'model',
    productType: parseFrontmatter(homeMd).product_type || 'video',
    canonicalOrigin: state?.domain?.canonicalOrigin || '',
    lockedPricingConfig,
    pages: {
      home: {
        route: '/',
        frontmatter: parseFrontmatter(homeMd),
        tdk: parseTdk(homeMd),
        jsonLd: parseJsonLdBlocks(homeMd),
        modules: parseModules(homeCustomer),
      },
      guide: {
        route: '/guide',
        frontmatter: parseFrontmatter(guideMd),
        tdk: parseTdk(guideMd),
        jsonLd: parseJsonLdBlocks(guideMd),
        modules: parseModules(guideCustomer),
        promptExamples: parseGuidePromptExamples(guideCustomer),
      },
      pricing: {
        route: '/pricing',
        frontmatter: parseFrontmatter(pricingMd),
        tdk: parseTdk(pricingMd),
        jsonLd: parseJsonLdBlocks(pricingMd),
        slots: parsePricingSlots(pricingCustomer),
        modules: parseModules(pricingCustomer),
      },
    },
  };

  const outputPath = path.join(resolvedProject, '.site-workspace', 'design', `${effectiveSlug}-copy-payload.json`);
  atomicWriteJson(outputPath, payload);
  return { payload, outputPath };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { values } = parseArgs({
    options: {
      project: { type: 'string' },
      slug: { type: 'string', default: '' },
      json: { type: 'boolean', default: false },
    },
  });
  if (!values.project) {
    console.error('用法: node extract-copy-payload.mjs --project <target-project> [--slug <slug>]');
    process.exit(1);
  }
  const { payload, outputPath } = extractCopyPayload({ projectDir: values.project, slug: values.slug });
  if (values.json) {
    console.log(JSON.stringify(payload, null, 2));
  } else {
    console.log(`=== 已提取三页文案纯事实数据包 (${payload.slug}) ===`);
    console.log(`  首页模块数: ${payload.pages.home.modules.length}`);
    console.log(`  指南页实操案例数: ${payload.pages.guide.promptExamples.length}`);
    console.log(`  输出路径: ${outputPath}`);
  }
}
