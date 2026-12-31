#!/usr/bin/env node
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

const LOCKED_PLANS = [
  { credits: 200, price: '$9.90', popular: false, priceId: 'PRD26K9ENRLEGHT8F' },
  { credits: 650, price: '$29.90', popular: true, priceId: 'PRD268A1OS6MYWDHY' },
  { credits: 1200, price: '$49.90', popular: false, priceId: 'PRD26WTWXCD0TUOJ3' },
];

const BANNED_PRICING_CLAIMS = [
  { pattern: /\bconcurrent\s+jobs?\b/i, reason: '禁止在价格卡片中编造后台不存在的并发队列特权 (concurrent jobs)' },
  { pattern: /\b24\/7\s+(?:priority\s+|live\s+)?support\b/i, reason: '禁止编造 24/7 实时客服承诺' },
  { pattern: /\bAPI\s+access\b/i, reason: '禁止在常规积分包中承诺 API 权限 (API access)' },
  { pattern: /\bline-through\b/, reason: '禁止在价格卡片中添加虚假划线原价 (line-through)' },
];

const STALE_OR_FAKE_UI_ARTIFACTS = [
  { pattern: /https?:\/\/cfsource\.[a-z0-9.-]+/i, reason: '残留模板默认第三方测试视频 CDN 外链 (cfsource.*)' },
  { pattern: /A dark-canvas website template with pricing/i, reason: '残留模板默认页脚占位英文简介' },
  { pattern: /请构建您的网站/, reason: '残留模板初始占位文案“请构建您的网站”' },
  { pattern: /\bSILENT\s+PREVIEW\b/i, reason: '严禁无声视频或渲染 SILENT PREVIEW 静音角标' },
  {
    pattern:
      /\b(?:sample\s+(?:previews?|outputs?|videos?|clips?|reels?|renders?|takes?|frames?|images?|results?|footage|demos?)|demo\s+(?:previews?|outputs?|videos?|clips?|reels?|renders?|results?|footage)|preview\s+(?:samples?|demos?|mocks?)|(?:mock|simulated|placeholder|illustrative)\s+(?:previews?|outputs?|videos?|clips?|renders?|results?))\b/i,
    reason:
      '目标站点严禁出现 "Sample Preview / Sample Output / Demo Preview / Mock Preview" 等样片/演示占位语义标签，请直接写具体画面能力或技术规格（如 "Spoken Dialogue & Rain Foley"、"Generated Output · Native 4K"）',
  },
  {
    pattern: /\bSave\s+brief\b|generation\s+isn['’]t\s+connected\s+yet/i,
    reason: '严禁将首屏真实生成工作台篡改为离线下载 JSON (Save brief) 或未连接提示',
  },
  {
    pattern: /\b(?:Local\s+interaction\s+preview|No\s+(?:video|image|task|job)s?\s+(?:was|were)\s+submitted|no\s+credits\s+were\s+used)\b/i,
    reason:
      '严禁将首屏工作台生成按钮做成“Local interaction preview / No video was submitted / no credits were used”假本地预览，未登录点击必须弹出登录框、已登录必须走真实 API',
  },
];

function walkFiles(dir, exts = new Set(['.astro', '.tsx', '.ts', '.jsx', '.js', '.css', '.mjs'])) {
  if (!existsSync(dir)) return [];
  const out = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (['node_modules', '.git', '.astro', 'dist', '.site-workspace'].includes(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...walkFiles(full, exts));
    } else if (exts.has(path.extname(entry.name))) {
      out.push(full);
    }
  }
  return out;
}

function normalizeAssetStem(mediaUrl) {
  return String(mediaUrl || '')
    .trim()
    .replace(/\.[a-z0-9]+$/i, '')
    .replace(/-poster$/i, '');
}

function collectDisplayMediaOccurrences(content, ext) {
  const hits = [];
  if (ext === '.css') {
    const cssUrlRe = /url\(\s*["']?(\/media\/[a-zA-Z0-9_./-]+)["']?\s*\)/gi;
    let m;
    while ((m = cssUrlRe.exec(content)) !== null) {
      hits.push({ kind: 'css-url', path: m[1], stem: normalizeAssetStem(m[1]) });
    }
    return hits;
  }

  // Match <video ... src="/media/..." ...> and <img ... src="/media/..." ...>
  const tagRe = /<(video|img)\b([\s\S]*?)>/gi;
  let tm;
  while ((tm = tagRe.exec(content)) !== null) {
    const tag = tm[1].toLowerCase();
    const attrs = tm[2];
    const srcMatch = attrs.match(/\bsrc\s*=\s*["'`](\/media\/[a-zA-Z0-9_./-]+)["'`]/i);
    if (srcMatch) {
      hits.push({ kind: tag, path: srcMatch[1], stem: normalizeAssetStem(srcMatch[1]) });
    }
  }
  return hits;
}

export function extractBalancedAttrBlocks(source, attrName) {
  const results = [];
  const openTagRe = new RegExp(
    `<([a-zA-Z][a-zA-Z0-9-]*)\\b[^>]*\\b${attrName}\\s*=\\s*(?:["']([^"']+)["']|\\{\\s*["']?([^}"']+)["']?\\s*\\})[^>]*>`,
    'g'
  );
  let match;
  while ((match = openTagRe.exec(source)) !== null) {
    const tagName = match[1];
    const attrValue = (match[2] || match[3] || '').trim();
    const startIdx = match.index + match[0].length;
    if (match[0].endsWith('/>')) {
      results.push({ tagName, attrValue, inner: '' });
      continue;
    }
    const tagRe = new RegExp(`<(\\/)?${tagName}\\b[^>]*>`, 'g');
    tagRe.lastIndex = startIdx;
    let depth = 1;
    let endIdx = source.length;
    let t;
    while ((t = tagRe.exec(source)) !== null) {
      if (t[1]) {
        depth -= 1;
        if (depth === 0) {
          endIdx = t.index;
          break;
        }
      } else if (!t[0].endsWith('/>')) {
        depth += 1;
      }
    }
    results.push({ tagName, attrValue, inner: source.slice(startIdx, endIdx) });
  }
  return results;
}

export function validateUiDelivery({ projectDir, skipTemplateScripts = false }) {
  const root = path.resolve(projectDir);
  const errors = [];
  const warnings = [];

  // Load optional copy payload & design system to verify per-module exclusive media counts, productType & heroToolPlacement
  let copyPayload = null;
  let designSystem = null;
  const statePath = path.join(root, '.site-workspace', 'site-state.json');
  const state = existsSync(statePath) ? JSON.parse(readFileSync(statePath, 'utf8')) : null;
  if (state?.slug) {
    const payloadPath = path.join(root, '.site-workspace', 'design', `${state.slug}-copy-payload.json`);
    if (existsSync(payloadPath)) {
      copyPayload = JSON.parse(readFileSync(payloadPath, 'utf8'));
    }
    const dsPath = path.join(root, '.site-workspace', 'design', `${state.slug}-design-system.json`);
    if (existsSync(dsPath)) {
      designSystem = JSON.parse(readFileSync(dsPath, 'utf8'));
    }
  }
  const isVideoProduct = String(copyPayload?.productType || '').toLowerCase() === 'video';
  const requiredToolPlacement =
    designSystem?.layoutArchitecture?.heroToolPlacement ||
    (copyPayload?.keywordKind && /^(?:model|mixed)$/i.test(copyPayload.keywordKind)
      ? 'second-module'
      : null);

  // 0. Forbid unignored root design-system/ directory (single source lives in .site-workspace/design/)
  if (existsSync(path.join(root, 'design-system'))) {
    errors.push(
      '目标站点根目录存在多余的 design-system/ 文件夹（会污染生产 Git 仓库并与 .site-workspace/design/<slug>-design-system.json 冲突），请将其删除并统一使用 .site-workspace/design/。'
    );
  }

  // 1. Core public routes & protected legal routes
  const requiredRoutes = [
    'src/pages/index.astro',
    'src/pages/guide.astro',
    'src/pages/pricing.astro',
    'src/pages/terms.astro',
    'src/pages/privacy.astro',
    'src/pages/refund.astro',
  ];
  for (const rel of requiredRoutes) {
    const full = path.join(root, rel);
    if (!existsSync(full)) {
      errors.push(`缺少必需页面路由: ${rel}`);
      continue;
    }
    const src = readFileSync(full, 'utf8');
    if (['src/pages/index.astro', 'src/pages/guide.astro', 'src/pages/pricing.astro'].includes(rel)) {
      if (!src.includes('export const prerender = true')) {
        errors.push(`${rel} 必须保留 export const prerender = true`);
      }
      if (src.includes('client:only')) {
        errors.push(`${rel} 严禁使用 client:only 破坏 SSR SEO 索引`);
      }
    }
  }

  // 2. PagePolicy, Desktop & Mobile Navigation links for /guide + legal routes
  const policyFile = path.join(root, 'src', 'config', 'page-policies.json');
  if (existsSync(policyFile)) {
    const registry = JSON.parse(readFileSync(policyFile, 'utf8'));
    const guidePolicy = (registry.policies || []).find((p) => p.path === '/guide');
    if (!guidePolicy) {
      errors.push('src/config/page-policies.json 未注册 /guide 路由策略');
    } else if (guidePolicy.rendering !== 'prerender' || !guidePolicy.robots?.index) {
      errors.push('/guide 的 PagePolicy 必须为 prerender 且允许搜索引擎索引 (robots.index: true)');
    }
  } else {
    errors.push('缺少 src/config/page-policies.json');
  }

  const headerPath = path.join(root, 'src', 'components', 'SiteHeader.astro');
  if (existsSync(headerPath)) {
    const headerSrc = readFileSync(headerPath, 'utf8');
    if (!headerSrc.includes('/guide')) {
      errors.push('SiteHeader.astro 顶部导航尚未添加 /guide 入口链接');
    }
    // Block hiding the only navigation behind hidden lg:flex with an empty mobile placeholder
    if (
      /class=["'][^"']*hidden[^"']*lg:flex[^"']*["']/.test(headerSrc) &&
      !/mobile|drawer|sheet|details|<summary|lg:hidden[\s\S]*?\/guide/i.test(headerSrc)
    ) {
      errors.push(
        'SiteHeader.astro 仅在桌面端 (lg:flex) 显示导航，移动端 (<1024px) 丢失了 /guide 与 /pricing 入口，请提供移动端可见导航或抽屉菜单'
      );
    }
  }

  const footerPath = path.join(root, 'components', 'Footer.tsx');
  if (existsSync(footerPath)) {
    const footerSrc = readFileSync(footerPath, 'utf8');
    for (const requiredLink of ['/guide', '/pricing', '/terms', '/privacy', '/refund']) {
      if (!footerSrc.includes(requiredLink)) {
        errors.push(`components/Footer.tsx 缺少必需导航/法务链接: ${requiredLink}`);
      }
    }
  }

  // 3. BaseLayout render-blocking font guard
  const baseLayoutPath = path.join(root, 'src', 'layouts', 'BaseLayout.astro');
  if (existsSync(baseLayoutPath)) {
    const baseSrc = readFileSync(baseLayoutPath, 'utf8');
    for (const blocked of ['fonts.googleapis.com', 'fonts.gstatic.com', 'Source Code Pro']) {
      if (baseSrc.includes(blocked)) {
        errors.push(`BaseLayout.astro 包含阻塞首屏渲染的字体引用: ${blocked}`);
      }
    }
  }

  // 4. Locked Pricing Settlement Four-Factor Check + Restrained Copy Check
  const pricingJsonPath = path.join(root, 'configs', 'generated-pricing.json');
  if (!existsSync(pricingJsonPath)) {
    errors.push('缺少 configs/generated-pricing.json');
  } else {
    const pricing = JSON.parse(readFileSync(pricingJsonPath, 'utf8'));
    const plans = pricing.oneTimePlans || [];
    if (plans.length !== 3) {
      errors.push(`configs/generated-pricing.json 必须保持 3 档锁定套餐，当前为 ${plans.length} 档`);
    } else {
      for (let i = 0; i < LOCKED_PLANS.length; i += 1) {
        const expected = LOCKED_PLANS[i];
        const actual = plans[i];
        if (
          Number(actual.credits) !== expected.credits ||
          String(actual.price) !== expected.price ||
          Boolean(actual.popular) !== expected.popular ||
          String(actual.priceId) !== expected.priceId
        ) {
          errors.push(
            `套餐 #${i + 1} 结算四要素被篡改：期望 ${expected.credits}/${expected.price}/${expected.priceId}，实际 ${actual?.credits}/${actual?.price}/${actual?.priceId}`
          );
        }
      }
    }
  }

  const pricingComponentPath = path.join(root, 'components', 'PricingSection.tsx');
  if (!existsSync(pricingComponentPath)) {
    errors.push('缺少 components/PricingSection.tsx');
  } else {
    const pricingSrc = readFileSync(pricingComponentPath, 'utf8');
    if (!pricingSrc.includes('createCheckoutSession')) {
      errors.push('components/PricingSection.tsx 丢失了 createCheckoutSession 支付调用逻辑');
    }
    for (const rule of BANNED_PRICING_CLAIMS) {
      if (rule.pattern.test(pricingSrc)) {
        errors.push(`PricingSection.tsx 违反克制商业边界: ${rule.reason}`);
      }
    }
  }

  // 5. Generator Workspace Fidelity Check (Real API Submission + Sign-In Modal Trigger + Try-it Asset Prefill + Studio Progress Bar)
  const generatorPath = path.join(root, 'components', 'generator-common', 'generator.tsx');
  if (existsSync(generatorPath)) {
    const genDirFiles = walkFiles(path.join(root, 'components', 'generator-common'), new Set(['.tsx', '.ts']));
    const genSrc = readFileSync(generatorPath, 'utf8');
    const genBundleSrc = genDirFiles.map((f) => readFileSync(f, 'utf8')).join('\n');
    const hasAuthModalTrigger =
      /\buseUser\s*\(/.test(genBundleSrc) && /\b(?:openAuthModal|openSignIn)\s*\(/.test(genBundleSrc);
    const hasRealApiSubmissionCall =
      /\bapi\s*\.\s*(?:video|image|audio|task|generation|generate|submit|create|post|request)\b/.test(genBundleSrc) ||
      /\bpollTaskStatus\s*\(/.test(genBundleSrc) ||
      (/\bfrom\s+['"]@\/lib\/api['"]/.test(genBundleSrc) &&
        /\b(?:submit|create|generate|start|run|poll)[A-Z][A-Za-z0-9_]*\s*\(/.test(genBundleSrc));
    if (!hasAuthModalTrigger || !hasRealApiSubmissionCall) {
      errors.push(
        'components/generator-common/generator.tsx 未接入真实登录弹窗触发 (useUser + openAuthModal/openSignIn) 或真实后端任务提交调用 (如 api.video.* / pollTaskStatus)：严禁仅 import 工具函数充数而走本地假预览'
      );
    }
    if (!/progressbar|progress\b/i.test(genSrc) || !/isGenerating|generating|loading/i.test(genSrc)) {
      errors.push(
        'components/generator-common/generator.tsx 缺少点击制作按钮后的高级感进度条 (progress / role="progressbar") 与生成 Loading 面板状态'
      );
    }
    if (/[✨🪄🚀🎉]/.test(genSrc)) {
      errors.push('generator.tsx 中出现了廉价 AI 味 Emoji 装饰，制作面板与进度条必须保持克制高级的工作室质感');
    }
    if (/\buseToast\s*\(/.test(genSrc) && !/<(?:AppProviders|ToastProvider)\b/.test(genSrc)) {
      const heroPath = path.join(root, 'components', 'home', 'Hero.tsx');
      const heroSrc = existsSync(heroPath) ? readFileSync(heroPath, 'utf8') : '';
      if (!/<(?:AppProviders|ToastProvider)\b/.test(heroSrc)) {
        errors.push(
          'generator.tsx 调用了 useToast() 但未在自身或 Hero.tsx 外层包裹 <AppProviders>（不含 driveUserState），会导致 Astro 独立 Island 在 SSR 与水合时抛出 useToast must be used within a ToastProvider'
        );
      }
    }
    if (!/case|try/i.test(genSrc) || !/fetch\(|new\s+File\(|preset|starting|uploadedImage|reference/i.test(genSrc)) {
      errors.push(
        'generator.tsx 未实现完整的 Try it 素材回填：点击任何 Try it 必须把该案例对应的起始图片/素材与 Prompt 一并传入表单上传区域'
      );
    }
  }

  // 6. Source-wide scan: multi-tier width rhythm, motion, icon play controls, zero media reuse, playable videos
  const sourceFiles = [
    ...walkFiles(path.join(root, 'src')),
    ...walkFiles(path.join(root, 'components')),
    ...(existsSync(path.join(root, 'website-config.js')) ? [path.join(root, 'website-config.js')] : []),
  ];

  const detectedWidthTiers = new Set();
  let hasIntersectionObserverReveal = false;
  let hasDesktopRevealCss = false;
  let hasMobileMotionDisableCss = false;
  let homeRevealAttrCount = 0;
  let videoTagCount = 0;
  let homeBodyVideoCount = 0;
  let guideVideoCount = 0;
  let hasIconPlayControl = false;

  const referencedMediaPaths = new Set();
  const heroDisplayedStems = new Set();
  const toolWorkspaceDisplayedStems = new Set();
  const homeBodyDisplayedStems = new Set();
  const guideDisplayedStems = new Set();
  const cssDisplayedStems = new Set();

  const bleedTierRe = /(?:\bw-screen\b|\b100vw\b|\bmax-w-none\b)/;
  const wideStageTierRe =
    /(?:\bmax-w-\[(?:13\d\d|14\d\d|15\d\d|16\d\d|17\d\d|18\d\d)px\]|\bmax-w-\[9[0-8]vw\]|min\(9\dvw,\s*1[4-8]\d\dpx\))/;
  const editorialTierRe =
    /(?:\bmax-w-(?:3xl|4xl|5xl|6xl)\b|\bmax-w-\[(?:8\d\d|9\d\d|10\d\d|11\d\d)px\]|max-width:\s*(?:8\d\d|9\d\d|10\d\d|11\d\d)px|min\(9\dvw,\s*(?:9\d\d|10\d\d|11\d\d)px\))/;

  for (const file of sourceFiles) {
    const rel = path.relative(root, file).replaceAll('\\', '/');
    const ext = path.extname(file).toLowerCase();
    const content = readFileSync(file, 'utf8');

    for (const bad of STALE_OR_FAKE_UI_ARTIFACTS) {
      if (bad.pattern.test(content)) {
        errors.push(`${rel}: ${bad.reason}`);
      }
    }

    if (bleedTierRe.test(content)) detectedWidthTiers.add('full-bleed');
    if (wideStageTierRe.test(content)) detectedWidthTiers.add('wide-stage');
    if (editorialTierRe.test(content)) detectedWidthTiers.add('editorial-focus');

    if (content.includes('IntersectionObserver') && /rootMargin|threshold|data-reveal|reveal/i.test(content)) {
      hasIntersectionObserverReveal = true;
      // Block positive bottom rootMargin (e.g. '0px 0px 150px 0px' or '0px 0px 10% 0px') which fires reveal animations off-screen below the monitor
      const positiveBottomMarginMatch = content.match(
        /rootMargin\s*:\s*['"`]\s*-?\d+(?:px|%)?\s+-?\d+(?:px|%)?\s+\+?([1-9]\d*)(px|%)/
      );
      if (positiveBottomMarginMatch) {
        errors.push(
          `${rel}: IntersectionObserver 的底部 rootMargin 被设为了正数 (+${positiveBottomMarginMatch[1]}${positiveBottomMarginMatch[2]})，会导致入场动画在屏幕底边下方的盲区提前播完、人眼完全看不见！请改为负底部边距（如 "0px 0px -8% 0px"）或 threshold: 0.12`
        );
      }
    }

    if (
      ext === '.css' &&
      /prefers-reduced-motion\s*:\s*reduce[\s\S]{0,180}\*\s*\{[^}]*transition\s*:\s*none\s*!important/i.test(content)
    ) {
      errors.push(
        `${rel}: prefers-reduced-motion 下禁止使用通配符 "* { transition: none !important }" 一刀切杀死全站所有按钮悬停与交互过渡（在关闭了系统窗口动画的 Windows 电脑上会导致整站完全死板），仅针对 [data-reveal] 重置滚动位移即可`
      );
    }

    if (
      ext === '.css' &&
      /\.(?:source|mini|thumb)[^{]{0,40}\.player\s*\{[^}]{0,140}max-width\s*:\s*(?:1\d\d|2[0-5]\d)px/i.test(content)
    ) {
      errors.push(
        `${rel}: 禁止把带全套播放/进度/音量/全屏控件的 <video> 播放器硬塞进 <260px 的邮票小框里，请改用并排/切换宽舞台或简洁的参考封面缩略图胶囊`
      );
    }

    if (
      (ext === '.css' || ext === '.astro') &&
      /\[data-reveal\b/.test(content) &&
      /(?:opacity\s*:\s*0(?:\s|;|})|translate(?:Y|X|3d)\()/i.test(content) &&
      /\b(?:transition|animation)\s*:/i.test(content)
    ) {
      hasDesktopRevealCss = true;
    }

    if (
      rel === 'src/pages/index.astro' ||
      rel.startsWith('src/components/page-views/home/') ||
      rel.startsWith('components/home/')
    ) {
      const revealAttrs = content.match(/\bdata-reveal(?:\s*=|[\s>/>])/g) || [];
      homeRevealAttrCount += revealAttrs.length;
    }

    if (
      /@media\s*\(\s*max-width:\s*(?:767|768|1023)px\s*\)/.test(content) &&
      /prefers-reduced-motion:\s*reduce/.test(content)
    ) {
      hasMobileMotionDisableCss = true;
    }

    if (/<Play\b|<Pause\b|polygon\s+points=["']5[\s,]3|<path[^>]*M8\s+5v14l11-7/i.test(content)) {
      hasIconPlayControl = true;
    }

    // Collect all /media/... strings for disk existence verification
    const mediaRefRe = /["'`(](\/media\/[a-zA-Z0-9_./-]+)["'`)]/g;
    let m;
    while ((m = mediaRefRe.exec(content)) !== null) {
      referencedMediaPaths.add(m[1]);
    }

    // Track actual rendered display occurrences (<img src>, <video src>, CSS url()) to block cross-section/page reuse
    const displayHits = collectDisplayMediaOccurrences(content, ext);
    const isGuideZone = /pages\/guide\.astro|page-views\/guide|components\/guide/i.test(rel);
    const isHeroOnlyZone = /components\/home\/Hero/i.test(rel);
    const isToolWorkspaceZone = /generator-common|components\/home\/(?:Workspace|Studio|Tool)/i.test(rel);
    const isHomeBodyZone =
      /pages\/index\.astro|page-views\/home|components\/home\/(?!Hero|Workspace|Studio|Tool)/i.test(rel);

    const perFileExactPathCounts = new Map();
    for (const hit of displayHits) {
      if (hit.kind === 'css-url') {
        cssDisplayedStems.add(hit.stem);
      } else {
        perFileExactPathCounts.set(hit.path, (perFileExactPathCounts.get(hit.path) || 0) + 1);
        if (isGuideZone) guideDisplayedStems.add(hit.stem);
        else if (isHeroOnlyZone) heroDisplayedStems.add(hit.stem);
        else if (isToolWorkspaceZone) toolWorkspaceDisplayedStems.add(hit.stem);
        else if (isHomeBodyZone) homeBodyDisplayedStems.add(hit.stem);
      }
    }
    for (const [exactPath, count] of perFileExactPathCounts.entries()) {
      if (count > 1) {
        errors.push(
          `${rel} 内重复渲染了同一媒体文件 "${exactPath}" (${count} 次)！站点内每个展示位必须使用独立生成的专属素材，严禁共用`
        );
      }
    }

    // Check <video> tags outside protected profile/auth internals
    if (!rel.startsWith('components/profile/') && !rel.startsWith('components/auth/')) {
      const videoTagRe = /<video\b([\s\S]*?)>/gi;
      let vm;
      while ((vm = videoTagRe.exec(content)) !== null) {
        videoTagCount += 1;
        if (isHomeBodyZone) homeBodyVideoCount += 1;
        if (isGuideZone) guideVideoCount += 1;

        const attrs = vm[1];
        if (!/\bposter\s*=/.test(attrs)) {
          errors.push(`${rel} 存在未绑定首帧封面 (poster) 的 <video> 标签`);
        }
        if (/\bautoPlay\b|\bautoplay\b/.test(attrs) && !/desktop|isMobile|matchMedia|min-width/i.test(content)) {
          errors.push(
            `${rel} 中的 <video> 直接写死了无条件 autoPlay，未做移动端禁自动播放（移动端首屏及全站视频应仅展示封面点击播放）`
          );
        }
      }
    }
  }

  // Cross-zone, cross-page & CSS reuse checks
  for (const stem of heroDisplayedStems) {
    if (toolWorkspaceDisplayedStems.has(stem)) {
      errors.push(
        `跨模块共用素材违规：首屏 Hero 主视觉与第二模块生成工作台 (Generator/Workspace) 共用了同一媒体资产 "${stem}"！必须分别使用专属素材`
      );
    }
    if (homeBodyDisplayedStems.has(stem)) {
      errors.push(
        `跨模块共用素材违规：首屏 Hero 与首页正文模块共用了同一媒体资产 "${stem}"！`
      );
    }
  }
  for (const stem of toolWorkspaceDisplayedStems) {
    if (homeBodyDisplayedStems.has(stem)) {
      errors.push(
        `跨模块共用素材违规：生成工作台 (Generator/Workspace) 与首页正文模块共用了同一媒体资产 "${stem}"！`
      );
    }
  }
  for (const stem of guideDisplayedStems) {
    if (
      heroDisplayedStems.has(stem) ||
      toolWorkspaceDisplayedStems.has(stem) ||
      homeBodyDisplayedStems.has(stem)
    ) {
      errors.push(
        `跨页共用素材违规：指南页 (/guide) 与首页 (/) 共用了同一媒体资产 "${stem}"！全站所有模块与案例素材严禁共用`
      );
    }
  }
  for (const stem of cssDisplayedStems) {
    if (
      heroDisplayedStems.has(stem) ||
      toolWorkspaceDisplayedStems.has(stem) ||
      homeBodyDisplayedStems.has(stem) ||
      guideDisplayedStems.has(stem)
    ) {
      errors.push(
        `CSS 背景共用素材违规：样式表 url() 复用了页面内容区已使用的媒体资产 "${stem}"`
      );
    }
  }

  // Enforce Scheme B Hero vs. Second-Module #tool Workspace placement architecture
  if (requiredToolPlacement === 'second-module') {
    const heroCandidates = [
      path.join(root, 'components', 'home', 'Hero.tsx'),
      path.join(root, 'src', 'components', 'home', 'Hero.astro'),
      path.join(root, 'src', 'components', 'home', 'Hero.tsx'),
    ].filter((p) => existsSync(p));
    for (const hp of heroCandidates) {
      const heroSrc = readFileSync(hp, 'utf8');
      const heroRel = path.relative(root, hp).replaceAll('\\', '/');
      if (
        /<Generator\b|generator-common|\bid\s*=\s*["']tool["']|<textarea\b|type\s*=\s*["']file["']|<SelectTrigger\b/.test(
          heroSrc
        )
      ) {
        errors.push(
          `${heroRel} 违反 second-module 首屏架构门禁：当前站点首屏必须为纯视觉品牌/代表作舞台（H1 + Subtitle + 主视觉 + 跳向 #tool 的主 CTA），严禁在 Hero 组件内塞入 <Generator />、id="tool" 或表单输入控件！请将 #tool 表单工作台移至紧随 Hero 之后的第二模块。`
        );
      }
    }

    const homeEntryFiles = [
      path.join(root, 'src', 'pages', 'index.astro'),
      ...walkFiles(path.join(root, 'src', 'components', 'page-views', 'home')),
    ].filter((p) => existsSync(p));
    const homeEntrySrc = homeEntryFiles.map((f) => readFileSync(f, 'utf8')).join('\n');
    const combinedOpeningSrc = [
      ...heroCandidates.map((f) => readFileSync(f, 'utf8')),
      homeEntrySrc,
    ].join('\n');

    const heroTagIdx = homeEntrySrc.search(/<Hero\b|data-hero\b/i);
    const toolAnchorIdx = homeEntrySrc.search(/\bid\s*=\s*["']tool["']|<Generator\b/);
    if (toolAnchorIdx === -1 && !/\bid\s*=\s*["']tool["']/.test(combinedOpeningSrc)) {
      errors.push('首页缺少第二模块在线生成工作台锚点 (id="tool" / <Generator />)');
    } else if (heroTagIdx !== -1 && toolAnchorIdx !== -1 && toolAnchorIdx < heroTagIdx) {
      errors.push('首页模块顺序错误：生成工作台 (#tool / <Generator />) 必须位于首屏 <Hero /> 之后的第二模块，禁止排在 Hero 之前');
    }

    // Extract Hero source region (either dedicated Hero component(s) or markup before id="tool" / <Generator)
    const preToolMarkup =
      toolAnchorIdx > 0 ? homeEntrySrc.slice(0, toolAnchorIdx) : '';
    const heroInspectionSrc = `${heroCandidates.map((f) => readFileSync(f, 'utf8')).join('\n')}\n${preToolMarkup}`;
    if (!/<(?:video|img|Player|MediaStage|canvas)\b|\/media\//i.test(heroInspectionSrc)) {
      errors.push(
        'second-module 首屏 Hero 退化成了纯文字标题块（未检测到任何专属主视觉 <video> / <img>）：严禁把 Hero 砍成两行裸标题再紧贴 #tool 表单冒充两模块，Hero 首屏必须拥有独立的高冲击力主视觉舞台！'
      );
    }
    if (!/href\s*=\s*["'`]\/?#tool\b|scrollIntoView|getElementById\(\s*['"]tool['"]\s*\)/i.test(heroInspectionSrc)) {
      errors.push(
        'second-module 首屏 Hero 缺少指向第二模块工作台的主行动按钮（Primary CTA -> /#tool 或 #tool 平滑滚动触发）'
      );
    }
  }

  if (detectedWidthTiers.size < 2) {
    errors.push(
      `页面空间跨度过于单一（仅检测到 [${[...detectedWidthTiers].join(', ') || 'max-w-7xl'}]）：严禁把全页所有模块写死成单一宽度，请至少交替组合 2 种以上不同跨度层级（如 100vw 全出血 + 1440-1720px 宽舞台 + 聚焦阅读宽度）`
    );
  }
  if (!hasIntersectionObserverReveal) {
    errors.push('缺少桌面端模块即将进入视口时的 IntersectionObserver 预触发入场动画机制');
  }
  if (!hasDesktopRevealCss) {
    errors.push(
      '缺少桌面端 [data-reveal] 的真实入场初始态与过渡样式（需包含 opacity: 0 / transform 位移与 transition 过渡，不能只有移动端关闭规则而桌面端完全静止）'
    );
  }
  if (homeRevealAttrCount < 3) {
    errors.push(
      `首页主要模块未真正挂载入场动效（当前仅检测到 ${homeRevealAttrCount} 处 data-reveal，至少需 >= 3 个模块/区域）：不能只在脚本里写空的 IntersectionObserver 占位`
    );
  }
  if (!hasMobileMotionDisableCss) {
    errors.push('缺少移动端 (<768px) 及 prefers-reduced-motion 关闭模块入场动画的样式保障');
  }
  if (videoTagCount > 0 && !hasIconPlayControl) {
    errors.push('视频播放器缺少统一的纯矢量 Icon 播放/暂停图标控件 (<Play> / <Pause> SVG)');
  }

  // Ban raw native <select> in custom generator/page TSX components when components/ui/select.tsx exists
  if (existsSync(path.join(root, 'components', 'ui', 'select.tsx'))) {
    for (const file of sourceFiles) {
      const rel = path.relative(root, file).replaceAll('\\', '/');
      if (!rel.endsWith('.tsx')) continue;
      if (rel.startsWith('components/ui/')) continue;
      const content = readFileSync(file, 'utf8');
      if (/<select(?:\s|>)/.test(content)) {
        errors.push(
          `${rel} 使用了原生 <select> 下拉框；请改用模板组件库 @/components/ui/select（及其他 @/components/ui/* 表单组件）以保证聚焦态与下拉质感`
        );
      }
    }
  }

  // Enforce playable video presence & full distinct media count when copyPayload is present
  if (copyPayload?.pages) {
    const homeMods = copyPayload.pages.home?.modules || [];
    const showcaseCount = homeMods.find((m) => m.moduleId === 'showcase')?.showcaseCases?.length || 0;
    const kfCount = homeMods.find((m) => m.moduleId === 'key-features')?.items?.length || 0;
    const hasHowTo = homeMods.some((m) => m.moduleId === 'how-to-use');
    const guideExCount = copyPayload.pages.guide?.promptExamples?.length || 0;

    if (isVideoProduct) {
      if ((showcaseCount > 0 || kfCount > 0) && homeBodyVideoCount < 1) {
        errors.push(
          '视频类站点的首页正文区 (Showcase / Key Features) 未挂载任何真实可播放的 <video> 元素（严禁降级为纯静态 <img> 图片）'
        );
      }
      if (guideExCount > 0 && guideVideoCount < 1) {
        errors.push(
          '视频类站点的 /guide 实操案例区未挂载真实可播放的最终结果 <video> 元素'
        );
      }
    }

    const distinctReferencedStems = new Set([...referencedMediaPaths].map(normalizeAssetStem));
    const baseLeadSlots = requiredToolPlacement === 'second-module' ? 2 : 1;
    const expectedMinStems = baseLeadSlots + showcaseCount + kfCount + (hasHowTo ? 3 : 0) + guideExCount;
    if (distinctReferencedStems.size < expectedMinStems) {
      errors.push(
        `全站独立定制媒体数量不足：按文案与首屏架构（${requiredToolPlacement === 'second-module' ? 'Hero 主视觉 + 第二模块 #tool 工作台' : 'Hero'} + Showcase ${showcaseCount}项 + Key Features ${kfCount}项 + How to Use ${hasHowTo ? 3 : 0}步 + Guide ${guideExCount}案）至少需 ${expectedMinStems} 套互不共用的独立媒体，当前仅引用 ${distinctReferencedStems.size} 套`
      );
    }
  }

  for (const mediaUrl of referencedMediaPaths) {
    const diskPath = path.join(root, 'public', mediaUrl.replace(/^\/+/, ''));
    if (!existsSync(diskPath)) {
      errors.push(`代码引用的本地媒体文件不存在: public${mediaUrl}`);
    } else if (statSync(diskPath).size === 0) {
      errors.push(`代码引用的本地媒体文件为 0 字节空文件: public${mediaUrl}`);
    }
  }

  // 7. Ban magazine/newspaper serif fonts in globals.css & enforce /guide left sticky index + Python brand/share gate on real sites
  const globalsCssPath = path.join(root, 'src', 'styles', 'globals.css');
  if (existsSync(globalsCssPath)) {
    const cssSrc = readFileSync(globalsCssPath, 'utf8');
    const bannedMagazineFont = cssSrc.match(/\b(?:Playfair\s+Display|Cormorant(?:\s+Garamond)?|Libre\s+Bodoni|Newsreader|EB\s+Garamond|Source\s+Serif)\b/i);
    if (bannedMagazineFont) {
      errors.push(
        `src/styles/globals.css 使用了杂志/报纸衬线字体 ("${bannedMagazineFont[0]}")；SaaS 独立站严禁采用杂志印刷风，请改用现代无衬线科技/工作室字体`
      );
    }
    if (/\b(?:html|body)\b[^{]*\{[^}]*overflow-x\s*:\s*hidden/i.test(cssSrc)) {
      errors.push(
        'src/styles/globals.css 在 html/body 上使用了 overflow-x: hidden，这会导致全站 position: sticky（如 /guide 左侧吸顶目录）彻底失效！请改为 overflow-x: clip。'
      );
    }
  }

  if (!skipTemplateScripts) {
    // Anti-homogenization layout variety check (prevent Codex / lazy builds from stamping every section as an identical 3-card grid)
    if (copyPayload?.pages?.home?.modules?.length >= 7) {
      const homeOnlyFiles = [
        path.join(root, 'src', 'pages', 'index.astro'),
        ...walkFiles(path.join(root, 'src', 'components', 'page-views', 'home')),
        ...walkFiles(path.join(root, 'components', 'home')),
      ].filter((f) => existsSync(f));
      const homeUiSrc = homeOnlyFiles.map((f) => readFileSync(f, 'utf8')).join('\n');
      const structuralPatterns = new Set();
      if (/lg:col-span-(?:5|7|8|4)|md:col-span-(?:5|7|8|4)/.test(homeUiSrc)) structuralPatterns.add('asymmetric-bento');
      if (/<table\b/.test(homeUiSrc)) structuralPatterns.add('comparison-spec-table');
      if (/<details\b|Accordion/i.test(homeUiSrc)) structuralPatterns.add('progressive-disclosure-faq');
      if (/data-howto-visual=/.test(homeUiSrc)) structuralPatterns.add('coded-workflow-diagrams');
      if (/navigator\.clipboard|Copy\b/.test(homeUiSrc)) structuralPatterns.add('interactive-prompt-cards');
      if (structuralPatterns.size < 3) {
        errors.push(
          `首页版式结构过于单调同质化（仅检测到 [${[...structuralPatterns].join(', ') || 'uniform-grid'}]）：至少需组合 >= 3 种差异化空间与交互结构（如非对称 Bento 跨列 lg:col-span-7/5、对比参数表 <table>、三步编码 UI 流程图 data-howto-visual、一键复制 Prompt 卡片、折叠手风琴 FAQ <details>），严禁全页平铺千篇一律的等宽三列卡片！`
        );
      }
    }

    if (copyPayload?.pages?.home?.modules?.some((m) => m.moduleId === 'how-to-use')) {
      const homeFiles = [
        path.join(root, 'src', 'pages', 'index.astro'),
        ...walkFiles(path.join(root, 'src', 'components', 'page-views', 'home')),
        ...walkFiles(path.join(root, 'components', 'home')),
      ].filter((f) => existsSync(f));
      const combinedHomeSrc = homeFiles.map((f) => readFileSync(f, 'utf8')).join('\n');
      const howToStepMarkers = combinedHomeSrc.match(/data-howto-step=/g) || [];
      const hasDynamicHowToStep = /data-howto-step=\{/.test(combinedHomeSrc);
      const howToVisualMarkers = combinedHomeSrc.match(/data-howto-visual=/g) || [];
      const hasDynamicHowToVisual = /data-howto-visual=\{/.test(combinedHomeSrc);
      if (howToStepMarkers.length < 3 && !hasDynamicHowToStep) {
        errors.push(
          '首页 How to Use 模块缺少三步工作流卡片标记 (data-howto-step="1/2/3")：严禁只摆 3 张与下方步骤文案脱节的满幅静物照片'
        );
      }
      if (howToVisualMarkers.length < 3 && !hasDynamicHowToVisual) {
        errors.push(
          '首页 How to Use 模块缺少三步 UI 示意图画布标记 (data-howto-visual="1/2/3")：每步必须渲染「浅色画布 + 居中编码 SaaS UI 示意图 + 内嵌缩略图」，严禁在裸图上方只贴一行文字眉标敷衍'
        );
      }

      // Isolate ONLY the How-to-Use visual blocks (never match Prompt/Generate/Download from Hero or other sections!)
      const visualBlocks = extractBalancedAttrBlocks(combinedHomeSrc, 'data-howto-visual');
      const blockByStep = new Map();
      for (const b of visualBlocks) {
        if (/^[123]$/.test(b.attrValue)) blockByStep.set(b.attrValue, b.inner);
      }

      if (blockByStep.size >= 3) {
        const v1 = blockByStep.get('1') || '';
        const v2 = blockByStep.get('2') || '';
        const v3 = blockByStep.get('3') || '';
        const missingParts = [];
        if (!/\bPrompt\b/i.test(v1)) {
          missingParts.push('Step 1 visual 块内缺少 Prompt 输入框 UI');
        }
        if (
          !/\b(?:1:1|3:4|4:3|16:9|9:16|1K|2K|4K|720p|1080p|4s|5s|10s)\b/i.test(v2) ||
          !/\bGenerate\b/i.test(v2)
        ) {
          missingParts.push('Step 2 visual 块内缺少比例/参数选择器与 Generate 按钮 UI');
        }
        if (!/\b(?:Download|Export|Save)\b/i.test(v3) || !/<svg\b/i.test(v3)) {
          missingParts.push('Step 3 visual 块内缺少 Download/Export 按钮与箭头/文件夹 SVG 流程 UI');
        }
        if (missingParts.length > 0) {
          errors.push(
            `首页 How to Use 示意图块内容不达标（${missingParts.join('；')}）：必须在 data-howto-visual="1/2/3" 各自内部绘制真实 HTML/CSS/SVG 产品操作示意图，禁止只放 3 张满幅裸图`
          );
        }
      } else if (!hasDynamicHowToVisual) {
        errors.push(
          '首页 How to Use 缺少完整的 data-howto-visual="1"、"2"、"3" 三个独立示意图区块（严禁拿整页其他区域控件充数）'
        );
      }
    }

    const guidePagePath = path.join(root, 'src', 'pages', 'guide.astro');
    if (existsSync(guidePagePath)) {
      const guideFiles = [
        guidePagePath,
        ...walkFiles(path.join(root, 'src', 'components', 'page-views', 'guide')),
      ];
      const combinedGuideSrc = guideFiles.map((f) => readFileSync(f, 'utf8')).join('\n');
      const hasStickyAside = /<aside\b[\s\S]*?sticky/i.test(combinedGuideSrc) || /sticky[\s\S]*?<nav\b/i.test(combinedGuideSrc);
      const staticAnchorMatches = combinedGuideSrc.match(/href=["']#[a-z0-9][a-z0-9_-]*["']/gi) || [];
      const hasDynamicTocMap =
        /href=\{\s*`#\$\{[^}]+\}`\s*\}/.test(combinedGuideSrc) &&
        (combinedGuideSrc.match(/\bid\s*:\s*['"][a-z0-9][a-z0-9_-]*['"]/gi) || []).length >= 5;
      if (!hasStickyAside || (staticAnchorMatches.length < 5 && !hasDynamicTocMap)) {
        errors.push(
          '指南页 /guide 缺少桌面端左侧常驻章节索引导航栏（需包含带 sticky 定位的左侧 <aside>/<nav> 目录及 >= 5 个页面内 #section 章节跳转锚点，禁止做成无目录的营销卡片堆）'
        );
      }
    }

    const brandSharePy = path.resolve(
      path.dirname(fileURLToPath(import.meta.url)),
      '..',
      '..',
      'media-asset',
      'scripts',
      'configure-brand-share.py'
    );
    if (!existsSync(brandSharePy)) {
      errors.push('缺少品牌分享图校验脚本 configure-brand-share.py');
    } else {
      const pyBin = process.platform === 'win32' ? 'python' : 'python3';
      try {
        execFileSync(pyBin, [brandSharePy, '--project', root, '--verify', '--json'], {
          cwd: root,
          encoding: 'utf8',
          windowsHide: true,
          stdio: ['ignore', 'pipe', 'pipe'],
        });
      } catch (err) {
        const rawOut = String(err.stdout || '').trim();
        let parsedErr = null;
        try {
          parsedErr = rawOut ? JSON.parse(rawOut) : null;
        } catch {
          parsedErr = null;
        }
        if (parsedErr && Array.isArray(parsedErr.errors) && parsedErr.errors.length > 0) {
          for (const be of parsedErr.errors) {
            errors.push(`[品牌图标与谷歌分享检测] ${be}`);
          }
        } else {
          const detail = (err.stderr || err.stdout || err.message || '').trim();
          errors.push(`品牌图标与谷歌分享 Python 检测未通过: ${detail}`);
        }
      }
    }

    for (const scriptRel of ['scripts/verify-standards.mjs', 'scripts/verify-islands-architecture.mjs']) {
      const fullScript = path.join(root, scriptRel);
      if (existsSync(fullScript)) {
        try {
          execFileSync(process.execPath, [fullScript], {
            cwd: root,
            encoding: 'utf8',
            windowsHide: true,
            stdio: ['ignore', 'pipe', 'pipe'],
          });
        } catch (err) {
          const detail = (err.stderr || err.stdout || err.message || '').trim();
          errors.push(`模板工程规范脚本 ${scriptRel} 未通过: ${detail}`);
        }
      }
    }
  }

  return {
    ok: errors.length === 0,
    errors,
    warnings,
    stats: {
      referencedMediaCount: referencedMediaPaths.size,
      videoTagCount,
      widthTiers: [...detectedWidthTiers],
      hasIntersectionObserverReveal,
      hasDesktopRevealCss,
      homeRevealAttrCount,
      hasMobileMotionDisableCss,
    },
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { values } = parseArgs({
    options: {
      project: { type: 'string' },
      'skip-template-scripts': { type: 'boolean', default: false },
      json: { type: 'boolean', default: false },
    },
  });
  if (!values.project) {
    console.error('用法: node validate-ui-delivery.mjs --project <target-project>');
    process.exit(1);
  }
  const report = validateUiDelivery({
    projectDir: values.project,
    skipTemplateScripts: values['skip-template-scripts'],
  });
  if (values.json) {
    console.log(JSON.stringify(report, null, 2));
  } else if (report.ok) {
    console.log(
      `=== 第四阶段界面与媒资独占交付校验通过（独立媒体文件 ${report.stats.referencedMediaCount} 项，视频容器 ${report.stats.videoTagCount} 处，空间跨度层级: ${report.stats.widthTiers.join('+')}） ===`
    );
    for (const w of report.warnings) console.warn(`  [WARN] ${w}`);
  } else {
    console.error('=== 第四阶段界面与媒资交付校验未通过 ===');
    for (const e of report.errors) console.error(`  [ERROR] ${e}`);
    process.exit(1);
  }
}
