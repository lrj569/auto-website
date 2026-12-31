#!/usr/bin/env node
/**
 * Headless Playwright Rendered-UI Verification Gate
 *
 * Launches local Astro dev preview (or attaches to --url), runs real rendered DOM
 * geometry & scroll-reveal motion checks, and saves section PNG screenshots into
 * <target-project>/.site-workspace/ui-review/ for mandatory visual inspection.
 */
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { ensurePlaywrightCore } from '../../google-oauth/scripts/create-oauth-client.mjs';
import { extractPrimaryKeywordTerm, measureExactKeywordDensity } from '../../seo-copywriter/scripts/validate-copy-docs.mjs';

export function evaluateRenderedDomReport(snapshot, { expectedToolPlacement = null } = {}) {
  const errors = [];
  const warnings = [];

  // 0. Scheme B Hero vs. Second-Module #tool Workspace rendered DOM geometry check
  if (expectedToolPlacement === 'second-module' && snapshot.heroToolGeometry) {
    const g = snapshot.heroToolGeometry;
    if (!g.hasToolId) {
      errors.push('渲染页面未检测到 id="tool" 在线生成工作台模块。');
    } else {
      if (g.toolContainsH1 || g.heroContainsTool) {
        errors.push(
          'second-module 首屏架构违规：首屏 Hero (<h1>) 与 #tool 生成工作台仍被包裹在同一容器内，必须拆分为上下两个独立模块（第一模块纯视觉 Hero，第二模块独立 #tool 工作台）。'
        );
      }
      if (g.heroHasFormControls) {
        errors.push(
          'second-module 首屏 Hero 内检出表单输入控件（textarea / file / select / form）：首屏严禁放置生成表单，表单必须下移至第二模块 #tool。'
        );
      }
      if (!g.heroHasVisualMedia) {
        errors.push(
          'second-module 首屏 Hero 未渲染可见的主视觉媒体（<video> 或 <img>）：严禁把 Hero 做成纯文字短标题再把 #tool 表单顶在首屏中央。'
        );
      }
      if (!g.heroHasToolCta) {
        errors.push(
          'second-module 首屏 Hero 缺少可见的主行动按钮（Primary CTA -> /#tool），访客无法从首屏一键滚至第二模块工作台。'
        );
      }
      if (typeof g.toolTop === 'number' && g.toolTop < 420) {
        errors.push(
          `second-module 桌面端 (1440x900) #tool 工作台位置过高（距离视口顶部仅 ${g.toolTop}px，要求 >= 420px）：首屏 Hero 必须呈现舒展完整的主视觉舞台，#tool 应作为第二模块位于 Hero 下方。`
        );
      }
    }
  }

  // 1. Broken images
  const brokenImages = (snapshot.images || []).filter((img) => !img.ok);
  if (brokenImages.length > 0) {
    errors.push(
      `页面存在 ${brokenImages.length} 张未加载成功或裂图 (naturalWidth=0): ${brokenImages
        .slice(0, 5)
        .map((i) => i.src)
        .join(', ')}`
    );
  }

  // 2. How to Use real geometry + per-step UI content check
  const howToVisuals = snapshot.howToVisuals || [];
  if (snapshot.hasHowToSection && howToVisuals.length < 3) {
    errors.push(`渲染页面 How to Use 缺少 3 个可见的 [data-howto-visual] 示意图容器（当前 ${howToVisuals.length} 个）。`);
  }
  for (const item of howToVisuals) {
    const step = String(item.step || '');
    const ratio = Number(item.maxImgAreaRatio || 0);
    const text = String(item.text || '').trim();
    if (ratio > 0.72 && text.length < 12) {
      errors.push(
        `How to Use Step ${step} 示意图退化为满幅裸图（单张 <img> 占容器面积 ${Math.round(ratio * 100)}% 且几乎无编码 UI 控件文字）：必须呈现居中 SaaS UI 示意图 + 内嵌小缩略图。`
      );
    }
    if (step === '1' && !/\bPrompt\b/i.test(text)) {
      errors.push('How to Use Step 1 渲染画面内未检测到可读的 "Prompt" 输入框 UI 文案。');
    }
    if (
      step === '2' &&
      (!/\b(?:1:1|3:4|4:3|16:9|9:16|1K|2K|4K|720p|1080p|4s|5s|10s)\b/i.test(text) || !/\bGenerate\b/i.test(text))
    ) {
      errors.push('How to Use Step 2 渲染画面内未检测到可读的比例/参数选项或 "Generate" 按钮 UI。');
    }
    if (step === '3' && (!/\b(?:Download|Export|Save)\b/i.test(text) || Number(item.svgCount || 0) < 1)) {
      errors.push('How to Use Step 3 渲染画面内未检测到可读的 "Download/Export" 按钮或流程 SVG 图标。');
    }
  }

  // 3. Real desktop scroll-reveal motion check
  const reveal = snapshot.revealMotion || {};
  if (Number(reveal.totalCount || 0) < 3) {
    errors.push(`桌面端渲染页面仅找到 ${reveal.totalCount || 0} 个 [data-reveal] 模块（至少需 >= 3 个）。`);
  } else {
    if (Number(reveal.hiddenBeforeScrollCount || 0) === 0) {
      warnings.push(
        '滚动前未检测到处于初始隐藏/位移态的屏下 [data-reveal] 元素：请检查桌面端 [data-reveal] 初始 opacity/transform 样式是否真实生效。'
      );
    }
    if (Number(reveal.visibleAfterScrollCount || 0) < Math.min(3, Number(reveal.totalCount || 0))) {
      errors.push(
        `滚动后 [data-reveal] 未正常显现（总计 ${reveal.totalCount} 个，滚动后仅 ${reveal.visibleAfterScrollCount} 个可见），请检查 IntersectionObserver 触发逻辑。`
      );
    }
  }

  // 4. Rendered full-page primary keyword density & word-count check (matches browser SEO density plugins: count / bodywords)
  const kw = snapshot.keywordDensity;
  if (kw && kw.term && kw.totalWords >= 800) {
    const pct = (kw.density * 100).toFixed(2);
    if (kw.density < 0.019) {
      errors.push(
        `浏览器渲染首页核心主词 "${kw.term}" 密度过低：仅 ${pct}%（${kw.count} 次 / 整页 ${kw.totalWords} 词），低于 1.9% 渲染密度门槛（目标 2.1%–3.0%）。请收紧冗余 UI/长句分母并在可见标题、卡片与 FAQ 中自然补足精确主词 "${kw.term}"。`
      );
    } else if (kw.density > 0.038) {
      errors.push(
        `浏览器渲染首页核心主词 "${kw.term}" 密度过高：达 ${pct}%（${kw.count} 次 / 整页 ${kw.totalWords} 词），超出 3.8% 安全上限，请减少按钮/角标中的机械堆砌。`
      );
    }
  }

  // 5. /guide desktop sticky TOC & live scroll-spy verification (when guideToc snapshot is collected)
  const guideToc = snapshot.guideToc;
  if (guideToc && guideToc.checked) {
    if (!guideToc.hasAside) {
      errors.push('指南页 /guide 桌面端未渲染可见的左侧目录 <aside> 容器。');
    } else if (!guideToc.stickyPinned) {
      errors.push(
        `指南页 /guide 左侧索引导航滚动时未能固定吸顶（scrollY=900 时 top=${guideToc.asideTopMid}px，scrollY=2200 时 top=${guideToc.asideTopDeep}px）：请确保 html/body 使用 overflow-x: clip 且 lg:sticky lg:top-24 lg:self-start 直接挂在 <aside> 元素上。`
      );
    }
    if (guideToc.hasAside && !guideToc.scrollSpyChanged) {
      errors.push(
        `指南页 /guide 左侧索引导航滚动时未实时切换高亮状态（顶部高亮="${guideToc.activeTop}"，滚至深处仍为="${guideToc.activeDeep}"）：请使用 scroll + requestAnimationFrame 更新活动章节高亮并标记 aria-current="location"。`
      );
    }
  }

  return { ok: errors.length === 0, errors, warnings };
}

async function waitForHttpReady(url, timeoutMs = 45_000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(url);
      if (res.ok) return true;
    } catch {
      // retry until dev server binds
    }
    await new Promise((r) => setTimeout(r, 600));
  }
  throw new Error(`等待本地预览服务就绪超时 (${url})。`);
}

function startAstroDevServer(projectDir, port) {
  const bin = process.platform === 'win32' ? (process.env.ComSpec || 'cmd.exe') : 'npx';
  const args =
    process.platform === 'win32'
      ? ['/d', '/s', '/c', `npx.cmd astro dev --host 127.0.0.1 --port ${port}`]
      : ['astro', 'dev', '--host', '127.0.0.1', '--port', String(port)];
  return spawn(bin, args, {
    cwd: projectDir,
    stdio: ['ignore', 'pipe', 'pipe'],
    windowsHide: true,
  });
}

export async function verifyRenderedUi({
  projectDir,
  url = null,
  port = 4329,
  homeDir = os.homedir(),
} = {}) {
  const root = path.resolve(projectDir);
  const reviewDir = path.join(root, '.site-workspace', 'ui-review');
  mkdirSync(reviewDir, { recursive: true });

  let expectedToolPlacement = null;
  const statePath = path.join(root, '.site-workspace', 'site-state.json');
  if (existsSync(statePath)) {
    try {
      const state = JSON.parse(readFileSync(statePath, 'utf8'));
      if (state?.slug) {
        const dsPath = path.join(root, '.site-workspace', 'design', `${state.slug}-design-system.json`);
        const cpPath = path.join(root, '.site-workspace', 'design', `${state.slug}-copy-payload.json`);
        const ds = existsSync(dsPath) ? JSON.parse(readFileSync(dsPath, 'utf8')) : null;
        const cp = existsSync(cpPath) ? JSON.parse(readFileSync(cpPath, 'utf8')) : null;
        expectedToolPlacement =
          ds?.layoutArchitecture?.heroToolPlacement ||
          (cp?.keywordKind && /^(?:model|mixed)$/i.test(cp.keywordKind) ? 'second-module' : null);
      }
    } catch {
      expectedToolPlacement = null;
    }
  }

  let serverProc = null;
  const targetUrl = url || `http://127.0.0.1:${port}/`;

  try {
    if (!url) {
      serverProc = startAstroDevServer(root, port);
      await waitForHttpReady(targetUrl);
    }

    const pwEntry = ensurePlaywrightCore({ homeDir, autoInstall: true });
    const pw = await import(pathToFileURL(pwEntry).href);
    const chromium = pw.chromium || pw.default?.chromium;
    const browser = await chromium.launch({ channel: 'chrome', headless: true });

    try {
      const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: 'no-preference' });
      await page.goto(targetUrl, { waitUntil: 'networkidle', timeout: 45_000 });
      await page.waitForTimeout(600);

      // Measure below-fold reveal initial state AND top-of-page Hero vs. #tool geometry BEFORE scrolling
      const beforeScroll = await page.evaluate(() => {
        const vh = window.innerHeight;
        const els = [...document.querySelectorAll('[data-reveal]')];
        let hiddenBeforeScrollCount = 0;
        for (const el of els) {
          const rect = el.getBoundingClientRect();
          if (rect.top > vh * 0.95) {
            const cs = getComputedStyle(el);
            if (parseFloat(cs.opacity) < 0.99 || (cs.transform && cs.transform !== 'none')) {
              hiddenBeforeScrollCount += 1;
            }
          }
        }

        const h1 = document.querySelector('h1');
        const tool = document.getElementById('tool');
        const mainEl = document.querySelector('main');
        let heroContainer = h1 ? h1.closest('[data-hero], section, header') || h1.parentElement : null;
        if (heroContainer && (heroContainer === document.body || heroContainer === mainEl)) {
          heroContainer = h1?.parentElement || null;
        }
        const heroContainsTool = Boolean(heroContainer && tool && heroContainer.contains(tool));
        const toolContainsH1 = Boolean(tool && h1 && tool.contains(h1));
        const heroMediaEls = heroContainer
          ? [...heroContainer.querySelectorAll('video, img, canvas')].filter((el) => {
              if (tool && tool.contains(el)) return false;
              const r = el.getBoundingClientRect();
              return r.width >= 120 && r.height >= 80;
            })
          : [];
        const heroFormControls = heroContainer
          ? [...heroContainer.querySelectorAll('textarea, input[type="file"], [role="combobox"], form')].filter(
              (el) => !tool || !tool.contains(el)
            )
          : [];
        const heroToolCtas = heroContainer
          ? [...heroContainer.querySelectorAll('a, button')].filter((el) => {
              if (tool && tool.contains(el)) return false;
              const href = el.getAttribute('href') || '';
              const target = el.getAttribute('data-target') || '';
              const r = el.getBoundingClientRect();
              return (/#tool\b/i.test(href) || /#tool\b/i.test(target)) && r.width > 0 && r.height > 0;
            })
          : [];

        return {
          totalCount: els.length,
          hiddenBeforeScrollCount,
          heroToolGeometry: {
            hasToolId: Boolean(tool),
            toolContainsH1,
            heroContainsTool,
            heroHasFormControls: heroFormControls.length > 0,
            heroHasVisualMedia: heroMediaEls.length > 0,
            heroHasToolCta: heroToolCtas.length > 0,
            h1Top: h1 ? Math.round(h1.getBoundingClientRect().top) : null,
            toolTop: tool ? Math.round(tool.getBoundingClientRect().top) : null,
          },
        };
      });

      // Scroll smoothly through the entire page to trigger IntersectionObserver reveals
      await page.evaluate(async () => {
        const step = Math.max(400, Math.floor(window.innerHeight * 0.7));
        for (let y = 0; y <= document.body.scrollHeight; y += step) {
          window.scrollTo(0, y);
          await new Promise((r) => setTimeout(r, 180));
        }
        window.scrollTo(0, document.body.scrollHeight);
        await new Promise((r) => setTimeout(r, 350));
      });

      const snapshot = await page.evaluate((before) => {
        const images = [...document.querySelectorAll('img')]
          .filter((img) => {
            const r = img.getBoundingClientRect();
            return r.width > 0 && r.height > 0;
          })
          .map((img) => ({
            src: img.getAttribute('src') || '',
            ok: img.complete && img.naturalWidth > 0,
            width: Math.round(img.getBoundingClientRect().width),
            height: Math.round(img.getBoundingClientRect().height),
          }));

        const visualEls = [...document.querySelectorAll('[data-howto-visual]')];
        const howToVisuals = visualEls.map((el) => {
          const box = el.getBoundingClientRect();
          const boxArea = Math.max(1, box.width * box.height);
          const imgs = [...el.querySelectorAll('img')];
          let maxImgAreaRatio = 0;
          for (const img of imgs) {
            const ir = img.getBoundingClientRect();
            maxImgAreaRatio = Math.max(maxImgAreaRatio, (ir.width * ir.height) / boxArea);
          }
          return {
            step: el.getAttribute('data-howto-visual') || '',
            maxImgAreaRatio: Number(maxImgAreaRatio.toFixed(3)),
            text: (el.innerText || '').trim(),
            svgCount: el.querySelectorAll('svg').length,
          };
        });

        const revealEls = [...document.querySelectorAll('[data-reveal]')];
        const visibleAfterScrollCount = revealEls.filter((el) => parseFloat(getComputedStyle(el).opacity) >= 0.95).length;

        return {
          images,
          hasHowToSection:
            visualEls.length > 0 ||
            Boolean(document.querySelector('[data-howto-step]')) ||
            /How to Use/i.test(document.body.innerText || ''),
          howToVisuals,
          heroToolGeometry: before.heroToolGeometry,
          revealMotion: {
            totalCount: before.totalCount,
            hiddenBeforeScrollCount: before.hiddenBeforeScrollCount,
            visibleAfterScrollCount,
          },
          fullVisibleText: (() => {
            // Open closed <details> temporarily in clone/measurement or collect full visible + summary/details text like SEO extensions do
            const clone = document.body.cloneNode(true);
            for (const s of clone.querySelectorAll('script, style, noscript, svg')) s.remove();
            for (const d of clone.querySelectorAll('details')) d.setAttribute('open', '');
            return clone.textContent || '';
          })(),
        };
      }, beforeScroll);

      const statePath = path.join(root, '.site-workspace', 'site-state.json');
      if (existsSync(statePath)) {
        const st = JSON.parse(readFileSync(statePath, 'utf8'));
        const primaryTerm = extractPrimaryKeywordTerm({
          keyword: st.primaryKeyword || st.keyword || '',
          brand_name: st.brandName || '',
        });
        if (primaryTerm && snapshot.fullVisibleText) {
          snapshot.keywordDensity = measureExactKeywordDensity(snapshot.fullVisibleText, primaryTerm);
        }
      }
      delete snapshot.fullVisibleText;

      // Capture review screenshots
      const screenshots = {};
      const fullPath = path.join(reviewDir, 'home-full.png');
      await page.evaluate(() => window.scrollTo(0, 0));
      await page.waitForTimeout(200);
      await page.screenshot({ path: fullPath, fullPage: true });
      screenshots.homeFull = fullPath;

      const howToSection = page.locator('section:has([data-howto-step]), section:has([data-howto-visual])').first();
      if (await howToSection.isVisible().catch(() => false)) {
        const howToPath = path.join(reviewDir, 'how-to-use.png');
        await howToSection.screenshot({ path: howToPath });
        screenshots.howToUse = howToPath;
      }

      const keyFeaturesSection = page.locator('section', { hasText: /Key Features/i }).first();
      if (await keyFeaturesSection.isVisible().catch(() => false)) {
        const kfPath = path.join(reviewDir, 'key-features.png');
        await keyFeaturesSection.screenshot({ path: kfPath });
        screenshots.keyFeatures = kfPath;
      }

      // Live /guide sticky TOC & scroll-spy check (when src/pages/guide.astro exists)
      if (existsSync(path.join(root, 'src', 'pages', 'guide.astro'))) {
        try {
          const guideUrl = new URL('/guide', targetUrl).toString();
          await page.goto(guideUrl, { waitUntil: 'networkidle', timeout: 30_000 });
          await page.waitForTimeout(450);

          const sampleGuideState = () =>
            page.evaluate(() => {
              const aside = document.querySelector('aside');
              const asideVisible = Boolean(aside && aside.getBoundingClientRect().width > 0);
              const asideTop = asideVisible ? Math.round(aside.getBoundingClientRect().top) : null;
              const links = [...document.querySelectorAll('aside nav a[href^="#"]')];
              const activeLink =
                links.find((a) => a.getAttribute('aria-current') === 'location') ||
                links.find((a) => /font-semibold|font-bold|active|text-\[#60A5FA\]/i.test(a.className || ''));
              return {
                hasAside: asideVisible,
                asideTop,
                activeHref: activeLink?.getAttribute('href') || null,
                scrollHeight: document.documentElement.scrollHeight,
              };
            });

          await page.evaluate(() => window.scrollTo(0, 0));
          await page.waitForTimeout(250);
          const topSnap = await sampleGuideState();

          const midY = Math.min(900, Math.max(0, topSnap.scrollHeight - 950));
          await page.evaluate((y) => window.scrollTo(0, y), midY);
          await page.waitForTimeout(350);
          const midSnap = await sampleGuideState();

          const deepY = Math.min(2600, Math.max(midY, topSnap.scrollHeight - 900));
          await page.evaluate((y) => window.scrollTo(0, y), deepY);
          await page.waitForTimeout(350);
          const deepSnap = await sampleGuideState();

          const stickyPinned =
            midSnap.asideTop !== null &&
            deepSnap.asideTop !== null &&
            midSnap.asideTop >= 0 &&
            midSnap.asideTop <= 180 &&
            Math.abs(midSnap.asideTop - deepSnap.asideTop) <= 12;

          snapshot.guideToc = {
            checked: true,
            hasAside: topSnap.hasAside,
            asideTopMid: midSnap.asideTop,
            asideTopDeep: deepSnap.asideTop,
            stickyPinned,
            activeTop: topSnap.activeHref,
            activeDeep: deepSnap.activeHref,
            scrollSpyChanged: Boolean(topSnap.activeHref && deepSnap.activeHref && topSnap.activeHref !== deepSnap.activeHref),
          };
        } catch {
          // Do not fail home check if /guide route is unreachable in custom --url harness
        }
      }

      const evaluation = evaluateRenderedDomReport(snapshot, { expectedToolPlacement });
      return { ...evaluation, expectedToolPlacement, url: targetUrl, screenshots, snapshot };
    } finally {
      await browser.close().catch(() => {});
    }
  } finally {
    if (serverProc && !serverProc.killed) {
      serverProc.kill();
    }
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { values } = parseArgs({
    options: {
      project: { type: 'string' },
      url: { type: 'string' },
      port: { type: 'string', default: '4329' },
      json: { type: 'boolean', default: false },
    },
  });
  if (!values.project || !existsSync(values.project)) {
    console.error('用法: node verify-rendered-ui.mjs --project <target-project> [--url http://127.0.0.1:4321] [--json]');
    process.exit(1);
  }
  try {
    const report = await verifyRenderedUi({
      projectDir: values.project,
      url: values.url || null,
      port: Number(values.port) || 4329,
    });
    if (values.json) {
      console.log(JSON.stringify(report, null, 2));
    } else if (report.ok) {
      console.log('=== 浏览器真渲染 UI 几何与动效校验通过 ===');
      console.log(`  截图已保存: ${Object.values(report.screenshots).join(', ')}`);
      for (const w of report.warnings) console.warn(`  [WARN] ${w}`);
    } else {
      console.error('=== 浏览器真渲染 UI 校验未通过 ===');
      for (const e of report.errors) console.error(`  [ERROR] ${e}`);
      console.error(`  排查截图: ${Object.values(report.screenshots).join(', ')}`);
      process.exit(1);
    }
  } catch (err) {
    console.error(`❌ 渲染校验执行失败: ${err.message}`);
    process.exit(1);
  }
}
