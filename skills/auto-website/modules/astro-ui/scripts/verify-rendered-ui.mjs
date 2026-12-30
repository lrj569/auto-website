#!/usr/bin/env node
/**
 * Headless Playwright Rendered-UI Verification Gate
 *
 * Launches local Astro dev preview (or attaches to --url), runs real rendered DOM
 * geometry & scroll-reveal motion checks, and saves section PNG screenshots into
 * <target-project>/.site-workspace/ui-review/ for mandatory visual inspection.
 */
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { ensurePlaywrightCore } from '../../google-oauth/scripts/create-oauth-client.mjs';

export function evaluateRenderedDomReport(snapshot) {
  const errors = [];
  const warnings = [];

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

      // Measure below-fold reveal initial state BEFORE scrolling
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
        return { totalCount: els.length, hiddenBeforeScrollCount };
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
          revealMotion: {
            totalCount: before.totalCount,
            hiddenBeforeScrollCount: before.hiddenBeforeScrollCount,
            visibleAfterScrollCount,
          },
        };
      }, beforeScroll);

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

      const evaluation = evaluateRenderedDomReport(snapshot);
      return { ...evaluation, url: targetUrl, screenshots, snapshot };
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
