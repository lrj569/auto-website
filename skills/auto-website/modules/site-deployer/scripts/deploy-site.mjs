#!/usr/bin/env node
import { existsSync, readFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import {
  atomicWriteJson,
  loadWebSkillsEnv,
  normalizeDomainInfo,
  parseDotEnvText,
} from '../../../scripts/_lib/runtime.mjs';
import { discoverCloudflareTokens, findCloudflareZone } from './cloudflare-dns.mjs';
import {
  configureGscForSite,
  ensureGa4WebStream,
  injectGa4IntoAstroProject,
  refreshGoogleAccessToken,
} from './google-services.mjs';
import {
  DEFAULT_SITE_DEPLOYMENTS_API_URL,
  deployBackendSsl,
  deployToVercel,
  ensureGitHubRepoAndPush,
} from './github-vercel-ssl.mjs';
import {
  auditGa4EventTracking,
  extractApiBaseUrlFromProject,
  probeBackendCorsHeaders,
} from './ga4-tracking.mjs';

function loadTargetSiteContext(projectDir) {
  const root = path.resolve(projectDir);
  const statePath = path.join(root, '.site-workspace', 'site-state.json');
  if (!existsSync(statePath)) {
    throw new Error(`未找到站点状态文件: ${statePath}（请确认传入的是已初始化的站点目录）。`);
  }
  const state = JSON.parse(readFileSync(statePath, 'utf8'));
  const targetEnvPath = path.join(root, '.env');
  const targetEnv = existsSync(targetEnvPath) ? parseDotEnvText(readFileSync(targetEnvPath, 'utf8')) : {};
  const domainInfo = state.domain?.apexDomain
    ? state.domain
    : normalizeDomainInfo(state.domain?.canonicalOrigin || state.canonicalUrl || '');

  return { root, statePath, state, targetEnvPath, targetEnv, domainInfo };
}

export async function planDeployment({
  projectDir,
  envFile = null,
  homeDir = os.homedir(),
  fetchImpl = fetch,
}) {
  const ctx = loadTargetSiteContext(projectDir);
  const { env, loadedFiles } = loadWebSkillsEnv({ cwd: ctx.root, envFile, homeDir });
  const cfTokens = discoverCloudflareTokens(env);

  let cloudflareZone = null;
  let cloudflareError = null;
  try {
    const z = await findCloudflareZone(ctx.domainInfo.apexDomain, env, { fetchImpl });
    cloudflareZone = { tokenKey: z.tokenKey, zoneId: z.zoneId, zoneName: z.zoneName };
  } catch (err) {
    cloudflareError = err.message;
  }

  const ga4EventTracking = auditGa4EventTracking({ projectDir: ctx.root });
  const apiBaseUrl = extractApiBaseUrlFromProject(ctx.root);
  const trackingCorsPreflight = apiBaseUrl
    ? await probeBackendCorsHeaders({
        apiBaseUrl,
        canonicalOrigin: ctx.domainInfo.canonicalOrigin,
        fetchImpl,
      })
    : { probedUrl: null, reachable: false, ok: false, skipped: true, missingHeaders: [], warning: null };

  return {
    mode: 'plan',
    projectDir: ctx.root,
    slug: ctx.state.slug,
    brandName: ctx.state.brandName,
    domain: ctx.domainInfo,
    deploymentUnlocked: Boolean(ctx.state.deploymentUnlocked),
    loadedEnvFiles: loadedFiles,
    checks: {
      publicGoogleClientId: Boolean(ctx.targetEnv.PUBLIC_GOOGLE_CLIENT_ID?.trim()),
      github: Boolean((env.GITHUB_PAT || env.GITHUB_TOKEN)?.trim() && env.GITHUB_OWNER?.trim()),
      vercel: Boolean(env.VERCEL_TOKEN?.trim()),
      vercelScope: env.VERCEL_TEAM_ID?.trim() ? `team:${env.VERCEL_TEAM_ID.trim()}` : 'personal',
      cloudflareTokenCount: cfTokens.length,
      cloudflareZone,
      cloudflareError,
      googleOAuthAndGa4: Boolean(
        env.GOOGLE_OAUTH_CLIENT_ID?.trim() &&
          env.GOOGLE_OAUTH_CLIENT_SECRET?.trim() &&
          env.GOOGLE_OAUTH_REFRESH_TOKEN?.trim() &&
          env.GA4_ACCOUNT_ID?.trim()
      ),
      ga4EventTracking,
      trackingCorsPreflight,
      gscOperatorShareEmail: env.GCP_OAUTH_ACCOUNT_EMAIL?.trim() || null,
      sslApi: Boolean(
        (env.SITE_DEPLOYMENTS_API_URL || DEFAULT_SITE_DEPLOYMENTS_API_URL).trim() &&
          env.SITE_DEPLOYMENTS_API_TOKEN?.trim() &&
          env.SITE_DEPLOYMENTS_APPLICANT_ID?.trim()
      ),
      previousSslResult: ctx.state.deploymentResult?.ssl || null,
    },
  };
}

export async function applyDeployment({
  projectDir,
  branch = 'main',
  vercelProjectName = '',
  skipGa4 = false,
  skipTrackingAudit = false,
  skipSsl = false,
  skipGsc = false,
  skipApexRedirect = false,
  envFile = null,
  homeDir = os.homedir(),
  fetchImpl = fetch,
  gitRunner = undefined,
  sleepFn = undefined,
}) {
  const ctx = loadTargetSiteContext(projectDir);
  if (!ctx.state.deploymentUnlocked) {
    throw new Error(
      '部署安全闸门拦截：当前站点尚未经过人工确认！请先向用户展示本地预览与 PUBLIC_GOOGLE_CLIENT_ID，收到用户明确指令“部署代码”并执行 site-state.mjs approve-deploy 后再执行部署。'
    );
  }

  // Pre-push GA4 business event & tracking header hard gate
  const trackingAudit = skipGa4 || skipTrackingAudit ? { skipped: true, ok: true } : auditGa4EventTracking({ projectDir: ctx.root });
  if (!skipGa4 && !skipTrackingAudit && trackingAudit.applicable && !trackingAudit.ok) {
    const details = trackingAudit.issues.map((i) => `- [${i.code}] ${i.file}: ${i.message}`).join('\n');
    throw new Error(
      `GA4 事件埋点门禁拦截（推送前阻断）：请先运行 ga4-tracking.mjs install 并补齐以下埋点/白名单项后重新部署：\n${details}`
    );
  }

  const { env } = loadWebSkillsEnv({ cwd: ctx.root, envFile, homeDir });
  const repoName = (vercelProjectName || ctx.state.slug).toLowerCase();
  const report = {
    startedAt: new Date().toISOString(),
    slug: ctx.state.slug,
    brandName: ctx.state.brandName,
    domain: ctx.domainInfo,
    steps: {
      ga4EventTracking: trackingAudit,
    },
  };

  // Match Cloudflare Zone up front (needed for Vercel DNS + GSC DNS TXT)
  const cfZone = await findCloudflareZone(ctx.domainInfo.apexDomain, env, { fetchImpl });
  report.steps.cloudflareZone = { tokenKey: cfZone.tokenKey, zoneId: cfZone.zoneId, zoneName: cfZone.zoneName };

  // Obtain Google Access Token once if GA4 or GSC is enabled
  let googleAccessToken = null;
  if (!skipGa4 || !skipGsc) {
    googleAccessToken = await refreshGoogleAccessToken(env, { fetchImpl });
  }

  // Step 1: GA4 Property & Web Stream + Astro injection (BEFORE Git commit/push!)
  if (!skipGa4) {
    const ga4 = await ensureGa4WebStream({
      accessToken: googleAccessToken,
      accountId: env.GA4_ACCOUNT_ID,
      displayName: ctx.state.brandName || ctx.state.slug,
      canonicalOrigin: ctx.domainInfo.canonicalOrigin,
      apexDomain: ctx.domainInfo.apexDomain,
      fetchImpl,
    });
    const injected = injectGa4IntoAstroProject(ctx.root, ga4.measurementId);
    report.steps.ga4 = { ...ga4, layoutUpdated: injected.layoutUpdated };
  } else {
    report.steps.ga4 = { skipped: true };
  }

  // Step 2: Create/reuse GitHub private repo & push code
  const githubInfo = await ensureGitHubRepoAndPush({
    projectDir: ctx.root,
    repoName,
    branch,
    env,
    fetchImpl,
    ...(gitRunner ? { gitRunner } : {}),
  });
  report.steps.github = githubInfo;

  // Step 3: Vercel project + Production env vars + dual-domain 308 + Cloudflare DNS + build + HTTPS probe
  const vercelInfo = await deployToVercel({
    projectDir: ctx.root,
    projectName: repoName,
    githubInfo,
    domainInfo: ctx.domainInfo,
    cloudflareZone: cfZone,
    env,
    skipApexRedirect,
    fetchImpl,
    ...(sleepFn ? { sleepFn } : {}),
  });
  report.steps.vercel = vercelInfo;

  // Step 4: Backend SSL certificate deployment (strictly non-idempotent guard — persist immediately!)
  const priorSsl = ctx.state.deploymentResult?.ssl;
  if (skipSsl) {
    report.steps.ssl = { skipped: true, reason: '--skip-ssl' };
  } else if (priorSsl?.status === 'verified') {
    report.steps.ssl = { ...priorSsl, reusedFromState: true };
  } else {
    const sslInfo = await deployBackendSsl({
      apexDomain: ctx.domainInfo.apexDomain,
      env,
      fetchImpl,
    });
    report.steps.ssl = sslInfo;
    // Persist SSL outcome immediately so a later GSC failure never causes SSL to re-fire on resume
    ctx.state.updatedAt = new Date().toISOString();
    ctx.state.deploymentResult = {
      ...(ctx.state.deploymentResult || {}),
      ssl: sslInfo,
    };
    atomicWriteJson(ctx.statePath, ctx.state);
  }

  // Step 5: GSC DNS TXT verification + optional operator share + sitemap submission
  if (!skipGsc) {
    const gscInfo = await configureGscForSite({
      accessToken: googleAccessToken,
      apexDomain: ctx.domainInfo.apexDomain,
      canonicalOrigin: ctx.domainInfo.canonicalOrigin,
      cloudflareZone: cfZone,
      shareEmail: env.GCP_OAUTH_ACCOUNT_EMAIL || '',
      fetchImpl,
      ...(sleepFn ? { sleepFn } : {}),
    });
    report.steps.gsc = gscInfo;
  } else {
    report.steps.gsc = { skipped: true };
  }

  report.completedAt = new Date().toISOString();
  const reportPath = path.join(ctx.root, '.site-workspace', 'deploy-report.json');
  atomicWriteJson(reportPath, report);

  // Persist deployment summary back to site-state.json
  const now = report.completedAt;
  ctx.state.updatedAt = now;
  ctx.state.phase = 'production-live';
  ctx.state.stages.deployment = { status: 'completed', updatedAt: now };
  ctx.state.deploymentResult = {
    canonicalUrl: ctx.domainInfo.canonicalOrigin,
    githubUrl: githubInfo.htmlUrl,
    commitSha: githubInfo.commitSha,
    vercelProjectId: vercelInfo.projectId,
    vercelDeploymentId: vercelInfo.deploymentId,
    ga4MeasurementId: report.steps.ga4?.measurementId || null,
    gscSiteUrl: report.steps.gsc?.siteUrl || null,
    ssl: report.steps.ssl || null,
    reportPath,
  };
  atomicWriteJson(ctx.statePath, ctx.state);

  return { report, reportPath };
}

function printChineseDeliveryReceipt(report, reportPath) {
  console.log('==============================================================');
  console.log('✅ 站点正式上线交付清单（Phase B 完成）');
  console.log('==============================================================');
  console.log(`正式网址:     ${report.domain.canonicalOrigin}`);
  console.log(`伴生跳转:     https://${report.domain.companionDomain} -> 308 -> ${report.domain.canonicalOrigin}`);
  console.log(`GitHub 仓库:  ${report.steps.github?.htmlUrl || '-'} (${(report.steps.github?.commitSha || '').slice(0, 8)})`);
  console.log(`Vercel 状态:  ${report.steps.vercel?.readyState || '-'} (ID: ${report.steps.vercel?.deploymentId || '-'})`);
  console.log(`GA4 衡量 ID:  ${report.steps.ga4?.measurementId || '已跳过'} (时区: ${report.steps.ga4?.timeZone || 'Asia/Shanghai'})`);
  console.log(
    `GA4 埋点审计: ${report.steps.ga4EventTracking?.skipped ? '已跳过' : report.steps.ga4EventTracking?.summary || '已通过'}`
  );
  console.log(
    `GSC 收录:     ${report.steps.gsc?.skipped ? '已跳过' : `${report.steps.gsc?.siteUrl} (${report.steps.gsc?.verificationStatus})`}`
  );
  if (!report.steps.gsc?.skipped) {
    const g = report.steps.gsc || {};
    const shareLabel = {
      shared_verified: `✅ 已共享并回查确认: ${g.sharedWith}`,
      already_owner: `✅ 已是所有者: ${g.sharedWith}`,
      skipped: '未配置 GCP_OAUTH_ACCOUNT_EMAIL，跳过',
      failed: `❌ 共享失败: ${g.shareError || '未知原因'}`,
    }[g.shareStatus] || '-';
    console.log(`GSC 权限:     ${shareLabel}`);
    if (Array.isArray(g.ownersAfter)) console.log(`GSC 所有者:   ${g.ownersAfter.join(', ')}`);
    console.log(
      `Sitemap:      ${g.sitemapUrl} -> ${
        g.sitemapVerified
          ? `✅ 已提交并回查确认 (pending=${g.sitemapState?.isPending}, errors=${g.sitemapState?.errors}, warnings=${g.sitemapState?.warnings})`
          : g.sitemapSubmitted
            ? '⚠️ 已提交但回查未确认'
            : `❌ 提交失败 (HTTP ${g.sitemapStatus})`
      }`
    );
  }
  console.log(
    `后端 SSL:     ${report.steps.ssl?.skipped ? '已跳过' : `${report.steps.ssl?.status || '-'} (serviceDomain=${report.steps.ssl?.serviceDomain || '-'}, taskId=${report.steps.ssl?.taskId || '-'})`}`
  );
  console.log(`完整报告:     ${reportPath}`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [command, ...rest] = process.argv.slice(2);
  const { values } = parseArgs({
    args: rest,
    options: {
      project: { type: 'string' },
      domain: { type: 'string' },
      branch: { type: 'string', default: 'main' },
      name: { type: 'string' },
      'env-file': { type: 'string' },
      'skip-ga4': { type: 'boolean', default: false },
      'skip-tracking-audit': { type: 'boolean', default: false },
      'skip-ssl': { type: 'boolean', default: false },
      'skip-gsc': { type: 'boolean', default: false },
      'no-apex-redirect': { type: 'boolean', default: false },
      json: { type: 'boolean', default: false },
    },
  });

  if (command === 'plan') {
    if (!values.project) throw new Error('plan 子命令需要传入 --project <站点目录>');
    const res = await planDeployment({ projectDir: values.project, envFile: values['env-file'] || null });
    console.log(JSON.stringify(res, null, 2));
  } else if (command === 'apply') {
    if (!values.project) throw new Error('apply 子命令需要传入 --project <站点目录>');
    const { report, reportPath } = await applyDeployment({
      projectDir: values.project,
      branch: values.branch,
      vercelProjectName: values.name || '',
      skipGa4: values['skip-ga4'],
      skipTrackingAudit: values['skip-tracking-audit'],
      skipSsl: values['skip-ssl'],
      skipGsc: values['skip-gsc'],
      skipApexRedirect: values['no-apex-redirect'],
      envFile: values['env-file'] || null,
    });
    if (values.json) {
      console.log(JSON.stringify({ report, reportPath }, null, 2));
    } else {
      printChineseDeliveryReceipt(report, reportPath);
    }
  } else if (command === 'ssl') {
    const domain = values.domain
      ? normalizeDomainInfo(values.domain).apexDomain
      : values.project
        ? loadTargetSiteContext(values.project).domainInfo.apexDomain
        : '';
    if (!domain) throw new Error('ssl 子命令需要传入 --domain <根域名> 或 --project <站点目录>');
    const { env } = loadWebSkillsEnv({ envFile: values['env-file'] || null });
    const res = await deployBackendSsl({ apexDomain: domain, env });
    console.log(JSON.stringify(res, null, 2));
  } else if (command === 'gsc') {
    if (!values.project) throw new Error('gsc 子命令需要传入 --project <站点目录>');
    const ctx = loadTargetSiteContext(values.project);
    const { env } = loadWebSkillsEnv({ cwd: ctx.root, envFile: values['env-file'] || null });
    const cfZone = await findCloudflareZone(ctx.domainInfo.apexDomain, env);
    const accessToken = await refreshGoogleAccessToken(env);
    const res = await configureGscForSite({
      accessToken,
      apexDomain: ctx.domainInfo.apexDomain,
      canonicalOrigin: ctx.domainInfo.canonicalOrigin,
      cloudflareZone: cfZone,
      shareEmail: env.GCP_OAUTH_ACCOUNT_EMAIL || '',
    });
    console.log(JSON.stringify(res, null, 2));
  } else {
    console.error('用法: deploy-site.mjs <plan|apply|ssl|gsc> --project <站点目录> [--skip-ssl] [--skip-ga4] [--skip-gsc]');
    process.exit(1);
  }
}
