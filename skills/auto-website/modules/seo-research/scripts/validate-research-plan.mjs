#!/usr/bin/env node
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

const BANNED_DOORWAY_ROUTE_PATTERNS = [
  /^\/(?:[a-z0-9-]+-)?text-to-video\/?$/i,
  /^\/(?:[a-z0-9-]+-)?image-to-video\/?$/i,
  /^\/(?:[a-z0-9-]+-)?img-to-video\/?$/i,
  /^\/(?:[a-z0-9-]+-)?text-to-image\/?$/i,
  /^\/(?:[a-z0-9-]+-)?image-to-image\/?$/i,
  /^\/(?:[a-z0-9-]+-)?img-to-img\/?$/i,
];

const BANNED_API_ROUTE_PATTERN = /^\/(?:[a-z0-9-]+-)?api(?:-[a-z0-9-]+|\/.*)?$/i;

// Hard guard against leaking Stage 4 UI layout / media asset specs into Stage 2 SEO planning
const FORBIDDEN_UI_MEDIA_LEAK_PATTERNS = [
  { pattern: /\b(?:before-after-slider|input-output-stage|prompt-recipe-try|single-result-showcase)\b/i, reason: '包含界面交互组件标识（应归属第四阶段界面设计）' },
  { pattern: /对比交互形态|建议媒体类型与比例|演示布局蓝图|首屏工作台与媒体/, reason: '包含界面布局或媒体约束表头/章节（第二阶段仅做 SEO 与关键词规划）' },
  { pattern: /(?:桌面|PC|左侧|右侧)[^。\n]{0,12}(?:两栏|双栏|三列|四列|\d{2}%)/, reason: '包含分栏或宽度百分比等界面布局描述（应归属第四阶段界面设计）' },
];

// Hard guard against self-sabotaging SaaS positioning into an unconnected preview / offline brief-download mock
// (Preserves 100% freedom for legitimate demand keywords such as AI Storyboard/Script/Prompt/Image/Audio/Video tools)
const FORBIDDEN_MOCK_DOWNGRADE_PATTERNS = [
  {
    pattern: /(?:避免|防止|以免)让?访客误以为[^。\n]{0,35}(?:能生成|已经能|已接入|直接生成)/,
    reason: '严禁因 Phase A 尚未切换线上后端接口就自废产品定位（本站面向访客始终是真实可用的云端 SaaS 产品，不得写“避免让访客误以为已经能生成”）',
  },
  {
    pattern: /(?:生成器|工作台|首屏|本站|首页定位)[^。\n]{0,25}(?:只做交互预览|仅做交互预览|只能预览[^。\n]{0,12}(?:不能|无法)(?:直接)?生成|暂未接入真实生成|(?:用|以)?下载[^。\n]{0,12}(?:brief|json|草稿|分镜稿)替代(?:真实)?生成)/i,
    reason: '严禁将真实云端 SaaS 工作台降级为“只做交互预览 / 不能直接生成 / 下载草稿替代生成”，请按关键词的真实搜索意图交付完整产品能力定位',
  },
  {
    pattern: /\b(?:save\s+brief|download\s+(?:a\s+|your\s+)?\.?json\s+brief|generation\s+isn['’]?t\s+connected)\b/i,
    reason: '严禁规划离线 Save brief / JSON brief 下载或接口未连接提示替代真实云端产品能力',
  },
];

const MODULE_ID_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const CAPABILITY_ID_RE = /^C\d+$/i;

function parseSimpleFrontmatter(markdown) {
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

function extractSection(markdown, headingPrefix, level = '## ') {
  const lines = markdown.split(/\r?\n/);
  let capturing = false;
  const collected = [];
  for (const line of lines) {
    if (line.startsWith(level)) {
      if (capturing) break;
      if (line.includes(headingPrefix)) {
        capturing = true;
        continue;
      }
    } else if (capturing && level === '### ' && line.startsWith('## ')) {
      break;
    }
    if (capturing) collected.push(line);
  }
  return collected.join('\n');
}

function extractFirstMarkdownTableRows(sectionText) {
  const rows = [];
  let inTable = false;
  for (const rawLine of sectionText.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (line.startsWith('|') && line.endsWith('|')) {
      inTable = true;
      const cells = line
        .slice(1, -1)
        .split('|')
        .map((cell) => cell.trim());
      if (cells.every((c) => /^[-:\s]+$/.test(c))) continue;
      rows.push(cells);
    } else if (inTable) {
      break;
    }
  }
  return rows.length > 1 ? rows.slice(1) : [];
}

const CITATION_RE = /\[S(\d+)\]/g;
const CAP_STATUSES = ['本站可用', '待接口确认', '官方有但本站未接'];
const LAZY_CELL_RE = /^(?:\.{3}|…+|同上|略|待补充)$/;
const ANGLE_PLACEHOLDER_RE = /<(?!!--)(?!https?:)[A-Za-z\u4e00-\u9fa5][^<>\n]{0,80}>/;
const GENERIC_ANCHOR_RE = /\b(?:click here|learn more|read more)\b/i;
const MIN_CORE_QUERIES = 5;
const MIN_REVIEW_SCORE = 80;

function citedIds(text) {
  return [...String(text ?? '').matchAll(CITATION_RE)].map((m) => `S${m[1]}`);
}

function stripCell(cell) {
  return String(cell ?? '').replace(/`/g, '').trim();
}

/**
 * Evidence, citation, capability-status, specificity, and review checks (anti-laziness gates).
 */
export function runQualityGates({ reportText, planText, planFm, evidence, reviewText, requireReview }) {
  const errors = [];
  const warnings = [];
  const isModelLike = planFm?.keyword_kind === 'model' || planFm?.keyword_kind === 'mixed';

  // A. Evidence coverage
  if (evidence) {
    const snaps = Array.isArray(evidence.snapshots) ? evidence.snapshots : [];
    const core = snaps.filter((s) => !String(s.kind || '').startsWith('community'));
    const community = snaps.filter((s) => String(s.kind || '').startsWith('community'));
    if (core.length < MIN_CORE_QUERIES) {
      errors.push(`证据不足：serper-evidence.json 仅有 ${core.length} 个核心种子查询（至少 ${MIN_CORE_QUERIES} 个，请用 --case-keyword 默认种子重新采集）。`);
    }
    const empty = core.filter((s) => !Array.isArray(s.organic) || s.organic.length === 0).map((s) => s.query);
    if (empty.length) warnings.push(`以下种子查询没有自然结果：${empty.join(', ')}`);
    if (community.length === 0) warnings.push('证据中没有 Reddit / YouTube 社区查询，社区疑问将缺少来源。');
  }

  // B. Source index & citations
  const indexRows = extractFirstMarkdownTableRows(extractSection(reportText, '来源索引'));
  const index = new Map();
  for (const cells of indexRows) {
    const id = stripCell(cells[0]);
    if (/^S\d+$/.test(id)) index.set(id, { url: stripCell(cells[1]), type: stripCell(cells[2]) });
  }
  if (index.size === 0) {
    errors.push('SERP 调研报告缺少「来源索引」章节或索引表为空（所有结论须引用 [S#]）。');
  } else {
    const evidenceUrls = new Set((evidence?.sources || []).map((s) => s.url));
    for (const [id, src] of index) {
      if (evidence && ['serp', 'paa', 'community'].includes(src.type) && !evidenceUrls.has(src.url)) {
        errors.push(`来源索引 ${id} 标为 ${src.type}，但 URL 不在 serper-evidence.json 中：${src.url}`);
      }
    }
    const allCited = new Set([...citedIds(reportText), ...citedIds(planText)]);
    for (const id of allCited) {
      if (!index.has(id)) errors.push(`引用了来源索引中不存在的编号 [${id}]。`);
    }
  }

  // C. Report §3 Top 10 table: every row cited, no duplicate "反超切口"
  const top10Rows = extractFirstMarkdownTableRows(extractSection(reportText, '3.'));
  if (top10Rows.length < 3) {
    errors.push(`调研报告第 3 节 Top 10 表行数过少（${top10Rows.length}）。`);
  } else {
    const uncited = top10Rows.filter((cells) => citedIds(cells.join('|')).length === 0).length;
    if (uncited) errors.push(`调研报告第 3 节有 ${uncited} 行未引用 [S#]。`);
    const angles = top10Rows.map((cells) => stripCell(cells[cells.length - 1])).filter(Boolean);
    const dup = angles.filter((a, i) => angles.indexOf(a) !== i);
    if (dup.length) errors.push(`调研报告第 3 节「反超切口」存在重复套话：${[...new Set(dup)].join(' / ')}`);
  }

  // D. Report §4.1 capability status table
  const capStatus = new Map();
  const capRowsReport = extractFirstMarkdownTableRows(extractSection(reportText, '4.1', '### '));
  if (capRowsReport.length === 0) {
    errors.push('调研报告缺少 4.1《能力清单》状态表（需区分 本站可用 / 待接口确认 / 官方有但本站未接）。');
  }
  for (const cells of capRowsReport) {
    const id = stripCell(cells[0]).toUpperCase();
    const status = stripCell(cells[2]);
    if (!CAP_STATUSES.includes(status)) {
      errors.push(`调研报告 4.1 能力 ${id} 状态无效 ("${status}")，只能是 ${CAP_STATUSES.join(' / ')}。`);
    }
    if (citedIds(cells.join('|')).length === 0) errors.push(`调研报告 4.1 能力 ${id} 未引用来源 [S#]。`);
    capStatus.set(id, status);
  }

  // E. Model-keyword specifics
  if (isModelLike) {
    const sec2 = extractSection(reportText, '2.');
    if (!/free/i.test(sec2)) errors.push('调研报告第 2 节缺少 free 意图分析。');
    if (!/生命周期/.test(sec2)) errors.push('调研报告第 2 节缺少模型生命周期判断。');
  }
  const sec1 = extractSection(planText, '1.');
  if (!/标准写法/.test(sec1)) errors.push('规划报告第 1 节缺少「标准写法」命名锁定。');
  if (isModelLike) {
    if (!/非官方|not affiliated/i.test(sec1)) errors.push('规划报告第 1 节缺少非官方声明（not affiliated）。');
  } else if (!/非官方|not affiliated|独立品牌|独立工具|自有品牌|independent/i.test(sec1)) {
    errors.push('规划报告第 1 节缺少品牌身份说明（第三方模型词填非官方声明 not affiliated；通用需求词可填独立品牌/独立工具站声明）。');
  }
  if (!/2\.4|信息增量/.test(planText)) errors.push('规划报告缺少 2.4《信息增量计划》。');

  // F. Plan §5 internal-link anchor clusters
  const linkRows = extractFirstMarkdownTableRows(extractSection(planText, '5.'));
  if (linkRows.length < 4) {
    errors.push(`规划报告第 5 节内链表至少需要 4 条核心路径（当前 ${linkRows.length}）。`);
  }
  for (const cells of linkRows) {
    const anchors = stripCell(cells[3]);
    if (!anchors || LAZY_CELL_RE.test(anchors)) {
      errors.push(`第 5 节内链 ${stripCell(cells[0])} → ${stripCell(cells[1])} 缺少锚文本词簇。`);
    } else if (GENERIC_ANCHOR_RE.test(anchors)) {
      errors.push(`第 5 节锚文本包含通用词（click here / learn more / read more）："${anchors}"`);
    }
  }

  // G. Lazy cells & generic placeholders anywhere
  for (const [label, text] of [['调研报告', reportText], ['规划报告', planText]]) {
    const body = text.replace(/^---[\s\S]*?---/, '');
    const hit = body.match(ANGLE_PLACEHOLDER_RE);
    if (hit) errors.push(`${label}仍含尖括号占位符 "${hit[0]}"。`);
    for (const line of body.split(/\r?\n/)) {
      const t = line.trim();
      if (!t.startsWith('|') || /^\|[\s:|-]+\|$/.test(t)) continue;
      const lazy = t.slice(1, -1).split('|').map(stripCell).find((c) => LAZY_CELL_RE.test(c));
      if (lazy) {
        errors.push(`${label}表格存在偷懒单元格 "${lazy}"：${t.slice(0, 60)}`);
        break;
      }
    }
  }

  // H. Independent review
  if (requireReview) {
    if (!reviewText) {
      errors.push('缺少独立审查文件 <slug>-review.md（见 instructions.md Step 6）。');
    } else {
      const m = reviewText.match(/总分[:：]\s*(\d+)\s*\/\s*100/);
      if (!m) errors.push('审查文件缺少 "总分: N/100" 行。');
      else if (Number(m[1]) < MIN_REVIEW_SCORE) errors.push(`独立审查总分 ${m[1]} 低于 ${MIN_REVIEW_SCORE}，需修订后重审。`);
    }
  }

  return { errors, warnings, capStatus };
}

export function validateResearchAndPlan({
  reportPath,
  planPath,
  evidencePath = null,
  reviewPath = null,
  expectedBrandName = null,
  requireReview = false,
}) {
  const errors = [];
  const warnings = [];

  if (!existsSync(reportPath)) {
    errors.push(`未找到中文 SERP 调研报告: ${reportPath}`);
  }
  if (!existsSync(planPath)) {
    errors.push(`未找到中文整站规划报告: ${planPath}`);
  }
  if (evidencePath && !existsSync(evidencePath)) {
    errors.push(`未找到 Serper 证据文件: ${evidencePath}（Step 1 未完成，禁止直接撰写报告）`);
  }
  if (errors.length > 0) {
    return { valid: false, errors, warnings };
  }

  const reportText = readFileSync(reportPath, 'utf8');
  const planText = readFileSync(planPath, 'utf8');
  let evidence = null;
  if (evidencePath) {
    try {
      evidence = JSON.parse(readFileSync(evidencePath, 'utf8').replace(/^\uFEFF/, ''));
    } catch (err) {
      errors.push(`Serper 证据文件无法解析: ${err.message}`);
    }
  }
  const reviewText = reviewPath && existsSync(reviewPath) ? readFileSync(reviewPath, 'utf8') : null;

  // 1. Frontmatter validation
  const reportFm = parseSimpleFrontmatter(reportText);
  const planFm = parseSimpleFrontmatter(planText);
  if (!reportFm) errors.push('SERP 调研报告缺少 YAML Frontmatter。');
  if (!planFm) errors.push('网站规划报告缺少 YAML Frontmatter。');

  if (planFm) {
    for (const reqField of ['keyword', 'slug', 'keyword_kind', 'product_type', 'data_mode', 'planning_mode']) {
      if (!planFm[reqField]) {
        errors.push(`网站规划报告 frontmatter 缺少必填字段: ${reqField}`);
      }
    }
    if (planFm.keyword_kind && !['demand', 'model', 'mixed'].includes(planFm.keyword_kind)) {
      errors.push(`keyword_kind 只能是 demand | model | mixed，当前为 "${planFm.keyword_kind}"`);
    }
    if (planFm.data_mode && !['serper-only', 'serper+dataforseo'].includes(planFm.data_mode)) {
      errors.push(`data_mode 只能是 serper-only | serper+dataforseo，当前为 "${planFm.data_mode}"`);
    }
    if (planFm.planning_mode && planFm.planning_mode !== 'v1-three-page') {
      errors.push(`首期建站 planning_mode 必须为 "v1-three-page"，当前为 "${planFm.planning_mode}"`);
    }
    if (
      expectedBrandName &&
      planFm.brand_name &&
      planFm.brand_name.trim().toLowerCase() !== String(expectedBrandName).trim().toLowerCase()
    ) {
      errors.push(
        `规划报告 frontmatter 中的 brand_name ("${planFm.brand_name}") 与 site-state.json 的 brandName ("${expectedBrandName}") 不一致：严禁自行编造新品牌词，请直接沿用 site-state.json 中的 brandName。`
      );
    }
  }

  // 2. Hard Scope Boundary Gate: Zero UI layout / Zero Media Asset constraints in Stage 2!
  for (const rule of FORBIDDEN_UI_MEDIA_LEAK_PATTERNS) {
    if (rule.pattern.test(planText)) {
      errors.push(`规划报告职责越界：${rule.reason}`);
    }
  }

  // 2a. Hard SaaS Positioning Gate: Never downgrade product into an unconnected preview / offline brief mock
  for (const rule of FORBIDDEN_MOCK_DOWNGRADE_PATTERNS) {
    if (rule.pattern.test(reportText)) {
      errors.push(`调研报告产品定位降级拦截：${rule.reason}`);
    }
    if (rule.pattern.test(planText)) {
      errors.push(`规划报告产品定位降级拦截：${rule.reason}`);
    }
  }

  // 2b. Ban leaked HTML character entities (such as &#124; from pipe escaping in Title)
  const htmlEntityRe = /&(?:#124|#x7c|amp|quot|lt|gt);/i;
  const reportEntityHit = reportText.match(htmlEntityRe);
  if (reportEntityHit) {
    errors.push(`SERP 调研报告包含未还原的 HTML 转义实体 "${reportEntityHit[0]}"（请直接使用原始字符如 "|" 或 "&"，不要写 HTML 实体）。`);
  }
  const planEntityHit = planText.match(htmlEntityRe);
  if (planEntityHit) {
    errors.push(`网站规划报告包含未还原的 HTML 转义实体 "${planEntityHit[0]}"（第 2.1 节请用列表书写 "|"，严禁写成 "&#124;"）。`);
  }

  // 3. Placeholder & required section checks
  const unresolvedPlaceholder = /<(?:exact primary keyword|Brand Name|slug|demand \| model \| mixed|video \| image|custom-kebab-id)[^>]*>|\bTODO\b|待填写/;
  if (unresolvedPlaceholder.test(reportText)) {
    errors.push('SERP 调研报告仍包含未替换的模板占位符（如 <...> / TODO / 待填写）。');
  }
  if (unresolvedPlaceholder.test(planText)) {
    errors.push('网站规划报告仍包含未替换的模板占位符（如 <...> / TODO / 待填写）。');
  }

  for (const heading of ['## 1.', '## 2.', '## 3.', '## 4.']) {
    if (!reportText.includes(heading)) {
      errors.push(`SERP 调研报告缺少必需章节 "${heading}"`);
    }
  }

  for (const heading of ['## 1.', '## 2.', '## 3.', '## 4.', '## 5.']) {
    if (!planText.includes(heading)) {
      errors.push(`网站规划报告缺少必需章节 "${heading}"`);
    }
  }

  // Quality gates: evidence, citations, capability status, specificity, review
  const gates = runQualityGates({ reportText, planText, planFm, evidence, reviewText, requireReview });
  errors.push(...gates.errors);
  warnings.push(...gates.warnings);
  const capStatus = gates.capStatus;

  // 4. Section 2.2 Dynamic Homepage Modules Validation
  const sub22 = extractSection(planText, '2.2', '### ');
  const moduleRows = extractFirstMarkdownTableRows(sub22);
  const plannedModuleIds = moduleRows
    .map((cells) => (cells[1] || '').replace(/`/g, '').trim())
    .filter(Boolean);

  const isModelKeyword = planFm?.keyword_kind === 'model' || planFm?.keyword_kind === 'mixed';
  const minModulesRequired = isModelKeyword ? 8 : 6;

  if (plannedModuleIds.length < minModulesRequired) {
    errors.push(
      isModelKeyword
        ? `第 2.2 节《当站最优首页模块动态编排推演》模块过于单薄（模型/平台词至少需 ≥ 8 项模块，覆盖 hero、showcase、key-features、use-cases、how-to-use、差异化认知/灵感模块及尾部锚点，当前仅 ${plannedModuleIds.length} 项，严禁偷懒排成 7 模块极简骨架）。`
        : `第 2.2 节《当站最优首页模块动态编排推演》缺少有效模块规划表或模块过少（至少需含 hero、key-features、定制模块及尾部锚点共 ≥ 6 项，当前检测到 ${plannedModuleIds.length} 项）。`
    );
  } else {
    const seenIds = new Set();
    for (const id of plannedModuleIds) {
      if (!MODULE_ID_RE.test(id)) {
        errors.push(`第 2.2 节动态模块标识 "${id}" 格式不规范（必须使用小写字母/数字与短横线 kebab-case，如 input-modes）。`);
      }
      if (seenIds.has(id)) {
        errors.push(`第 2.2 节动态模块标识重复: "${id}"`);
      }
      seenIds.add(id);
    }
    if (plannedModuleIds[0] !== 'hero') {
      errors.push(`第 2.2 节首个模块标识必须为 "hero"，当前为 "${plannedModuleIds[0]}"。`);
    }
    if (plannedModuleIds[plannedModuleIds.length - 1] !== 'final-cta') {
      errors.push(`第 2.2 节末尾收口模块标识必须为 "final-cta"，当前为 "${plannedModuleIds[plannedModuleIds.length - 1]}"。`);
    }
    for (const requiredAnchor of ['key-features', 'pricing-preview', 'faq']) {
      if (!plannedModuleIds.includes(requiredAnchor)) {
        errors.push(`第 2.2 节首页模块规划必须保留核心锚点模块 "${requiredAnchor}"。`);
      }
    }
    if (
      isModelKeyword &&
      !plannedModuleIds.some((id) => /(?:use-case|scenario|application|who-is-it-for|for-creators)/i.test(id))
    ) {
      errors.push(
        '第 2.2 节模型/综合创作词首页规划缺少应用场景模块（如 `use-cases`）：必须为不同付费人群（如商品广告、短片叙事、社媒短视频、角色动画等）提供明确场景承接。'
      );
    }
    const vsSignal = evidence?.intentDigest?.comparison;
    if (
      vsSignal?.hasStrongSignal &&
      Array.isArray(vsSignal.counterparts) &&
      vsSignal.counterparts.length > 0 &&
      !plannedModuleIds.some((id) => /(?:comparison|compare|vs)/i.test(id))
    ) {
      warnings.push(
        `SERP intentDigest 检测到明确的 vs 对比搜索需求（常见对比对象: ${vsSignal.counterparts.slice(0, 3).join(', ')}；来源: ${(vsSignal.sourceIds || []).slice(0, 3).map((id) => `[${id}]`).join('')}），但第 2.2 节未规划 \`comparison\` 模块；若对比证据属实建议补充诚实对比模块，切勿因个别未公开参数而整块省略。`
      );
    }
  }

  // 5. Section 2.3 Core Capability Coverage, Showcase Proof & Cross-Page Handoff Audit Validation
  const sub23 = extractSection(planText, '2.3', '### ');
  const capRows = extractFirstMarkdownTableRows(sub23);
  let keyFeaturesExpandedCount = 0;
  let showcaseMustCoverCount = 0;
  let guideMustCoverCount = 0;
  const hasShowcaseModule = plannedModuleIds.some((id) => id.includes('showcase'));

  if (capRows.length < 3) {
    errors.push(
      `第 2.3 节《核心能力覆盖度、Showcase 作品证明与跨页承接审核表》缺失或能力过少（至少需盘点 3 项以上经核实的核心公开能力，当前仅 ${capRows.length} 项）。`
    );
  } else {
    const seenCapIds = new Set();
    for (const cells of capRows) {
      const capId = (cells[0] || '').replace(/`/g, '').trim();
      const capName = (cells[1] || '').trim();
      const disposition = (cells[3] || '').replace(/`/g, '').trim();
      const showcaseProof = (cells[4] || '').replace(/`/g, '').trim();
      const guideHandoff = (cells[5] || '').replace(/`/g, '').trim();

      if (!CAPABILITY_ID_RE.test(capId)) {
        errors.push(`第 2.3 节能力编号 "${capId}" 格式不规范（应为 C1, C2, C3...）。`);
      } else if (seenCapIds.has(capId.toUpperCase())) {
        errors.push(`第 2.3 节能力编号重复: "${capId}"`);
      } else {
        seenCapIds.add(capId.toUpperCase());
      }

      if (!capName) {
        errors.push(`第 2.3 节能力 "${capId}" 缺少能力名称描述。`);
      }

      const upperId = capId.toUpperCase();
      if (capStatus.size > 0) {
        if (!capStatus.has(upperId)) {
          errors.push(`第 2.3 节能力 "${capId}" 未出现在调研报告 4.1 能力清单中（规划能力必须来自调研）。`);
        } else if (capStatus.get(upperId) === '官方有但本站未接') {
          errors.push(`第 2.3 节能力 "${capId}" 在调研报告中标为「官方有但本站未接」，不能作为本站卖点规划。`);
        }
      }

      const proofTarget = stripCell(cells[6]);
      const startCount = stripCell(cells[7]);
      const isPureSpecRow = /纯参数仅入规格表/.test(cells[3] || '');
      if (!proofTarget || (!isPureSpecRow && /^[—-]$/.test(proofTarget))) {
        errors.push(`第 2.3 节能力 "${capId}" 缺少「证明目标」（写清访客应看到的变化）。`);
      } else if (!isPureSpecRow && /展示.{0,6}(能力|强大|效果)$|体现.{0,6}(能力|实力)$/.test(proofTarget)) {
        errors.push(`第 2.3 节能力 "${capId}" 的证明目标是空话（"${proofTarget}"），必须是可观察的具体变化。`);
      }
      if (!/^\d+$/.test(startCount) && !(isPureSpecRow && /^[—-]$/.test(startCount))) {
        errors.push(`第 2.3 节能力 "${capId}" 的「起始素材数量」必须是数字（文生 0 / 单图 1 / 首尾帧 2 …），当前为 "${startCount}"。`);
      }

      const isIndependent = /独立\s*H3\s*展开/i.test(disposition);
      const isMerged = /合并\s*H3\s*展开/i.test(disposition);
      const isPureSpec = /纯参数仅入规格表/.test(disposition);
      if (!isIndependent && !isMerged && !isPureSpec) {
        errors.push(
          `第 2.3 节能力 "${capId}" 的 key-features 展开方式无效 ("${disposition}")，必须明确填写 "独立 H3 展开"、"合并 H3 展开" 或 "纯参数仅入规格表"。`
        );
      }
      if (isIndependent || isMerged) {
        keyFeaturesExpandedCount += 1;
      }
      if (/必做|\bshowcase\b/i.test(showcaseProof)) {
        showcaseMustCoverCount += 1;
      }
      if (/必做/.test(guideHandoff)) {
        guideMustCoverCount += 1;
      }
    }

    // Verify any C<num> capability IDs referenced in Section 2.2 actually exist in Section 2.3
    for (const refMatch of sub22.matchAll(/\bC(\d+)\b/gi)) {
      const refId = `C${refMatch[1]}`.toUpperCase();
      if (!seenCapIds.has(refId)) {
        errors.push(`第 2.2 节模块表中引用了未在第 2.3 节定义的能力编号 "${refId}"。`);
      }
    }

    if (keyFeaturesExpandedCount < 3) {
      errors.push(
        `第 2.3 节规划在 key-features 展开的核心能力仅有 ${keyFeaturesExpandedCount} 项（严禁因其他模块提及核心功能就掏空 key-features，至少需展开 ≥ 3 项独立价值核心能力）。`
      );
    }
    if ((planFm?.keyword_kind === 'model' || planFm?.keyword_kind === 'mixed') && capRows.length >= 4 && keyFeaturesExpandedCount < 4) {
      errors.push(
        `当前为模型/复合词站点且已核实 ${capRows.length} 项公开能力，但规划在 key-features 展开的仅有 ${keyFeaturesExpandedCount} 项（模型词至少应完整展开 ≥ 4 项核心能力，防止卖点被分流掏空）。`
      );
    }
    if (hasShowcaseModule && showcaseMustCoverCount < 2) {
      errors.push(
        `第 2.2 节已规划 showcase 作品模块，第 2.3 节第 5 列至少需指定 2 项核心视觉/编辑/控制王牌能力为 "Showcase 必做案例"（当前仅 ${showcaseMustCoverCount} 项），防止作品展示区漏掉关键差异化卖点。`
      );
    }
    if (guideMustCoverCount < 2) {
      errors.push(
        `第 2.3 节至少需指定 2 项王牌核心能力标记为 "/guide 必做案例"（当前仅 ${guideMustCoverCount} 项），以确保首页主打卖点在指南页有对应实操案例支撑。`
      );
    }
  }

  // 6. V1 Fixed Three-Page check
  const v1Section = extractSection(planText, '3.');
  const v1Rows = extractFirstMarkdownTableRows(v1Section);
  const v1Routes = v1Rows.map((cells) => (cells[0] || '').replace(/`/g, '').trim()).filter(Boolean);
  const expectedV1 = ['/', '/guide', '/pricing'];
  for (const route of expectedV1) {
    if (!v1Routes.includes(route)) {
      errors.push(`首发三页表（第 3 节）缺少固定路由 "${route}"`);
    }
  }
  for (const route of v1Routes) {
    if (!expectedV1.includes(route)) {
      errors.push(`首发三页表（第 3 节）不允许出现额外首发路由 "${route}"（扩页词簇请放入第 4 节长尾词矩阵）`);
    }
  }

  // 7. Long-Tail Matrix Anti-Doorway & API Exclusion + Volume Honesty check
  const matrixSubSection = extractSection(planText, '4.2', '### ');
  const matrixSection = matrixSubSection.trim() ? matrixSubSection : extractSection(planText, '4.');
  const matrixRows = extractFirstMarkdownTableRows(matrixSection);
  if (matrixRows.length > 7) {
    warnings.push(`第 4.2 节扩页 ${matrixRows.length} 个，超过建议上限 7 个，请确认每个都有证据。`);
  }

  for (const cells of matrixRows) {
    if (citedIds(cells.join('|')).length === 0) {
      errors.push(`第 4.2 节扩页 "${stripCell(cells[1])}" 缺少证据引用 [S#]（没有证据的扩页不要列出）。`);
    }
    const rawRoute = (cells[1] || '').replace(/`/g, '').trim();
    const primaryLongTail = (cells[3] || '').replace(/`/g, '').trim();
    const volumeCell = (cells[6] || '').trim();
    const kdCell = (cells[7] || '').trim();

    for (const candidateRoute of rawRoute.split(/\s+或\s+|\s*\|\s*/)) {
      const r = candidateRoute.trim();
      if (!r.startsWith('/')) continue;
      if (BANNED_DOORWAY_ROUTE_PATTERNS.some((re) => re.test(r))) {
        errors.push(`长尾矩阵触发反门页黑名单：禁止规划同质化基础 Tab 门页 "${r}"`);
      }
      if (BANNED_API_ROUTE_PATTERN.test(r)) {
        errors.push(`长尾矩阵触发产品 API 排除规则：禁止规划 API 路由 "${r}"`);
      }
    }

    if (/\bapi\b/i.test(primaryLongTail)) {
      errors.push(`长尾矩阵包含被禁止的产品 API 关键词: "${primaryLongTail}"`);
    }

    if (planFm?.data_mode === 'serper-only') {
      if (/^\d[\d,]*$/.test(volumeCell) || /^\d+(\.\d+)?$/.test(kdCell)) {
        errors.push(
          `当前 data_mode 为 serper-only（未运行 /seo-dataforseo），禁止在长尾矩阵捏造数字搜索量或 KD ("${primaryLongTail}": volume="${volumeCell}", kd="${kdCell}")`
        );
      }
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
    summary: {
      slug: planFm?.slug || null,
      keywordKind: planFm?.keyword_kind || null,
      dataMode: planFm?.data_mode || null,
      plannedModuleIds,
      capabilityCount: capRows.length,
      keyFeaturesExpandedCount,
      showcaseMustCoverCount,
      guideMustCoverCount,
      v1Routes,
      longTailMatrixCount: matrixRows.length,
    },
  };
}

function resolveProjectDocs(projectDir) {
  const ws = path.join(path.resolve(projectDir), '.site-workspace');
  const statePath = path.join(ws, 'site-state.json');
  let slug = null;
  let expectedBrandName = null;
  if (existsSync(statePath)) {
    const state = JSON.parse(readFileSync(statePath, 'utf8').replace(/^\uFEFF/, ''));
    slug = state.slug;
    expectedBrandName = state.brandName || null;
  } else if (existsSync(path.join(ws, 'specs'))) {
    const md = readdirSync(path.join(ws, 'specs')).find((f) => f.endsWith('-website-plan.md'));
    if (md) slug = md.replace(/-website-plan\.md$/, '');
  }
  if (!slug) {
    throw new Error(`无法在 ${ws} 中自动定位站点 slug，请显式传入 --report 与 --plan。`);
  }
  return {
    reportPath: path.join(ws, 'research', `${slug}-serp-report.md`),
    planPath: path.join(ws, 'specs', `${slug}-website-plan.md`),
    evidencePath: path.join(ws, 'research', 'serper-evidence.json'),
    reviewPath: path.join(ws, 'research', `${slug}-review.md`),
    expectedBrandName,
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { values } = parseArgs({
    options: {
      project: { type: 'string' },
      report: { type: 'string' },
      plan: { type: 'string' },
      evidence: { type: 'string' },
      'require-review': { type: 'boolean', default: false },
      json: { type: 'boolean', default: false },
    },
  });

  const paths = values.project
    ? resolveProjectDocs(values.project)
    : {
        reportPath: path.resolve(values.report || ''),
        planPath: path.resolve(values.plan || ''),
        evidencePath: values.evidence ? path.resolve(values.evidence) : null,
      };

  const result = validateResearchAndPlan({ ...paths, requireReview: values['require-review'] });
  if (values.json) {
    console.log(JSON.stringify(result, null, 2));
  } else if (result.valid) {
    console.log(
      `[PASS] 调研与规划校验通过 (词性: ${result.summary.keywordKind}, 首页模块: ${result.summary.plannedModuleIds.length} 个, Key Features 展开能力: ${result.summary.keyFeaturesExpandedCount}/${result.summary.capabilityCount}, 扩页: ${result.summary.longTailMatrixCount} 项, 审查: ${values['require-review'] ? '已校验' : '未要求'})`
    );
    for (const w of result.warnings) console.warn(`  [WARN] ${w}`);
  } else {
    console.error('[FAIL] 调研报告与网站规划未通过校验:');
    for (const err of result.errors) {
      console.error(`  - ${err}`);
    }
  }
  process.exit(result.valid ? 0 : 1);
}
