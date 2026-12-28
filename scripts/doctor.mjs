#!/usr/bin/env node
import { validatePackage } from '../skills/auto-website/scripts/_lib/bundle.mjs';
import {
  resolveInstalledPlaywrightPath,
} from '../skills/auto-website/modules/google-oauth/scripts/create-oauth-client.mjs';
import { resolveTargets } from './install.mjs';
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import {
  COMPANION_SKILLS,
  findCompanionSkill,
  getAgentSkillTargets,
  getUserWebSkillsDir,
  loadWebSkillsEnv,
  resolveMediaApiConfig,
} from '../src/lib/runtime.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..');

function checkBinary(candidates, versionArgs = ['--version']) {
  for (const bin of candidates) {
    try {
      const out = execFileSync(bin, versionArgs, {
        encoding: 'utf8',
        windowsHide: true,
        stdio: ['ignore', 'pipe', 'pipe'],
      }).trim();
      return { ok: true, binary: bin, version: out.split(/\r?\n/)[0] };
    } catch {
      // Try next candidate
    }
  }
  return { ok: false, binary: candidates[0], version: null };
}

export function runDoctor({ cwd = process.cwd(), envFile = null, homeDir = os.homedir() } = {}) {
  const [major, minor] = process.versions.node.split('.').map(Number);
  const python = process.platform === 'win32' ? 'python' : 'python3';
  const binaries = {
    node: { ok: major > 22 || (major === 22 && minor >= 12), binary: 'node', version: process.version, required: '>=22.12.0' },
    git: checkBinary(['git']),
    python: checkBinary([python]),
    pillow: checkBinary([python], ['-B', '-c', 'from PIL import Image, ImageOps, __version__; print(__version__)']),
    ffmpeg: checkBinary(['ffmpeg'], ['-version']),
    ffprobe: checkBinary(['ffprobe'], ['-version']),
  };

  const { env, loadedFiles } = loadWebSkillsEnv({ cwd, envFile, homeDir });
  const mediaApi = resolveMediaApiConfig(env);
  const companions = COMPANION_SKILLS.map((spec) => ({
    ...spec,
    ...findCompanionSkill(spec.name, { cwd, homeDir }),
  }));

  function canStart(script) {
    const file = path.join(repoRoot, 'skills', 'auto-website', 'modules', 'media-asset', 'scripts', script);
    return binaries.python.ok && checkBinary([python], ['-B', file, '--help']).ok;
  }
  const bundledCapabilities = {
    astroSiteTemplate: existsSync(
      path.join(repoRoot, 'skills', 'auto-website', 'templates', 'nest-template-astro', 'package.json')
    ),
    designSystemCatalog: existsSync(path.join(repoRoot, 'skills', 'auto-website', 'modules', 'astro-ui', 'data', 'styles.csv')),
    decorativeCutoutExtractor: canStart('extract-decorative-png.py'),
    mediaCompressor: canStart('compress-media.py'),
    brandShare: canStart('configure-brand-share.py'),
  };

  const hasCloudflareToken = Object.keys(env).some(
    (key) => /^CLOUDFLARE_API_TOKEN(?:_?\d+)?$/.test(key) && Boolean(env[key]?.trim())
  );
  const githubPat = env.GITHUB_PAT?.trim() || env.GITHUB_TOKEN?.trim() || '';
  const hasDataForSeo = Boolean(
    env.DATAFORSEO_API_KEY?.trim() || (env.DATAFORSEO_LOGIN?.trim() && env.DATAFORSEO_PASSWORD?.trim())
  );
  const hasTemplateSource = Boolean(bundledCapabilities.astroSiteTemplate || (env.TEMPLATE_REPO?.trim() && githubPat));

  const stageCredentials = {
    stage1_bootstrap: {
      label: '阶段 1（内嵌 Astro 模板本地初始化）',
      ready: hasTemplateSource,
      items: {
        BUNDLED_ASTRO_TEMPLATE: bundledCapabilities.astroSiteTemplate,
        REMOTE_TEMPLATE_SYNC: Boolean(env.TEMPLATE_REPO?.trim() && githubPat),
      },
    },
    stage2_research: {
      label: '阶段 2（市场调研与网站规划）',
      ready: Boolean(env.SERPER_API_KEY?.trim()),
      items: {
        SERPER_API_KEY: Boolean(env.SERPER_API_KEY?.trim()),
        DATAFORSEO_OPT_IN: hasDataForSeo,
      },
    },
    stage4_media_oauth: {
      label: '阶段 4（图片视频生成与谷歌登录）',
      ready: Boolean(mediaApi.image.ready || mediaApi.video.ready),
      items: {
        IMAGE_API: mediaApi.image.ready,
        VIDEO_API: mediaApi.video.ready,
        GCP_OAUTH_PROJECT_ID: Boolean(env.GCP_OAUTH_PROJECT_ID?.trim()),
      },
    },
    stage5_deploy: {
      label: '阶段 5（一键上线、GA4 统计与 GSC 收录）',
      ready: Boolean(githubPat && env.VERCEL_TOKEN?.trim() && hasCloudflareToken),
      items: {
        GITHUB_PAT_AND_OWNER: Boolean(githubPat && env.GITHUB_OWNER?.trim()),
        VERCEL_TOKEN: Boolean(env.VERCEL_TOKEN?.trim()),
        CLOUDFLARE_API_TOKEN: hasCloudflareToken,
        SSL_DEPLOY_API: Boolean(
          env.SITE_DEPLOYMENTS_API_URL?.trim() &&
            env.SITE_DEPLOYMENTS_API_TOKEN?.trim() &&
            env.SITE_DEPLOYMENTS_APPLICANT_ID?.trim()
        ),
        GOOGLE_OAUTH_AND_GA4: Boolean(
          env.GOOGLE_OAUTH_CLIENT_ID?.trim() &&
            env.GOOGLE_OAUTH_CLIENT_SECRET?.trim() &&
            env.GOOGLE_OAUTH_REFRESH_TOKEN?.trim() &&
            env.GA4_ACCOUNT_ID?.trim()
        ),
      },
    },
  };

  function inspectPackage(dir) {
    try {
      validatePackage(path.join(dir, 'auto-website'), false);
      return null;
    } catch (error) {
      return error.message;
    }
  }
  const targets = getAgentSkillTargets(homeDir);
  const installedTargets = Object.fromEntries(
    Object.entries(targets).map(([client, dir]) => [
      client,
      {
        dir,
        packageError: inspectPackage(dir),
        orchestratorInstalled: existsSync(path.join(dir, 'auto-website', 'SKILL.md')),
        plannerInstalled: existsSync(path.join(dir, 'auto-website', 'modules', 'seo-research', 'instructions.md')),
        copywriterInstalled: existsSync(path.join(dir, 'auto-website', 'modules', 'seo-copywriter', 'instructions.md')),
        uiBuilderInstalled: existsSync(path.join(dir, 'auto-website', 'modules', 'astro-ui', 'instructions.md')),
        mediaProducerInstalled: existsSync(path.join(dir, 'auto-website', 'modules', 'media-asset', 'instructions.md')),
        oauthConfiguratorInstalled: existsSync(path.join(dir, 'auto-website', 'modules', 'google-oauth', 'instructions.md')),
        siteDeployerInstalled: existsSync(path.join(dir, 'auto-website', 'modules', 'site-deployer', 'instructions.md')),
      },
    ])
  );

  const playwrightCorePath = resolveInstalledPlaywrightPath(homeDir);
  const oauthBrowserAutomation = {
    playwrightCore: Boolean(playwrightCorePath),
    playwrightCorePath,
    profileDir: path.join(getUserWebSkillsDir(homeDir), 'chrome-oauth-profile'),
  };

  return {
    runtimeReady: Object.values(binaries).every(info => info.ok) && Object.values(bundledCapabilities).every(Boolean),
    platform: `${process.platform}-${process.arch}`,
    loadedEnvFiles: loadedFiles,
    binaries,
    bundledCapabilities,
    oauthBrowserAutomation,
    companions,
    installedTargets,
    stageCredentials,
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { values } = parseArgs({
    options: {
      json: { type: 'boolean', default: false },
      target: { type: 'string' },
      'env-file': { type: 'string' },
    },
  });

  const report = runDoctor({ envFile: values['env-file'] || null });
  if (values.target !== undefined) {
    const targets = resolveTargets(values.target);
    report.installedTargets = Object.fromEntries(targets.map(name => [name, report.installedTargets[name]]));
  }
  const missingTarget = values.target !== undefined && Object.values(report.installedTargets).some(item => item.packageError);
  process.exitCode = report.runtimeReady && !missingTarget ? 0 : 1;
  if (values.json) {
    console.log(JSON.stringify(report, null, 2));
  } else {
    printReport(report);
  }
}

function printReport(report) {
  console.log(`=== Web Skills 跨平台环境自检 (${report.platform}) ===\n`);
  console.log('1. 基础运行工具:');
  for (const [name, info] of Object.entries(report.binaries)) {
    console.log(`   [${info.ok ? 'OK' : 'MISSING'}] ${name}: ${info.version || '未安装'} ${info.required || ''}`);
  }

  console.log('\n2. 内聚设计/抠图/压缩引擎状态:');
  for (const [name, ready] of Object.entries(report.bundledCapabilities)) {
    console.log(`   [${ready ? 'BUNDLED' : 'MISSING'}] ${name}`);
  }
  console.log(
    `   [${report.oauthBrowserAutomation?.playwrightCore ? 'READY' : 'AUTO-INSTALL-ON-FIRST-USE'}] playwright-core (Google OAuth Chrome 自动化)`
  );

  console.log('\n3. 客户端安装状态:');
  for (const [client, state] of Object.entries(report.installedTargets)) {
    const ok =
      !state.packageError && state.orchestratorInstalled &&
      state.plannerInstalled &&
      state.copywriterInstalled &&
      state.uiBuilderInstalled &&
      state.mediaProducerInstalled &&
      state.oauthConfiguratorInstalled &&
      state.siteDeployerInstalled;
    console.log(`   [${ok ? 'INSTALLED' : 'NOT INSTALLED'}] ${client}: ${path.join(state.dir, 'auto-website')} ${state.packageError || ''}`);
  }

  console.log(`\n4. 密钥配置状态（已加载配置文件: ${report.loadedEnvFiles.length ? report.loadedEnvFiles.join(', ') : '无'}）:`);
  for (const stage of Object.values(report.stageCredentials)) {
    const details = Object.entries(stage.items)
      .map(([k, v]) => `${k}=${v ? '已配' : '未配'}`)
      .join(', ');
    console.log(`   [${stage.ready ? 'READY' : 'INCOMPLETE'}] ${stage.label}: ${details}`);
  }
}
