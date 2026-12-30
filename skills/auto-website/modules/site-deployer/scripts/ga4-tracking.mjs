#!/usr/bin/env node
// Cross-platform GA4 SiteScope v1.1 installer, full-repo auto-discovery auditor, and CORS preflight probe.
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { atomicWriteText } from '../../../scripts/_lib/runtime.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ASSETS_DIR = path.resolve(__dirname, '..', 'assets');

export const REQUIRED_TRACKING_HEADERS = [
  'x-ga-analytics-storage',
  'x-ga-client-id',
  'x-tracking-version',
  'x-ga-session-id',
  'x-attempt-id',
];

const IGNORED_DIRS = new Set([
  'node_modules',
  'dist',
  '.astro',
  '.git',
  '.vercel',
  '.site-workspace',
  'public',
]);

const CODE_EXTENSIONS = new Set(['.ts', '.tsx', '.js', '.jsx', '.mjs', '.astro']);

const EXCLUDED_PAY_PATH_RE = /^\/api\/pay\/(?:subscriptions?|cancel|invoice|portal|history|orders?|webhook)/i;
const EXCLUDED_USER_PATH_RE = /^\/api\/user\/(?:info|profile|send_code|reset_password|logout|credits?|balance)/i;
const EXCLUDED_TASK_PATH_RE = /(?:\/check(?:\/|$)|\/status(?:\/|$)|\/poll(?:\/|$)|\/list(?:\/|$)|\/history(?:\/|$)|\/delete(?:\/|$))/i;
const UPLOAD_PATH_RE = /(?:\/upload(?:\/|$)|\/presign(?:\/|$))/i;

const DEFAULT_SUBMIT_PATHS = [
  '/api/user/google/web-login',
  '/api/user/login',
  '/api/user/register',
  '/api/user/email_code_auth',
  '/api/pay/stripe',
];

function toPosixRel(root, absPath) {
  return path.relative(root, absPath).split(path.sep).join('/');
}

function walkSourceFiles(root, subdirs = ['src', 'components', 'lib']) {
  const results = [];
  for (const sub of subdirs) {
    const startDir = path.join(root, sub);
    if (!existsSync(startDir)) continue;
    const stack = [startDir];
    while (stack.length > 0) {
      const current = stack.pop();
      let entries;
      try {
        entries = readdirSync(current, { withFileTypes: true });
      } catch {
        continue;
      }
      for (const entry of entries) {
        if (IGNORED_DIRS.has(entry.name)) continue;
        const full = path.join(current, entry.name);
        if (entry.isDirectory()) {
          stack.push(full);
        } else if (entry.isFile()) {
          const ext = path.extname(entry.name).toLowerCase();
          if (CODE_EXTENSIONS.has(ext) && !entry.name.endsWith('.d.ts')) {
            results.push(full);
          }
        }
      }
    }
  }
  return results.sort();
}

function isIncludedSubmitPath(routePath) {
  const clean = String(routePath || '').trim().split(/[?#]/, 1)[0].replace(/\/+$/, '');
  if (!clean.startsWith('/api/')) return false;
  if (clean.includes('${') || clean.includes('{')) return false;
  if (UPLOAD_PATH_RE.test(clean)) return false;

  if (clean.startsWith('/api/task/')) {
    return !EXCLUDED_TASK_PATH_RE.test(clean);
  }
  if (clean.startsWith('/api/pay/')) {
    return !EXCLUDED_PAY_PATH_RE.test(clean);
  }
  if (clean.startsWith('/api/user/')) {
    return !EXCLUDED_USER_PATH_RE.test(clean);
  }
  return false;
}

export function discoverTrackedSubmitPaths(projectDir) {
  const root = path.resolve(projectDir);
  const files = walkSourceFiles(root);
  const found = new Set();

  for (const filePath of files) {
    const rel = toPosixRel(root, filePath);
    if (rel.startsWith('lib/tracking/')) continue;
    const text = readFileSync(filePath, 'utf8');

    // Direct /api/task/*, /api/pay/*, /api/user/* literals
    const literalRe = /['"`](?:[^'"`]*?)(\/api\/(?:task|pay|user)\/[a-zA-Z0-9_/-]+)(?:\?[^'"`]*)?['"`]/g;
    let match;
    while ((match = literalRe.exec(text)) !== null) {
      const candidate = match[1].replace(/\/+$/, '');
      if (isIncludedSubmitPath(candidate)) {
        found.add(candidate);
      }
    }

    // Template pattern: requestSession('google/web-login' | 'login' | 'register' | 'email_code_auth', ...)
    const authCallRe = /\b(?:requestSession|postAuth)\(\s*['"]([a-zA-Z0-9_/-]+)['"]/g;
    while ((match = authCallRe.exec(text)) !== null) {
      const candidate = `/api/user/${match[1].replace(/^\/+|\/+$/g, '')}`;
      if (isIncludedSubmitPath(candidate)) {
        found.add(candidate);
      }
    }
  }

  if (found.size === 0) {
    for (const p of DEFAULT_SUBMIT_PATHS) found.add(p);
  }

  return Array.from(found).sort();
}

export function extractApiBaseUrlFromProject(projectDir) {
  const root = path.resolve(projectDir);
  const candidates = [
    path.join(root, 'website-config.js'),
    path.join(root, 'website-config.ts'),
    path.join(root, 'src', 'website-config.ts'),
    path.join(root, 'src', 'website-config.js'),
  ];
  for (const filePath of candidates) {
    if (!existsSync(filePath)) continue;
    const text = readFileSync(filePath, 'utf8');
    const match = text.match(/baseUrl\s*:\s*['"](https:\/\/[^'"]+)['"]/i);
    if (match) return match[1].replace(/\/+$/, '');
  }
  return '';
}

function injectTrackingInitIntoBaseLayout(layoutPath) {
  if (!existsSync(layoutPath)) return { updated: false, reason: 'BaseLayout.astro not found' };
  const original = readFileSync(layoutPath, 'utf8');
  if (original.includes('initSiteTracking')) {
    return { updated: false, reason: 'already wired' };
  }
  const bodyCloseIdx = original.lastIndexOf('</body>');
  if (bodyCloseIdx === -1) {
    return { updated: false, reason: '</body> tag not found' };
  }

  const snippet = [
    '    <script>',
    "      import { initSiteTracking } from '" + "../../lib/tracking/analytics';",
    '      initSiteTracking(true);',
    "      document.addEventListener('astro:page-load', () => initSiteTracking(true));",
    "      window.addEventListener('storage', () => initSiteTracking(true));",
    '    </script>',
    '  ',
  ].join('\n');

  const patched = original.slice(0, bodyCloseIdx) + snippet + original.slice(bodyCloseIdx);
  atomicWriteText(layoutPath, patched);
  return { updated: true, reason: 'injected' };
}

export function installGa4Tracking({ projectDir, force = false }) {
  const root = path.resolve(projectDir);
  const trackingDir = path.join(root, 'lib', 'tracking');
  mkdirSync(trackingDir, { recursive: true });

  const coreSrc = readFileSync(path.join(ASSETS_DIR, 'site-tracking.ts'), 'utf8');
  const analyticsTemplate = readFileSync(path.join(ASSETS_DIR, 'analytics.ts'), 'utf8');
  const discoveredPaths = discoverTrackedSubmitPaths(root);
  const renderedPaths = discoveredPaths.map((p) => `  '${p}',`).join('\n');
  const analyticsSrc = analyticsTemplate.replace('  // __TRACKED_SUBMIT_PATHS__', renderedPaths);

  const coreDest = path.join(trackingDir, 'site-tracking.ts');
  const analyticsDest = path.join(trackingDir, 'analytics.ts');

  let coreWritten = false;
  if (force || !existsSync(coreDest)) {
    atomicWriteText(coreDest, coreSrc);
    coreWritten = true;
  }

  let analyticsWritten = false;
  if (force || !existsSync(analyticsDest)) {
    atomicWriteText(analyticsDest, analyticsSrc);
    analyticsWritten = true;
  }

  const layoutPath = path.join(root, 'src', 'layouts', 'BaseLayout.astro');
  const layoutResult = injectTrackingInitIntoBaseLayout(layoutPath);

  return {
    projectDir: root,
    coreDest,
    coreWritten,
    analyticsDest,
    analyticsWritten,
    discoveredPaths,
    layoutUpdated: layoutResult.updated,
    layoutReason: layoutResult.reason,
  };
}

function isGeneratorComponent(relPath, text) {
  if (relPath.startsWith('components/ui/') || relPath.startsWith('lib/')) return false;
  const ext = path.extname(relPath).toLowerCase();
  if (!['.tsx', '.jsx', '.astro'].includes(ext)) return false;

  // Signal 1: direct task submit API call
  const callsTaskCreateApi =
    /\b(?:videoApi|imageApi|audioApi|taskApi|generateApi|generatorApi)\s*\.\s*(?:create|submit|generate|start|extend)[A-Za-z0-9_]*\s*\(/.test(
      text
    );
  // Signal 2: direct fetch to /api/task/* (excluding check/status)
  const taskUrlMatches = [...text.matchAll(/\/api\/task\/[a-zA-Z0-9_/-]+/g)].map((m) => m[0]);
  const callsDirectTaskSubmit = taskUrlMatches.some((u) => !EXCLUDED_TASK_PATH_RE.test(u));

  // Signal 3: generator form with prompt + generate handler
  const hasGenerateHandler =
    /\b(?:handleGenerate|handleSubmitTask|onGenerate|submitGeneration)\b/.test(text) &&
    /\bprompt\b/i.test(text) &&
    (/\bfetch\s*\(/.test(text) || /Api\./.test(text));

  return callsTaskCreateApi || callsDirectTaskSubmit || hasGenerateHandler;
}

function isPaymentComponent(relPath, text) {
  if (relPath.startsWith('components/ui/') || relPath.startsWith('lib/')) return false;
  const ext = path.extname(relPath).toLowerCase();
  if (!['.tsx', '.jsx', '.astro'].includes(ext)) return false;
  return (
    /\b(?:createPaypalSession|createCheckoutSession|paymentApi\s*\.\s*create)/.test(text) ||
    /\/api\/pay\/(?:stripe|paypal|checkout)/.test(text)
  );
}

function isShareFile(relPath, text) {
  if (relPath.startsWith('components/ui/') || relPath.startsWith('lib/tracking/')) return false;
  return /\b(?:shareToSocial|copyShareLink)\b/.test(text) || /\bnavigator\.share\s*\(/.test(text);
}

function extractRegisteredTrackedPaths(analyticsText) {
  const blockMatch = analyticsText.match(/TRACKED_SUBMIT_URLS[\s\S]*?=\s*\[([\s\S]*?)\]/);
  if (!blockMatch) return [];
  const block = blockMatch[1];
  const paths = [];
  const strRe = /['"`]([^'"`]+)['"`]/g;
  let m;
  while ((m = strRe.exec(block)) !== null) {
    const val = m[1].trim();
    if (val.startsWith('/api/')) {
      paths.push(val.replace(/\/+$/, ''));
    } else if (/^https?:\/\//i.test(val)) {
      try {
        paths.push(new URL(val).pathname.replace(/\/+$/, ''));
      } catch {
        // ignore invalid URL
      }
    }
  }
  return Array.from(new Set(paths)).sort();
}

export function auditGa4EventTracking({ projectDir }) {
  const root = path.resolve(projectDir);
  const files = walkSourceFiles(root);
  const issues = [];
  const warnings = [];

  const hasApiFile = existsSync(path.join(root, 'lib', 'api.ts')) || existsSync(path.join(root, 'lib', 'api.js'));
  const hasTrackingDir = existsSync(path.join(root, 'lib', 'tracking'));
  const hasPages = existsSync(path.join(root, 'src', 'pages'));

  const generatorFiles = [];
  const paymentFiles = [];
  const shareFiles = [];
  let gtagLoaderCount = 0;
  const gtagLoaderFiles = [];

  for (const absPath of files) {
    const rel = toPosixRel(root, absPath);
    const text = readFileSync(absPath, 'utf8');

    // Duplicate gtag.js check across all files
    const loaderMatches = text.match(/googletagmanager\.com\/gtag\/js/g);
    if (loaderMatches) {
      gtagLoaderCount += loaderMatches.length;
      gtagLoaderFiles.push(rel);
    }

    if (rel.startsWith('lib/tracking/')) continue;

    // Forbidden / retired events check
    const forbiddenGtagRe =
      /\bgtag\s*\(\s*['"]event['"]\s*,\s*['"](session_start|page_view|trial|use|download_start)['"]/g;
    let fm;
    while ((fm = forbiddenGtagRe.exec(text)) !== null) {
      issues.push({
        code: 'FORBIDDEN_EVENT',
        file: rel,
        message: `禁止手动上报事件 "${fm[1]}"（session_start/page_view 由 GA4 自动采集，trial/use/download_start 已停用）。`,
      });
    }

    const forbiddenTrackRe =
      /\bsiteTracking\.track\s*\(\s*['"](session_start|page_view|trial|use|download_start)['"]/g;
    while ((fm = forbiddenTrackRe.exec(text)) !== null) {
      issues.push({
        code: 'FORBIDDEN_EVENT',
        file: rel,
        message: `禁止通过 siteTracking.track 上报停用事件 "${fm[1]}"。`,
      });
    }

    if (/\b(?:trackTrial|trackUse|trackDownloadStart)\s*\(/.test(text)) {
      issues.push({
        code: 'FORBIDDEN_EVENT_HELPER',
        file: rel,
        message: '检测到已停用事件调用（trackTrial / trackUse / trackDownloadStart），请移除。',
      });
    }

    // Misplaced tracking headers on polling/upload endpoints
    if (/\bwithTrackingHeaders\s*\([^)]*(?:\/check|\/upload)/i.test(text)) {
      issues.push({
        code: 'HEADER_ON_POLL_OR_UPLOAD',
        file: rel,
        message: '禁止在轮询 (/check) 或上传 (/upload) 接口上附加 withTrackingHeaders。',
      });
    }

    if (isGeneratorComponent(rel, text)) generatorFiles.push({ rel, text });
    if (isPaymentComponent(rel, text)) paymentFiles.push({ rel, text });
    if (isShareFile(rel, text)) shareFiles.push({ rel, text });
  }

  if (gtagLoaderCount > 1) {
    issues.push({
      code: 'DUPLICATE_GTAG_SCRIPT',
      file: gtagLoaderFiles.join(', '),
      message: `检测到 ${gtagLoaderCount} 处 googletagmanager.com/gtag/js 加载脚本，会导致 page_view/session_start 重复计数，请仅保留 BaseLayout.astro 中 1 处。`,
    });
  }

  const applicable =
    hasApiFile || hasTrackingDir || hasPages || generatorFiles.length > 0 || paymentFiles.length > 0 || shareFiles.length > 0;

  if (!applicable) {
    return {
      ok: issues.length === 0,
      applicable: false,
      summary: '未检测到业务页面或 lib/api.ts（极简布局夹具），跳过业务事件覆盖检查。',
      issues,
      warnings,
      discovered: {
        generatorFiles: [],
        paymentFiles: [],
        shareFiles: [],
        submitEndpoints: [],
        registeredEndpoints: [],
      },
    };
  }

  // 1. Foundation check
  const corePath = path.join(root, 'lib', 'tracking', 'site-tracking.ts');
  const analyticsPath = path.join(root, 'lib', 'tracking', 'analytics.ts');
  const layoutPath = path.join(root, 'src', 'layouts', 'BaseLayout.astro');

  if (!existsSync(corePath)) {
    issues.push({
      code: 'MISSING_TRACKING_CORE',
      file: 'lib/tracking/site-tracking.ts',
      message: '缺少 SiteScope v1.1 核心文件，请先运行 ga4-tracking.mjs install。',
    });
  }
  if (!existsSync(analyticsPath)) {
    issues.push({
      code: 'MISSING_ANALYTICS_WRAPPER',
      file: 'lib/tracking/analytics.ts',
      message: '缺少站点埋点封装文件，请先运行 ga4-tracking.mjs install。',
    });
  }
  if (existsSync(layoutPath)) {
    const layoutText = readFileSync(layoutPath, 'utf8');
    if (!layoutText.includes('initSiteTracking')) {
      issues.push({
        code: 'MISSING_LAYOUT_INIT',
        file: 'src/layouts/BaseLayout.astro',
        message: 'BaseLayout.astro 未接入 initSiteTracking（含 astro:page-load 监听），请运行 ga4-tracking.mjs install。',
      });
    }
  }

  // 2. Generator / expansion-page forms check
  for (const { rel, text } of generatorFiles) {
    if (!/\btrackGenerateClick\b/.test(text)) {
      issues.push({
        code: 'MISSING_GENERATE_CLICK',
        file: rel,
        message: `生成表单组件缺少 trackGenerateClick 埋点（含新建扩页表单）。`,
      });
    }
    if (!/\btrackGenerateSubmitFailed\b/.test(text)) {
      issues.push({
        code: 'MISSING_GENERATE_SUBMIT_FAILED',
        file: rel,
        message: `生成表单组件缺少 trackGenerateSubmitFailed 埋点（校验拦截/余额不足/提交失败需上报）。`,
      });
    }
  }

  // 3. Payment components check
  for (const { rel, text } of paymentFiles) {
    if (!/\btrackPaymentClick\b/.test(text)) {
      issues.push({
        code: 'MISSING_PAYMENT_CLICK',
        file: rel,
        message: '支付/定价组件缺少 trackPaymentClick 埋点。',
      });
    }
    if (!/\btrackPaymentStart\b/.test(text)) {
      issues.push({
        code: 'MISSING_PAYMENT_START',
        file: rel,
        message: '支付/定价组件缺少 trackPaymentStart 埋点（创建支付会话成功跳转前上报）。',
      });
    }
  }

  // 4. Share coverage check
  if (shareFiles.length > 0) {
    const anyHasShareTrack = shareFiles.some(({ text }) => /\btrackShareStart\b/.test(text));
    if (!anyHasShareTrack) {
      issues.push({
        code: 'MISSING_SHARE_START',
        file: shareFiles.map((f) => f.rel).join(', '),
        message: '检测到分享逻辑（shareToSocial / copyShareLink / navigator.share），但未接入 trackShareStart 埋点。',
      });
    }
  }

  // 5. TRACKED_SUBMIT_URLS allowlist & withTrackingHeaders check
  const discoveredSubmitEndpoints = discoverTrackedSubmitPaths(root);
  let registeredEndpoints = [];
  if (existsSync(analyticsPath)) {
    const analyticsText = readFileSync(analyticsPath, 'utf8');
    registeredEndpoints = extractRegisteredTrackedPaths(analyticsText);

    for (const reg of registeredEndpoints) {
      if (EXCLUDED_TASK_PATH_RE.test(reg) || UPLOAD_PATH_RE.test(reg)) {
        issues.push({
          code: 'FORBIDDEN_ENDPOINT_IN_ALLOWLIST',
          file: 'lib/tracking/analytics.ts',
          message: `TRACKED_SUBMIT_URLS 不允许包含轮询或上传接口: ${reg}`,
        });
      }
    }

    const registeredSet = new Set(registeredEndpoints);
    const missingEndpoints = discoveredSubmitEndpoints.filter(
      (ep) => (ep.startsWith('/api/task/') || ep.startsWith('/api/pay/')) && !registeredSet.has(ep)
    );
    if (missingEndpoints.length > 0) {
      issues.push({
        code: 'MISSING_TRACKED_SUBMIT_URL',
        file: 'lib/tracking/analytics.ts',
        message: `发现未登记到 TRACKED_SUBMIT_URLS 的业务提交接口（如扩页新增接口）: ${missingEndpoints.join(', ')}`,
      });
    }
  }

  // Verify withTrackingHeaders is wired into lib/api.ts or submit callers
  const anyWithTrackingHeaders = files.some((absPath) => {
    const rel = toPosixRel(root, absPath);
    if (rel.startsWith('lib/tracking/')) return false;
    return /\bwithTrackingHeaders\s*\(/.test(readFileSync(absPath, 'utf8'));
  });
  if ((hasApiFile || generatorFiles.length > 0 || paymentFiles.length > 0) && !anyWithTrackingHeaders) {
    issues.push({
      code: 'MISSING_WITH_TRACKING_HEADERS',
      file: hasApiFile ? 'lib/api.ts' : 'src/',
      message: '未检测到 withTrackingHeaders 调用，自有 POST 业务接口将无法透传 5 个 x-ga-* / x-attempt-id 统计请求头。',
    });
  }

  const ok = issues.length === 0;
  return {
    ok,
    applicable: true,
    summary: ok
      ? `GA4 事件与请求头审计通过（表单 ${generatorFiles.length} 个、支付 ${paymentFiles.length} 个、分享 ${shareFiles.length} 个、白名单接口 ${registeredEndpoints.length} 条）。`
      : `GA4 事件埋点审计未通过：发现 ${issues.length} 项待补埋或违规项。`,
    issues,
    warnings,
    discovered: {
      generatorFiles: generatorFiles.map((f) => f.rel),
      paymentFiles: paymentFiles.map((f) => f.rel),
      shareFiles: shareFiles.map((f) => f.rel),
      submitEndpoints: discoveredSubmitEndpoints,
      registeredEndpoints,
    },
  };
}

export async function probeBackendCorsHeaders({
  apiBaseUrl,
  canonicalOrigin = 'https://example.com',
  fetchImpl = fetch,
  timeoutMs = 3500,
}) {
  const cleanBase = String(apiBaseUrl || '').trim().replace(/\/+$/, '');
  if (!cleanBase || !/^https:\/\//i.test(cleanBase)) {
    return {
      probedUrl: null,
      reachable: false,
      ok: false,
      skipped: true,
      missingHeaders: [],
      warning: '未配置有效的 HTTPS apiBaseUrl，跳过 CORS 预检探测。',
    };
  }

  const probedUrl = `${cleanBase}/api/pay/stripe`;
  const controller = typeof AbortController === 'function' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;

  try {
    const res = await fetchImpl(probedUrl, {
      method: 'OPTIONS',
      headers: {
        Origin: canonicalOrigin,
        'Access-Control-Request-Method': 'POST',
        'Access-Control-Request-Headers': `content-type,x-appid,authorization,${REQUIRED_TRACKING_HEADERS.join(',')}`,
      },
      ...(controller ? { signal: controller.signal } : {}),
    });
    const rawAllowHeaders = String(res.headers?.get?.('access-control-allow-headers') || '');
    const parsedAllow = rawAllowHeaders
      .split(',')
      .map((h) => h.trim().toLowerCase())
      .filter(Boolean);
    const allowsAll = parsedAllow.includes('*');
    const missingHeaders = allowsAll
      ? []
      : REQUIRED_TRACKING_HEADERS.filter((h) => !parsedAllow.includes(h));

    const ok = res.status >= 200 && res.status < 300 && missingHeaders.length === 0;
    return {
      probedUrl,
      reachable: true,
      status: res.status,
      ok,
      skipped: false,
      allowedHeaders: parsedAllow,
      missingHeaders,
      warning: ok
        ? null
        : `后端网关 CORS 预检未放行全部 5 个统计请求头（HTTP ${res.status}，缺失: ${missingHeaders.join(', ') || '无 Access-Control-Allow-Headers'}），请确认后端 Nginx 已放行后再上线。`,
    };
  } catch (err) {
    return {
      probedUrl,
      reachable: false,
      status: null,
      ok: false,
      skipped: false,
      missingHeaders: REQUIRED_TRACKING_HEADERS,
      warning: `后端尚未可达或 SSL 尚未部署（${err?.message || 'network error'}），待后端 SSL 就绪后可再验证 5 个统计请求头 CORS 放行。`,
    };
  } finally {
    if (timer) clearTimeout(timer);
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [command, ...rest] = process.argv.slice(2);
  const { values } = parseArgs({
    args: rest,
    options: {
      project: { type: 'string' },
      force: { type: 'boolean', default: false },
      json: { type: 'boolean', default: false },
    },
  });

  if (!values.project) {
    console.error('用法: ga4-tracking.mjs <install|audit> --project <站点目录> [--force] [--json]');
    process.exit(1);
  }

  if (command === 'install') {
    const res = installGa4Tracking({ projectDir: values.project, force: values.force });
    console.log(JSON.stringify(res, null, 2));
  } else if (command === 'audit') {
    const res = auditGa4EventTracking({ projectDir: values.project });
    console.log(JSON.stringify(res, null, 2));
    if (!res.ok) process.exit(2);
  } else {
    console.error('未知子命令，仅支持 install 或 audit。');
    process.exit(1);
  }
}
