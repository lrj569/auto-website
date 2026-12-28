#!/usr/bin/env node
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { atomicWriteJson } from '../../../scripts/_lib/runtime.mjs';

function parseFrontmatter(markdown) {
  const match = String(markdown ?? '').match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (!match) return {};
  const out = {};
  for (const rawLine of match[1].split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const idx = line.indexOf(':');
    if (idx <= 0) continue;
    const key = line.slice(0, idx).trim();
    const val = line.slice(idx + 1).trim().replace(/^["']|["']$/g, '');
    out[key] = val;
  }
  return out;
}

function extractSubSectionTableRows(planMarkdown, subPrefix) {
  const lines = String(planMarkdown ?? '').split(/\r?\n/);
  let active = false;
  let headerSkipped = false;
  const rows = [];
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (line.startsWith('### ')) {
      if (active) break;
      if (line.includes(subPrefix)) active = true;
      continue;
    }
    if (active && line.startsWith('## ')) break;
    if (!active || !line.startsWith('|') || !line.endsWith('|')) continue;
    const cells = line.slice(1, -1).split('|').map((c) => c.trim().replace(/^`|`$/g, ''));
    if (cells.every((c) => /^[-:\s]+$/.test(c))) continue;
    if (!headerSkipped) {
      headerSkipped = true;
      continue;
    }
    rows.push(cells);
  }
  return rows;
}

function extractV1RouteKeywords(planMarkdown, fallbackPrimary) {
  const routes = {
    home: fallbackPrimary,
    guide: `how to use ${fallbackPrimary}`,
    pricing: `${fallbackPrimary} pricing`,
  };
  const lines = String(planMarkdown ?? '').split(/\r?\n/);
  let inSection3 = false;
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (line.startsWith('## ')) {
      if (inSection3) break;
      if (line.includes('3.')) inSection3 = true;
      continue;
    }
    if (!inSection3 || !line.startsWith('|') || !line.endsWith('|')) continue;
    const cells = line.slice(1, -1).split('|').map((c) => c.trim().replace(/^`|`$/g, ''));
    if (cells.length < 3) continue;
    const route = cells[0];
    const primaryKw = cells[2];
    if (!primaryKw || /^[-:\s]+$/.test(primaryKw)) continue;
    if (route === '/') routes.home = primaryKw;
    if (route === '/guide') routes.guide = primaryKw;
    if (route === '/pricing') routes.pricing = primaryKw;
  }
  return routes;
}

export function extractPlanExpectations(planMarkdown) {
  const plannedHomeModules = extractSubSectionTableRows(planMarkdown, '2.2')
    .filter((cells) => cells.length >= 3 && cells[1])
    .map((cells) => ({
      order: cells[0],
      id: cells[1].toLowerCase(),
      suggestedTheme: cells[2],
      strategicAction: cells[3] || '',
      targetKeywords: cells[4] || '',
      marketingAndFactGoal: cells[5] || '',
    }));

  const capabilityItems = extractSubSectionTableRows(planMarkdown, '2.3')
    .filter((cells) => cells.length >= 4 && /^C\d+$/i.test(cells[0]))
    .map((cells) => ({
      id: cells[0].toUpperCase(),
      name: cells[1],
      userBenefit: cells[2] || '',
      keyFeaturesStrategy: cells[3] || '',
      showcaseProof: cells[4] || '',
      guideHandoff: cells[5] || '',
      proofTarget: cells[6] || '',
      startingAssetCount: /^\d+$/.test(cells[7] || '') ? Number(cells[7]) : null,
    }));

  let independentCount = 0;
  let mergedCount = 0;
  const showcaseMustCoverCapabilityIds = [];
  const guideMustCoverCapabilityIds = [];
  for (const item of capabilityItems) {
    if (/独立\s*H3\s*展开/i.test(item.keyFeaturesStrategy)) independentCount += 1;
    else if (/合并\s*H3\s*展开/i.test(item.keyFeaturesStrategy)) mergedCount += 1;
    if (/必做/.test(item.showcaseProof)) {
      showcaseMustCoverCapabilityIds.push(item.id);
    }
    if (/必做/.test(item.guideHandoff)) {
      guideMustCoverCapabilityIds.push(item.id);
    }
  }

  const minKeyFeaturesH3Count =
    capabilityItems.length > 0 ? Math.max(3, independentCount + Math.ceil(mergedCount / 2)) : 3;

  return {
    plannedHomeModules,
    plannedModuleIds: plannedHomeModules.map((m) => m.id),
    capabilityInventory: {
      items: capabilityItems,
      minKeyFeaturesH3Count,
      showcaseMustCoverCapabilityIds,
      guideMustCoverCapabilityIds,
    },
  };
}

export function extractPricingFacts(pricingJsonPath) {
  if (!existsSync(pricingJsonPath)) {
    return {
      configured: false,
      currency: 'USD',
      purchaseType: 'one-time',
      creditsExpire: false,
      hasFreePlan: false,
      allowedPriceStrings: [],
      allowedCredits: [],
      priceAmountToCredits: {},
      plans: [],
    };
  }

  const rawPricing = JSON.parse(readFileSync(pricingJsonPath, 'utf8'));
  const plans = Array.isArray(rawPricing.oneTimePlans) ? rawPricing.oneTimePlans : [];
  const hasFreePlan = plans.some(
    (p) => Number(p.priceAmount) === 0 || String(p.price).trim() === '$0'
  );

  const allowedPriceSet = new Set();
  const allowedCredits = [];
  const priceAmountToCredits = {};

  for (const p of plans) {
    const rawStr = String(p.price || '').trim();
    const numeric = Number(p.priceAmount ?? rawStr.replace(/^\$/, ''));
    const credits = Number(p.credits);
    if (rawStr) allowedPriceSet.add(rawStr);
    if (Number.isFinite(numeric)) {
      allowedPriceSet.add(`$${numeric.toFixed(2)}`);
      allowedPriceSet.add(`$${Number(numeric.toFixed(2))}`);
      if (Number.isFinite(credits)) {
        priceAmountToCredits[numeric.toFixed(2)] = credits;
      }
    }
    if (Number.isFinite(credits)) {
      allowedCredits.push(credits);
    }
  }

  const numericAmounts = plans
    .map((p) => Number(p.priceAmount ?? String(p.price || '').replace(/^\$/, '')))
    .filter((n) => Number.isFinite(n) && n >= 0);

  const aggregateOffer =
    numericAmounts.length > 0
      ? {
          '@type': 'AggregateOffer',
          priceCurrency: rawPricing.currency || 'USD',
          lowPrice: Math.min(...numericAmounts).toFixed(2),
          highPrice: Math.max(...numericAmounts).toFixed(2),
          offerCount: plans.length,
        }
      : null;

  return {
    configured: true,
    currency: rawPricing.currency || 'USD',
    purchaseType: rawPricing.purchaseType || 'one-time',
    creditsExpire: Boolean(rawPricing.creditsExpire),
    hasFreePlan,
    preferredPriceStrings: plans.map((p) => String(p.price).trim()).filter(Boolean),
    allowedPriceStrings: [...allowedPriceSet],
    allowedCredits,
    priceAmountToCredits,
    aggregateOffer,
    plans: plans.map((p) => ({
      key: p.key,
      title: p.title,
      price: p.price,
      priceAmount: p.priceAmount,
      credits: p.credits,
      popular: Boolean(p.popular),
    })),
  };
}

export function buildCopyContext(projectDir, { outputPath = '' } = {}) {
  const resolvedProject = path.resolve(projectDir);
  const ws = path.join(resolvedProject, '.site-workspace');
  const statePath = path.join(ws, 'site-state.json');

  let state = null;
  if (existsSync(statePath)) {
    state = JSON.parse(readFileSync(statePath, 'utf8').replace(/^\uFEFF/, ''));
  }

  let slug = state?.slug || null;
  if (!slug && existsSync(path.join(ws, 'specs'))) {
    const planFile = readdirSync(path.join(ws, 'specs')).find((f) => f.endsWith('-website-plan.md'));
    if (planFile) slug = planFile.replace(/-website-plan\.md$/, '');
  }
  if (!slug) {
    throw new Error(`无法在 ${ws} 中定位站点规划，请先完成第一、第二阶段。`);
  }

  const reportPath = path.join(ws, 'research', `${slug}-serp-report.md`);
  const planPath = path.join(ws, 'specs', `${slug}-website-plan.md`);
  if (!existsSync(planPath)) {
    throw new Error(`缺少第二阶段中文网站规划报告: ${planPath}`);
  }

  const planMarkdown = readFileSync(planPath, 'utf8');
  const planFm = parseFrontmatter(planMarkdown);
  const primaryKeyword = planFm.keyword || state?.keyword || slug;
  const brandName = state?.brandName || planFm.brand_name || primaryKeyword;
  const keywordKind = planFm.keyword_kind || 'demand';
  const productType = planFm.product_type || 'other';
  const canonicalOrigin = state?.domain?.canonicalOrigin || `https://www.${slug}.com`;
  const apexDomain = state?.domain?.apexDomain || `${slug}.com`;
  const supportEmail = `support@${apexDomain}`;

  const routeKeywords = extractV1RouteKeywords(planMarkdown, primaryKeyword);
  const { plannedHomeModules, capabilityInventory } = extractPlanExpectations(planMarkdown);

  const pricingJsonPath = path.join(resolvedProject, 'configs', 'generated-pricing.json');
  const pricingFacts = extractPricingFacts(pricingJsonPath);

  const copyDir = path.join(ws, 'copy');
  const context = {
    schemaVersion: '1.3.0',
    generatedAt: new Date().toISOString(),
    capabilityRule: 'site-open-capabilities-equal-public-model-capabilities',
    platformFacts: {
      watermarkFreeOutputs: true,
      mandatoryHomeFaqTopics: ['watermark-free-exports'],
      faqPlanningPolicy: 'product-and-user-curiosity-driven-never-rigid-template',
    },
    slug,
    brandName,
    canonicalOrigin,
    supportEmail,
    keyword: primaryKeyword,
    keywordKind,
    productType,
    routeKeywords,
    plannedHomeModules,
    capabilityInventory,
    pricingFacts,
    sources: {
      serpReport: existsSync(reportPath) ? reportPath : null,
      websitePlan: planPath,
      pricingConfig: existsSync(pricingJsonPath) ? pricingJsonPath : null,
    },
    deliverables: {
      home: path.join(copyDir, `${slug}-home.md`),
      guide: path.join(copyDir, `${slug}-guide.md`),
      pricing: path.join(copyDir, `${slug}-pricing.md`),
    },
  };

  const targetOut = outputPath && outputPath.trim()
    ? path.resolve(outputPath.trim())
    : path.join(copyDir, 'copy-context.json');
  atomicWriteJson(targetOut, context);
  return { outputPath: targetOut, context };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { values } = parseArgs({
    options: {
      project: { type: 'string' },
      output: { type: 'string' },
      json: { type: 'boolean', default: false },
    },
  });

  if (!values.project) {
    console.error('用法: prepare-copy-context.mjs --project <目标站点目录> [--output <json路径>]');
    process.exit(1);
  }

  const { outputPath, context } = buildCopyContext(values.project, { outputPath: values.output || '' });
  if (values.json) {
    console.log(JSON.stringify(context, null, 2));
  } else {
    console.log(`=== 文案写作上下文提取完成 ===`);
    console.log(`  品牌 / 词性:     ${context.brandName} (${context.keywordKind} / ${context.productType})`);
    console.log(`  首页动态模块:    共提取 ${context.plannedHomeModules.length} 个定制模块 (${context.plannedHomeModules.map((m) => m.id).join(' -> ')})`);
    console.log(`  核心能力保底:    Key Features 至少展开 ${context.capabilityInventory.minKeyFeaturesH3Count} 项 | /guide 必做案例: ${context.capabilityInventory.guideMustCoverCapabilityIds.join(', ') || '无'}`);
    console.log(`  三页主攻词:      / -> "${context.routeKeywords.home}" | /guide -> "${context.routeKeywords.guide}" | /pricing -> "${context.routeKeywords.pricing}"`);
    console.log(`  价格单源配置:    ${context.pricingFacts.plans.length} 档 (${(context.pricingFacts.preferredPriceStrings || []).join(', ') || '未配置'})`);
    console.log(`  输出文件:        ${outputPath}`);
  }
}
