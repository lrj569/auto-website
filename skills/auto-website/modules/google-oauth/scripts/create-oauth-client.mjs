#!/usr/bin/env node
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { getUserWebSkillsDir } from '../../../scripts/_lib/runtime.mjs';
import { buildCloudConsoleUrl, inspectOAuthContext, saveGoogleClientId } from './save-client-id.mjs';

const CLIENT_ID_RE = /\b\d+-[a-z0-9_-]+\.apps\.googleusercontent\.com\b/i;
const GOOGLE_AUTH_HOST_RE = /(?:^|\.)accounts\.google\.com$/i;
const CLOUD_CONSOLE_HOST_RE = /(?:^|\.)console\.cloud\.google\.com$/i;
const MFA_ENFORCEMENT_RE =
  /无法访问\s*Google\s*Cloud|强制执行两步验证|启用\s*MFA|Unable to access\s*Google\s*Cloud|enforce\s*2-Step Verification|Enable\s*MFA|requires\s*2-Step Verification/i;

export function getToolsDir(homeDir = os.homedir()) {
  const dir = path.join(getUserWebSkillsDir(homeDir), 'tools');
  mkdirSync(dir, { recursive: true });
  return dir;
}

export function getChromeProfileDir(homeDir = os.homedir()) {
  const dir = path.join(getUserWebSkillsDir(homeDir), 'chrome-oauth-profile');
  mkdirSync(dir, { recursive: true });
  return dir;
}

export function extractClientIdFromText(text) {
  const match = String(text || '').match(CLIENT_ID_RE);
  return match ? match[0] : null;
}

export function isGoogleSignInUrl(rawUrl) {
  try {
    const parsed = new URL(rawUrl);
    return GOOGLE_AUTH_HOST_RE.test(parsed.hostname);
  } catch {
    return false;
  }
}

export function isCloudConsoleUrl(rawUrl) {
  try {
    const parsed = new URL(rawUrl);
    return CLOUD_CONSOLE_HOST_RE.test(parsed.hostname);
  } catch {
    return false;
  }
}

export function isMfaEnforcementText(text) {
  return MFA_ENFORCEMENT_RE.test(String(text || ''));
}

export function resolveInstalledPlaywrightPath(homeDir = os.homedir()) {
  const toolsDir = path.join(getUserWebSkillsDir(homeDir), 'tools');
  const candidates = [
    path.join(toolsDir, 'node_modules', 'playwright-core', 'index.js'),
    path.join(toolsDir, 'node_modules', 'playwright-core', 'index.mjs'),
  ];
  for (const file of candidates) {
    if (existsSync(file)) return file;
  }
  try {
    const req = createRequire(import.meta.url);
    return req.resolve('playwright-core');
  } catch {
    return null;
  }
}

export function ensurePlaywrightCore({
  homeDir = os.homedir(),
  autoInstall = true,
  execRunner = execFileSync,
} = {}) {
  const existing = resolveInstalledPlaywrightPath(homeDir);
  if (existing) return existing;
  if (!autoInstall) {
    throw new Error(
      '尚未安装 playwright-core。请运行 `node scripts/setup-env.mjs --skip-install-skills` 或在 ~/.web-skills/tools 中安装 playwright-core。'
    );
  }

  const toolsDir = getToolsDir(homeDir);
  const pkgPath = path.join(toolsDir, 'package.json');
  if (!existsSync(pkgPath)) {
    writeFileSync(
      pkgPath,
      JSON.stringify({ name: 'web-skills-tools', private: true, description: 'Local Playwright runtime for auto-website' }, null, 2) + '\n',
      'utf8'
    );
  }

  console.error('正在首次安装轻量 playwright-core（直接复用本机 Chrome，不下载浏览器）...');
  const installBin = process.platform === 'win32' ? (process.env.ComSpec || 'cmd.exe') : 'npm';
  const installArgs =
    process.platform === 'win32'
      ? ['/d', '/s', '/c', 'npm.cmd install --no-audit --no-fund playwright-core']
      : ['install', '--no-audit', '--no-fund', 'playwright-core'];
  execRunner(installBin, installArgs, {
    cwd: toolsDir,
    env: {
      ...process.env,
      PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD: '1',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
    windowsHide: true,
  });

  const installed = resolveInstalledPlaywrightPath(homeDir);
  if (!installed) {
    throw new Error(`安装 playwright-core 后仍未找到模块入口 (${toolsDir})。`);
  }
  return installed;
}

async function defaultPlaywrightLoader({ homeDir = os.homedir(), autoInstall = true } = {}) {
  const entry = ensurePlaywrightCore({ homeDir, autoInstall });
  return import(pathToFileURL(entry).href);
}

async function waitForCloudConsoleLogin(
  page,
  { loginTimeoutMs = 300_000, pollMs = 1500, onLoginPrompt = null, onMfaPrompt = null } = {}
) {
  const deadline = Date.now() + loginTimeoutMs;
  let prompted = false;
  let promptedMfa = false;

  while (Date.now() < deadline) {
    const currentUrl = page.url();
    if (isGoogleSignInUrl(currentUrl)) {
      if (!prompted) {
        prompted = true;
        if (typeof page.bringToFront === 'function') {
          await page.bringToFront().catch(() => {});
        }
        const msg =
          '请在弹出的 Chrome 窗口中登录 Google 账号并完成两步验证（完成后请不要关闭窗口，脚本会自动继续创建 OAuth 客户端）...';
        console.error(msg);
        if (typeof onLoginPrompt === 'function') onLoginPrompt(msg);
      }
      await page.waitForTimeout(pollMs);
      continue;
    }

    if (isCloudConsoleUrl(currentUrl)) {
      const bodyText = await page.locator('body').innerText().catch(() => '');
      if (isMfaEnforcementText(bodyText)) {
        if (!promptedMfa) {
          promptedMfa = true;
          if (typeof page.bringToFront === 'function') {
            await page.bringToFront().catch(() => {});
          }
          const msg =
            '检测到当前 Google 账号尚未开启两步验证 (2SV/MFA)，暂时被 Google Cloud 拦截。请在弹出的 Chrome 窗口中点击「Enable MFA / 启用 MFA」完成配置，待生效后刷新页面（请勿关闭窗口），脚本会自动继续创建 OAuth 客户端...';
          console.error(msg);
          if (typeof onMfaPrompt === 'function') onMfaPrompt(msg);
        }
        await page.waitForTimeout(pollMs);
        continue;
      }

      // Wait past Google Cloud splash spinner or account chooser interstitial
      if (/Create client|Application type|Authorized JavaScript origins|Clients|Web application/i.test(bodyText)) {
        return { promptedLogin: prompted, promptedMfa, url: currentUrl };
      }
    }

    await page.waitForTimeout(pollMs);
  }

  if (promptedMfa) {
    throw new Error(
      `等待配置两步验证 (2SV/MFA) 并进入 Google Cloud Console 超时（${Math.round(loginTimeoutMs / 1000)} 秒）。请在完成 MFA 配置并生效后重新运行本脚本。`
    );
  }

  throw new Error(
    `等待 Google 账号登录超时（${Math.round(loginTimeoutMs / 1000)} 秒）。请在弹出窗口完成登录后重新运行本脚本。`
  );
}

async function tryReuseMatchingClient(page, ctx) {
  const listUrl = ctx.consoleUrl;
  if (!page.url().includes('/auth/clients')) {
    await page.goto(listUrl, { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(2000);
  }

  const candidateLink = page.locator('a', { hasText: ctx.primaryKeyword }).first();
  const visible = await candidateLink.isVisible().catch(() => false);
  if (!visible) return null;

  await candidateLink.click();
  await page.waitForTimeout(2500);

  const pageText = await page.locator('body').innerText().catch(() => '');
  const clientId = extractClientIdFromText(pageText);
  if (!clientId) return null;

  // Verify origin ownership: only reuse if this client already contains canonicalOrigin
  const inputValues = await page
    .locator('input')
    .evaluateAll((els) => els.map((el) => String(el.value || '').trim()).filter(Boolean))
    .catch(() => []);
  const allValues = new Set([...inputValues, ...pageText.split(/\s+/)]);

  if (allValues.has(ctx.canonicalOrigin)) {
    return { clientId, reused: true };
  }

  // Never overwrite a client belonging to a different production domain
  return null;
}

async function selectWebApplicationType(page) {
  // Poll up to 20s for Google Auth Platform form controls (supports legacy mat-select, new cfc-select, and unit-test mocks without .waitFor)
  const triggerCandidates = [
    page.getByRole('combobox', { name: /Application type/i }).first(),
    page.locator('cfc-select').first(),
    page.locator('mat-select').first(),
    page.locator('[aria-label*="Application type" i]').first(),
    page.locator('[role="combobox"]').last(),
    page.locator('[role="listbox"]').first(),
  ];

  let opened = false;
  const deadline = Date.now() + 20_000;
  while (Date.now() < deadline && !opened) {
    for (const trigger of triggerCandidates) {
      if (await trigger.isVisible().catch(() => false)) {
        await trigger.click();
        opened = true;
        break;
      }
    }
    if (!opened) {
      await page.waitForTimeout(600);
    }
  }
  if (!opened) {
    throw new Error('未能在 Google Auth Platform 创建页面定位「Application type」下拉框。');
  }

  await page.waitForTimeout(700);
  const optionCandidates = [
    page.locator('cfc-option, mat-option, [role="option"]').filter({ hasText: /^Web application$/i }).first(),
    page.getByRole('option', { name: /^Web application$/i }).first(),
    page.locator('cfc-option, mat-option', { hasText: /Web application/i }).first(),
    page.getByText('Web application', { exact: true }).first(),
  ];

  for (const option of optionCandidates) {
    if (await option.isVisible().catch(() => false)) {
      await option.click();
      await page.waitForTimeout(1000);
      return;
    }
  }
  throw new Error('未能选择「Web application」客户端类型。');
}

async function fillClientName(page, clientName) {
  const nameCandidates = [
    page.getByRole('textbox', { name: /^Name/i }).first(),
    page.locator('input[aria-label*="Name" i]').first(),
    page.locator('input[formcontrolname="displayName"], input[name="displayName"]').first(),
    page.locator('form input[type="text"]').first(),
  ];

  for (const input of nameCandidates) {
    if (await input.isVisible().catch(() => false)) {
      await input.fill('');
      await input.fill(clientName);
      return;
    }
  }
  throw new Error('未能在创建表单中定位「Name」输入框。');
}

async function addAuthorizedJavaScriptOrigins(page, origins) {
  // Isolate Authorized JavaScript origins so we never click Add URI inside Authorized redirect URIs
  const section = page
    .locator('cfc-form-field, section, div, form')
    .filter({ hasText: /Authorized JavaScript origins/i })
    .filter({ hasNotText: /Authorized redirect URIs/i })
    .filter({ has: page.getByRole('button', { name: /Add URI/i }) })
    .last();

  const sectionVisible = await section.isVisible().catch(() => false);
  const addButton = sectionVisible
    ? section.getByRole('button', { name: /Add URI/i }).first()
    : page.getByRole('button', { name: /Add URI/i }).first();

  for (let i = 0; i < origins.length; i += 1) {
    await addButton.click();
    await page.waitForTimeout(450);

    const uriInputs = sectionVisible
      ? section.locator('input[type="url"], input[type="text"], input:not([type])')
      : page.locator('input[aria-label*="URI" i], input[placeholder*="https://" i], input[type="url"]');

    const count = await uriInputs.count();
    if (count > 0) {
      await uriInputs.nth(Math.min(i, count - 1)).fill(origins[i]);
      continue;
    }

    const fallbackInputs = page.locator('form input:not([type="hidden"]):not([type="checkbox"]):not([type="radio"])');
    const fbCount = await fallbackInputs.count();
    if (fbCount === 0) {
      throw new Error(`点击 Add URI 后未找到第 ${i + 1} 个 Origin 输入框 (${origins[i]})。`);
    }
    await fallbackInputs.nth(fbCount - 1).fill(origins[i]);
  }
}

async function submitAndExtractClientId(page, { timeoutMs = 45_000 } = {}) {
  const createBtn = page.getByRole('button', { name: /^Create$/i }).last();
  if (!(await createBtn.isVisible().catch(() => false))) {
    throw new Error('未找到表单提交按钮「Create」。');
  }
  await createBtn.click();

  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const text = await page.locator('body').innerText().catch(() => '');
    const found = extractClientIdFromText(text);
    if (found) return found;

    // Also inspect input values in the OAuth client created modal
    const vals = await page
      .locator('input, textarea')
      .evaluateAll((els) => els.map((el) => String(el.value || '')).join(' '))
      .catch(() => '');
    const fromVal = extractClientIdFromText(vals);
    if (fromVal) return fromVal;

    await page.waitForTimeout(1000);
  }

  throw new Error('提交创建后未在页面中检测到生成的 *.apps.googleusercontent.com Client ID。');
}

export async function createOrReuseOAuthClient({
  projectDir,
  envFile = null,
  homeDir = os.homedir(),
  replace = false,
  loginOnly = false,
  autoInstall = true,
  loginTimeoutMs = 300_000,
  skipGitCheck = false,
  playwrightLoader = defaultPlaywrightLoader,
  contextLauncher = null,
  saveClientIdFn = saveGoogleClientId,
  onLoginPrompt = null,
  onMfaPrompt = null,
} = {}) {
  const resolvedProject = path.resolve(projectDir);
  const ctx = inspectOAuthContext({ projectDir: resolvedProject, envFile, homeDir });

  if (!loginOnly && !replace && ctx.existingClientId && CLIENT_ID_RE.test(ctx.existingClientId)) {
    const saved = saveClientIdFn({
      projectDir: resolvedProject,
      clientId: ctx.existingClientId,
      replace: false,
      skipGitCheck,
    });
    return {
      ok: true,
      reusedLocalEnv: true,
      reusedRemoteClient: false,
      promptedLogin: false,
      promptedMfa: false,
      clientId: ctx.existingClientId,
      canonicalOrigin: ctx.canonicalOrigin,
      authorizedJavaScriptOrigins: ctx.authorizedJavaScriptOrigins,
      profileDir: getChromeProfileDir(homeDir),
      saved,
    };
  }

  if (!ctx.gcpProjectId) {
    throw new Error('缺少 GCP_OAUTH_PROJECT_ID：请在 ~/.web-skills/.env 中配置 Google Cloud 项目 ID。');
  }

  const profileDir = getChromeProfileDir(homeDir);
  let context;
  if (typeof contextLauncher === 'function') {
    context = await contextLauncher({ profileDir, ctx });
  } else {
    const pw = await playwrightLoader({ homeDir, autoInstall });
    const chromium = pw.chromium || pw.default?.chromium;
    if (!chromium) throw new Error('未能从 playwright-core 加载 chromium 驱动。');
    context = await chromium.launchPersistentContext(profileDir, {
      channel: 'chrome',
      headless: false,
      viewport: null,
      ignoreDefaultArgs: ['--enable-automation'],
      args: [
        '--disable-blink-features=AutomationControlled',
        '--no-first-run',
        '--no-default-browser-check',
      ],
    });
  }

  try {
    const page = context.pages()[0] || (await context.newPage());
    const targetUrl = ctx.consoleUrl;
    await page.goto(targetUrl, { waitUntil: 'domcontentloaded' });
    if (typeof page.bringToFront === 'function') {
      await page.bringToFront().catch(() => {});
    }

    const { promptedLogin, promptedMfa } = await waitForCloudConsoleLogin(page, {
      loginTimeoutMs,
      onLoginPrompt,
      onMfaPrompt,
    });

    if (loginOnly) {
      return {
        ok: true,
        loginOnly: true,
        promptedLogin,
        promptedMfa,
        profileDir,
        consoleUrl: ctx.consoleUrl,
      };
    }

    // 1. Try reusing an existing client uniquely bound to canonicalOrigin
    const existingMatch = await tryReuseMatchingClient(page, ctx);
    let clientId = existingMatch?.clientId || null;
    const reusedRemoteClient = Boolean(existingMatch?.reused);

    // 2. Otherwise create a fresh Web application client directly
    if (!clientId) {
      const createUrl = buildCloudConsoleUrl('/auth/clients/create', {
        projectId: ctx.gcpProjectId,
        accountEmail: ctx.gcpAccountEmail,
        hl: 'en',
      });
      await page.goto(createUrl, { waitUntil: 'domcontentloaded' });
      await page.waitForTimeout(2000);

      await selectWebApplicationType(page);
      await fillClientName(page, ctx.primaryKeyword);
      await addAuthorizedJavaScriptOrigins(page, ctx.authorizedJavaScriptOrigins);
      clientId = await submitAndExtractClientId(page);
    }

    const saved = saveClientIdFn({
      projectDir: resolvedProject,
      clientId,
      replace,
      skipGitCheck,
    });

    return {
      ok: true,
      reusedLocalEnv: false,
      reusedRemoteClient,
      promptedLogin,
      promptedMfa,
      clientId,
      primaryKeyword: ctx.primaryKeyword,
      canonicalOrigin: ctx.canonicalOrigin,
      authorizedJavaScriptOrigins: ctx.authorizedJavaScriptOrigins,
      profileDir,
      saved,
    };
  } finally {
    if (context && typeof context.close === 'function') {
      await context.close().catch(() => {});
    }
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { values } = parseArgs({
    options: {
      project: { type: 'string' },
      'env-file': { type: 'string' },
      replace: { type: 'boolean', default: false },
      'login-only': { type: 'boolean', default: false },
      'login-timeout-ms': { type: 'string' },
      'no-auto-install': { type: 'boolean', default: false },
      json: { type: 'boolean', default: false },
    },
  });

  if (!values.project) {
    console.error('用法: create-oauth-client.mjs --project <目标站点目录> [--replace] [--login-only] [--json]');
    process.exit(1);
  }

  try {
    const result = await createOrReuseOAuthClient({
      projectDir: values.project,
      envFile: values['env-file'] || null,
      replace: values.replace,
      loginOnly: values['login-only'],
      autoInstall: !values['no-auto-install'],
      loginTimeoutMs: values['login-timeout-ms'] ? Number(values['login-timeout-ms']) : 300_000,
    });

    if (values.json) {
      console.log(JSON.stringify(result, null, 2));
    } else if (result.loginOnly) {
      console.log(`✅ Google Cloud 登录态已持久化保存至: ${result.profileDir}`);
    } else {
      console.log('=== Google Web OAuth Client 配置完成 ===');
      console.log(`  Client ID: ${result.clientId}`);
      console.log(`  来源模式:  ${result.reusedLocalEnv ? '复用本地 .env' : result.reusedRemoteClient ? '复用已有同域客户端' : 'Chrome 自动新建'}`);
      console.log(`  正式域名:  ${result.canonicalOrigin}`);
      console.log(`  已写入:    ${result.saved?.envPath || '<target>/.env'}`);
    }
  } catch (err) {
    if (values.json) {
      console.log(JSON.stringify({ ok: false, error: err.message }, null, 2));
    } else {
      console.error(`❌ Google OAuth 自动配置失败: ${err.message}`);
    }
    process.exit(1);
  }
}
