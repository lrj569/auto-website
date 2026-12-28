#!/usr/bin/env node
import { existsSync, mkdirSync, readdirSync, readFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import {
  atomicWriteJson,
  atomicWriteText,
  copyDirectoryClean,
  loadWebSkillsEnv,
  normalizeApiBaseUrl,
  normalizeDomainInfo,
  normalizeGitHubHttpsUrl,
  removeDirectorySafe,
  runGitNonInteractive,
  toDisplayBrandName,
  toSlug,
} from './_lib/runtime.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_LOCKED_PRICING_PATH = path.resolve(__dirname, '..', 'references', 'default-pricing.json');
const DEFAULT_BUNDLED_TEMPLATE_DIR = path.resolve(__dirname, '..', 'templates', 'nest-template-astro');
const TEMPLATE_EXCLUDES = [
  '.git',
  '.codex',
  '.vercel',
  '.astro',
  'dist',
  'node_modules',
  '.env',
  'tsconfig.tsbuildinfo',
  '.DS_Store',
  'Thumbs.db',
  'astro-migration-record.md',
];

function patchWebsiteConfigJs(rawJs, { apiBaseUrl, appId, supportEmail }) {
  let updated = rawJs;
  updated = updated.replace(
    /(supportEmail:\s*)(['"])[^'"]*\2/,
    `$1'${supportEmail.replace(/'/g, "\\'")}'`
  );
  updated = updated.replace(
    /(api:\s*\{[\s\S]*?baseUrl:\s*)(['"])[^'"]*\2/,
    `$1'${apiBaseUrl.replace(/'/g, "\\'")}'`
  );
  updated = updated.replace(
    /(api:\s*\{[\s\S]*?appId:\s*)(['"])[^'"]*\2/,
    `$1'${appId.replace(/'/g, "\\'")}'`
  );
  return updated;
}

function ensureGitIgnoreEntries(projectDir, entries) {
  const gitignorePath = path.join(projectDir, '.gitignore');
  const existing = existsSync(gitignorePath) ? readFileSync(gitignorePath, 'utf8') : '';
  const lines = new Set(existing.split(/\r?\n/).map((line) => line.trim()));
  const missing = entries.filter((entry) => !lines.has(entry));
  if (missing.length > 0) {
    const prefix = existing && !existing.endsWith('\n') ? '\n' : '';
    const block = `${prefix}\n# Web Skills process workspace & local env\n${missing.join('\n')}\n`;
    atomicWriteText(gitignorePath, existing + block);
  }
}

export function bootstrapSite({
  keyword,
  domain,
  apiBaseUrl,
  apiEndpoint = '',
  appId,
  siteName = '',
  competitorUrl = '',
  targetDir = '',
  dataforseoOptIn = false,
  force = false,
  useRemoteTemplate = false,
  bundledTemplateDir = DEFAULT_BUNDLED_TEMPLATE_DIR,
  envFile = null,
  cwd = process.cwd(),
  homeDir = os.homedir(),
  gitRunner = runGitNonInteractive,
} = {}) {
  if (!keyword || !String(keyword).trim()) throw new Error('缺少必填参数 --keyword（目标关键词）。');
  if (!domain || !String(domain).trim()) throw new Error('缺少必填参数 --domain（正式域名）。');
  if (!apiBaseUrl || !String(apiBaseUrl).trim()) throw new Error('缺少必填参数 --api-base-url（业务接口地址或子域名前缀）。');
  if (!appId || !String(appId).trim()) throw new Error('缺少必填参数 --app-id（业务 AppID）。');

  const cleanKeyword = String(keyword).trim();
  const cleanAppId = String(appId).trim();
  if (!/^[A-Za-z0-9_-]{2,40}$/.test(cleanAppId)) {
    throw new Error(`无效的 --app-id "${cleanAppId}"（仅允许字母、数字、下划线或短横线，长度 2-40）。`);
  }

  const { env } = loadWebSkillsEnv({ cwd, envFile, homeDir });
  const domainInfo = normalizeDomainInfo(domain);
  const resolvedApiBaseUrl = normalizeApiBaseUrl(apiBaseUrl, domainInfo);
  const slug = toSlug(domainInfo.apexDomain.split('.')[0] || cleanKeyword);
  const brandName = toDisplayBrandName(cleanKeyword, domainInfo, siteName);

  const defaultSitesRoot = env.SITES_ROOT_DIR?.trim()
    ? path.resolve(env.SITES_ROOT_DIR.trim())
    : path.join(homeDir, 'web-skills-sites');
  const resolvedTargetDir = targetDir && targetDir.trim()
    ? path.resolve(cwd, targetDir.trim())
    : path.join(defaultSitesRoot, slug);

  const packageRoot = path.resolve(__dirname, '..');
  const relative = path.relative(packageRoot, resolvedTargetDir);
  if (relative === '' || (!relative.startsWith('..' + path.sep) && relative !== '..' && !path.isAbsolute(relative))) {
    throw new Error('目标站点必须位于 auto-website 安装目录之外');
  }

  // Prevent accidentally writing a target website directly into the web-skills repository root
  const possibleBuilderRoot = path.resolve(__dirname, '..', '..', '..');
  if (
    existsSync(path.join(possibleBuilderRoot, 'plugin.json')) &&
    existsSync(path.join(possibleBuilderRoot, 'skills'))
  ) {
    const relToBuilder = path.relative(possibleBuilderRoot, resolvedTargetDir);
    const isInsideBuilder = relToBuilder === '' || (!relToBuilder.startsWith('..') && !path.isAbsolute(relToBuilder));
    const isInsideIgnoredWork = relToBuilder === 'work' || relToBuilder.startsWith(`work${path.sep}`);
    if (isInsideBuilder && !isInsideIgnoredWork) {
      throw new Error(
        `目标站点目录不能建在 web-skills 技能仓库内部 (${resolvedTargetDir})；请使用外部目录或 work/<slug>。`
      );
    }
  }

  if (existsSync(resolvedTargetDir)) {
    const existingEntries = readdirSync(resolvedTargetDir);
    if (existingEntries.length > 0 && !force) {
      throw new Error(`目标目录已存在且非空: ${resolvedTargetDir}（如需重建请显式传入 --force）。`);
    }
    if (force) {
      removeDirectorySafe(resolvedTargetDir);
    }
  }

  mkdirSync(path.dirname(resolvedTargetDir), { recursive: true });
  let templateSourceUsed = '';
  const resolvedBundledDir = path.resolve(bundledTemplateDir);

  if (!useRemoteTemplate && existsSync(path.join(resolvedBundledDir, 'package.json'))) {
    copyDirectoryClean(resolvedBundledDir, resolvedTargetDir, {
      excludeNames: new Set(TEMPLATE_EXCLUDES),
    });
    const manifestPath = path.join(path.dirname(resolvedBundledDir), 'template-manifest.json');
    let commitTag = '';
    if (existsSync(manifestPath)) {
      try {
        const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
        if (manifest.commitSha) commitTag = `@${String(manifest.commitSha).slice(0, 12)}`;
      } catch {
        // Ignore unreadable manifest metadata
      }
    }
    templateSourceUsed = `bundled:nest-template-astro${commitTag}`;
  } else {
    const templateRepo = env.TEMPLATE_REPO?.trim() || '';
    const templateBranch = env.TEMPLATE_BRANCH?.trim() || 'main';
    const githubPat = env.GITHUB_PAT?.trim() || env.GITHUB_TOKEN?.trim() || '';
    if (!templateRepo) throw new Error('请配置 TEMPLATE_REPO 或使用内置模板');
    const repoUrl = normalizeGitHubHttpsUrl(templateRepo);

    if (repoUrl.startsWith('https://github.com/') && !githubPat) {
      throw new Error(
        useRemoteTemplate
          ? '缺少 GITHUB_PAT：显式启用 --remote 拉取远程模板时，请在 ~/.web-skills/.env 或工作区 .env 中配置 GITHUB_PAT。'
          : `未找到内嵌模板目录 (${resolvedBundledDir}) 且缺少 GITHUB_PAT；请先运行 npm run sync-template 或配置 GITHUB_PAT。`
      );
    }

    gitRunner(
      ['clone', '--depth', '1', '--branch', templateBranch, repoUrl, resolvedTargetDir],
      { cwd: path.dirname(resolvedTargetDir), githubPat }
    );
    templateSourceUsed = `github:${templateRepo}#${templateBranch}`;
  }

  // Strip residual template artifacts (.git, .vercel, dist, .env, etc.)
  for (const artifact of TEMPLATE_EXCLUDES) {
    removeDirectorySafe(path.join(resolvedTargetDir, artifact));
  }

  ensureGitIgnoreEntries(resolvedTargetDir, ['.env', '.env.*', '!.env.example', '.site-workspace/']);

  // Update Astro template configurations
  const defaultDescription = `Online ${cleanKeyword} workspace and SaaS platform at ${domainInfo.host}.`;
  const generatedSitePath = path.join(resolvedTargetDir, 'configs', 'generated-site.json');
  if (existsSync(generatedSitePath)) {
    const currentSite = JSON.parse(readFileSync(generatedSitePath, 'utf8'));
    atomicWriteJson(generatedSitePath, {
      ...currentSite,
      name: brandName,
      description: defaultDescription,
      slug,
      canonicalUrl: domainInfo.canonicalOrigin,
      toolPath: currentSite.toolPath || '/#tool',
      implementationStatus: 'target-state-development',
    });
  }

  const generatedProfilePath = path.join(resolvedTargetDir, 'configs', 'generated-public-profile.json');
  if (existsSync(generatedProfilePath)) {
    const currentProfile = JSON.parse(readFileSync(generatedProfilePath, 'utf8'));
    atomicWriteJson(generatedProfilePath, {
      ...currentProfile,
      name: brandName,
      description: defaultDescription,
      slug,
      canonicalUrl: domainInfo.canonicalOrigin,
      toolPath: currentProfile.toolPath || '/#tool',
      implementationStatus: 'target-state-development',
      pages: ['/', '/guide', '/pricing'],
    });
  }

  // Sync the locked 3-tier pricing & credits contract (overwriting stale template placeholder tiers)
  const generatedPricingPath = path.join(resolvedTargetDir, 'configs', 'generated-pricing.json');
  if (existsSync(DEFAULT_LOCKED_PRICING_PATH)) {
    mkdirSync(path.dirname(generatedPricingPath), { recursive: true });
    const lockedPricing = JSON.parse(readFileSync(DEFAULT_LOCKED_PRICING_PATH, 'utf8'));
    atomicWriteJson(generatedPricingPath, lockedPricing);
  }

  const supportEmail = `support@${domainInfo.apexDomain}`;
  const websiteConfigPath = path.join(resolvedTargetDir, 'website-config.js');
  if (existsSync(websiteConfigPath)) {
    const originalConfig = readFileSync(websiteConfigPath, 'utf8');
    const patchedConfig = patchWebsiteConfigJs(originalConfig, {
      apiBaseUrl: resolvedApiBaseUrl,
      appId: cleanAppId,
      supportEmail,
    });
    atomicWriteText(websiteConfigPath, patchedConfig);
  }

  // Ensure Astro 7 dev server stays in foreground across agentic terminals instead of auto-detaching and dying on job exit
  const targetPackageJsonPath = path.join(resolvedTargetDir, 'package.json');
  if (existsSync(targetPackageJsonPath)) {
    const pkg = JSON.parse(readFileSync(targetPackageJsonPath, 'utf8').replace(/^\uFEFF/, ''));
    if (pkg.scripts && typeof pkg.scripts === 'object') {
      let pkgChanged = false;
      if (pkg.scripts.dev === 'astro dev') {
        pkg.scripts.dev = 'astro dev --ignore-lock';
        pkgChanged = true;
      }
      if (pkg.scripts.start === 'astro dev') {
        pkg.scripts.start = 'astro dev --ignore-lock';
        pkgChanged = true;
      }
      if (pkgChanged) {
        atomicWriteJson(targetPackageJsonPath, pkg);
      }
    }
  }

  // Create clean untracked .env without stale sample Google Client ID
  const targetEnvPath = path.join(resolvedTargetDir, '.env');
  atomicWriteText(
    targetEnvPath,
    [
      '# Local untracked site environment (auto-initialized by web-skills)',
      'PUBLIC_GOOGLE_CLIENT_ID=',
      'PUBLIC_EMAIL_AUTH_ENABLED=false',
      'PUBLIC_GA_MEASUREMENT_ID=',
      '',
    ].join('\n'),
    { mode: 0o600 }
  );

  // Initialize fresh clean Git repository
  gitRunner(['init', '-b', 'main'], { cwd: resolvedTargetDir });
  if (env.GITHUB_GIT_NAME?.trim()) {
    gitRunner(['config', 'user.name', env.GITHUB_GIT_NAME.trim()], { cwd: resolvedTargetDir });
  }
  if (env.GITHUB_GIT_EMAIL?.trim()) {
    gitRunner(['config', 'user.email', env.GITHUB_GIT_EMAIL.trim()], { cwd: resolvedTargetDir });
  }

  // Create isolated .site-workspace and state file
  const workspaceDir = path.join(resolvedTargetDir, '.site-workspace');
  for (const sub of ['research', 'specs', 'copy', 'design', 'media']) {
    mkdirSync(path.join(workspaceDir, sub), { recursive: true });
  }

  const now = new Date().toISOString();
  const state = {
    schemaVersion: '1.0.0',
    createdAt: now,
    updatedAt: now,
    slug,
    brandName,
    keyword: cleanKeyword,
    primaryKeyword: cleanKeyword,
    domain: domainInfo,
    api: {
      baseUrl: resolvedApiBaseUrl,
      generationEndpoint: apiEndpoint?.trim() || null,
      appId: cleanAppId,
    },
    researchOptions: {
      competitorUrl: competitorUrl?.trim() || null,
      dataforseoOptIn: Boolean(dataforseoOptIn),
    },
    templateSource: templateSourceUsed,
    phase: 'phase-a-in-progress',
    deploymentUnlocked: false,
    googleClientId: null,
    stages: {
      bootstrap: { status: 'completed', updatedAt: now },
      research_plan: { status: 'pending', updatedAt: null },
      copywriting: { status: 'pending', updatedAt: null },
      media_assets: { status: 'pending', updatedAt: null },
      ui_development: { status: 'pending', updatedAt: null },
      google_oauth: { status: 'pending', updatedAt: null },
      deployment: { status: 'locked-until-human-approval', updatedAt: null },
    },
  };

  const statePath = path.join(workspaceDir, 'site-state.json');
  atomicWriteJson(statePath, state);

  return {
    targetDir: resolvedTargetDir,
    statePath,
    state,
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { values } = parseArgs({
    options: {
      keyword: { type: 'string' },
      domain: { type: 'string' },
      'api-base-url': { type: 'string' },
      'api-name': { type: 'string' },
      'api-endpoint': { type: 'string' },
      'app-id': { type: 'string' },
      'site-name': { type: 'string' },
      'competitor-url': { type: 'string' },
      'target-dir': { type: 'string' },
      'env-file': { type: 'string' },
      dataforseo: { type: 'boolean', default: false },
      remote: { type: 'boolean', default: false },
      force: { type: 'boolean', default: false },
      json: { type: 'boolean', default: false },
    },
  });

  const result = bootstrapSite({
    keyword: values.keyword,
    domain: values.domain,
    apiBaseUrl: values['api-base-url'] || values['api-name'],
    apiEndpoint: values['api-endpoint'] || '',
    appId: values['app-id'],
    siteName: values['site-name'] || '',
    competitorUrl: values['competitor-url'] || '',
    targetDir: values['target-dir'] || '',
    dataforseoOptIn: values.dataforseo,
    useRemoteTemplate: values.remote,
    force: values.force,
    envFile: values['env-file'] || null,
  });

  if (values.json) {
    console.log(JSON.stringify(result, null, 2));
  } else {
    console.log(`=== 新站初始化完成 ===`);
    console.log(`  站点目录:   ${result.targetDir}`);
    console.log(`  品牌名称:   ${result.state.brandName} (${result.state.slug})`);
    console.log(`  目标关键词: ${result.state.keyword}`);
    console.log(`  正式域名:   ${result.state.domain.canonicalOrigin} (伴生跳转: ${result.state.domain.companionDomain})`);
    console.log(`  业务接口:   ${result.state.api.baseUrl} (AppID: ${result.state.api.appId})`);
    console.log(`  模板来源:   ${result.state.templateSource}`);
    console.log(`  状态文件:   ${result.statePath}`);
  }
}
