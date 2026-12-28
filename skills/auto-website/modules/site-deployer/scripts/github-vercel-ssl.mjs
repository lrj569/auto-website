// Cross-platform GitHub Repo Push + Vercel Dual-Domain Deployment + Backend SSL Deployment
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { parseDotEnvText, runGitNonInteractive } from '../../../scripts/_lib/runtime.mjs';
import { ensureDnsRecord } from './cloudflare-dns.mjs';

const GITHUB_API_BASE = 'https://api.github.com';
const VERCEL_API_BASE = 'https://api.vercel.com';
export const DEFAULT_SITE_DEPLOYMENTS_API_URL = '';
export const DEFAULT_SITE_DEPLOYMENTS_TIMEOUT_MS = 960000;
const TERMINAL_VERCEL_STATES = new Set(['ERROR', 'CANCELED', 'DELETED']);

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function assertNoSecretsTrackedInGit(projectDir, { gitRunner = runGitNonInteractive } = {}) {
  const tracked = gitRunner(['ls-files'], { cwd: projectDir })
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  const forbidden = tracked.filter(
    (file) =>
      file === '.env' ||
      /^\.env\.(?!example$)/i.test(path.basename(file)) ||
      file.startsWith('.site-workspace/') ||
      /\.pem$|\.key$|\.dpapi$/i.test(file)
  );
  if (forbidden.length > 0) {
    throw new Error(`安全门禁拦截：以下敏感或过程文件已被 Git 追踪，严禁推送: ${forbidden.join(', ')}`);
  }
}

export async function ensureGitHubRepoAndPush({
  projectDir,
  repoName,
  branch = 'main',
  env,
  fetchImpl = fetch,
  gitRunner = runGitNonInteractive,
}) {
  const githubPat = String(env.GITHUB_PAT || env.GITHUB_TOKEN || '').trim();
  const owner = String(env.GITHUB_OWNER || '').trim();
  if (!githubPat || !owner) {
    throw new Error('缺少 GITHUB_PAT 或 GITHUB_OWNER，无法自动建仓与推送代码。');
  }

  const headers = {
    Authorization: `Bearer ${githubPat}`,
    Accept: 'application/vnd.github+json',
    'Content-Type': 'application/json',
    'User-Agent': 'web-skills-site-deployer',
  };

  // 1. Check if repo already exists
  const checkRes = await fetchImpl(`${GITHUB_API_BASE}/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repoName)}`, {
    headers,
  });
  let repoData;
  let created = false;
  if (checkRes.status === 200) {
    repoData = await checkRes.json();
  } else if (checkRes.status === 404) {
    // Auto-detect whether GITHUB_OWNER is a User or an Organization
    const ownerRes = await fetchImpl(`${GITHUB_API_BASE}/users/${encodeURIComponent(owner)}`, { headers });
    const ownerInfo = await ownerRes.json().catch(() => ({}));
    const isOrg = ownerInfo.type === 'Organization';
    const createEndpoint = isOrg
      ? `${GITHUB_API_BASE}/orgs/${encodeURIComponent(owner)}/repos`
      : `${GITHUB_API_BASE}/user/repos`;

    const createRes = await fetchImpl(createEndpoint, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        name: repoName,
        private: true,
        auto_init: false,
      }),
    });
    repoData = await createRes.json().catch(() => ({}));
    if (!createRes.ok) {
      throw new Error(`创建 GitHub 私有仓库 ${owner}/${repoName} 失败 (HTTP ${createRes.status}): ${repoData.message || ''}`);
    }
    created = true;
  } else {
    const errBody = await checkRes.json().catch(() => ({}));
    throw new Error(`检查 GitHub 仓库 ${owner}/${repoName} 失败 (HTTP ${checkRes.status}): ${errBody.message || ''}`);
  }

  // 2. Ensure clean Git repo, verify no tracked secrets, stage & commit if needed
  if (!existsSync(path.join(projectDir, '.git'))) {
    gitRunner(['init', '-b', branch], { cwd: projectDir });
  }
  if (env.GITHUB_GIT_NAME?.trim()) {
    gitRunner(['config', 'user.name', env.GITHUB_GIT_NAME.trim()], { cwd: projectDir });
  }
  if (env.GITHUB_GIT_EMAIL?.trim()) {
    gitRunner(['config', 'user.email', env.GITHUB_GIT_EMAIL.trim()], { cwd: projectDir });
  }

  gitRunner(['add', '-A'], { cwd: projectDir });
  assertNoSecretsTrackedInGit(projectDir, { gitRunner });

  const statusOut = gitRunner(['status', '--porcelain'], { cwd: projectDir }).trim();
  if (statusOut) {
    gitRunner(['commit', '-m', 'chore: prepare production release'], { cwd: projectDir });
  }
  const commitSha = gitRunner(['rev-parse', 'HEAD'], { cwd: projectDir }).trim();

  // 3. Configure clean credential-free origin remote and push via non-interactive header
  const cleanRemoteUrl = `https://github.com/${owner}/${repoName}.git`;
  const existingRemotes = gitRunner(['remote'], { cwd: projectDir }).split(/\r?\n/).map((s) => s.trim());
  if (existingRemotes.includes('origin')) {
    gitRunner(['remote', 'set-url', 'origin', cleanRemoteUrl], { cwd: projectDir });
  } else {
    gitRunner(['remote', 'add', 'origin', cleanRemoteUrl], { cwd: projectDir });
  }
  gitRunner(['push', '-u', 'origin', `HEAD:refs/heads/${branch}`], { cwd: projectDir, githubPat });

  return {
    owner,
    repoName,
    fullName: `${owner}/${repoName}`,
    repoId: repoData.id || null,
    htmlUrl: repoData.html_url || `https://github.com/${owner}/${repoName}`,
    branch,
    commitSha,
    created,
  };
}

function vercelUrl(endpoint, teamId) {
  const url = new URL(`${VERCEL_API_BASE}${endpoint}`);
  if (teamId) url.searchParams.set('teamId', teamId);
  return url.toString();
}

async function vercelRequest(token, teamId, endpoint, { method = 'GET', body = null, fetchImpl = fetch } = {}) {
  const res = await fetchImpl(vercelUrl(endpoint, teamId), {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, data };
}

export async function deployToVercel({
  projectDir,
  projectName,
  githubInfo,
  domainInfo,
  cloudflareZone,
  env,
  skipApexRedirect = false,
  sleepFn = sleep,
  pollIntervalMs = 5000,
  maxPollAttempts = 90,
  fetchImpl = fetch,
}) {
  const token = String(env.VERCEL_TOKEN || '').trim();
  const teamId = String(env.VERCEL_TEAM_ID || '').trim();
  if (!token) throw new Error('缺少 VERCEL_TOKEN，无法部署到 Vercel。');

  const targetEnvPath = path.join(projectDir, '.env');
  const targetEnv = existsSync(targetEnvPath) ? parseDotEnvText(readFileSync(targetEnvPath, 'utf8')) : {};
  const googleClientId = String(targetEnv.PUBLIC_GOOGLE_CLIENT_ID || '').trim();
  const gaMeasurementId = String(targetEnv.PUBLIC_GA_MEASUREMENT_ID || '').trim();
  if (!googleClientId) {
    throw new Error('目标站点 .env 缺少 PUBLIC_GOOGLE_CLIENT_ID，请先完成 Google 登录配置。');
  }

  // 1. Reuse or create Vercel project linked to GitHub repo
  const projCheck = await vercelRequest(token, teamId, `/v9/projects/${encodeURIComponent(projectName)}`, { fetchImpl });
  let project;
  let projectCreated = false;
  if (projCheck.ok) {
    project = projCheck.data;
  } else if (projCheck.status === 404) {
    const createProj = await vercelRequest(token, teamId, '/v10/projects', {
      method: 'POST',
      body: {
        name: projectName,
        framework: 'astro',
        gitRepository: {
          type: 'github',
          repo: githubInfo.fullName,
        },
      },
      fetchImpl,
    });
    if (!createProj.ok) {
      throw new Error(`创建 Vercel 项目 "${projectName}" 失败 (HTTP ${createProj.status}): ${JSON.stringify(createProj.data)}`);
    }
    project = createProj.data;
    projectCreated = true;
  } else {
    throw new Error(`查询 Vercel 项目 "${projectName}" 失败 (HTTP ${projCheck.status}): ${JSON.stringify(projCheck.data)}`);
  }

  // 2. Sync Production environment variables BEFORE triggering build
  const varsToSync = [{ key: 'PUBLIC_GOOGLE_CLIENT_ID', value: googleClientId }];
  if (gaMeasurementId) {
    varsToSync.push({ key: 'PUBLIC_GA_MEASUREMENT_ID', value: gaMeasurementId });
  }
  const existingEnvsRes = await vercelRequest(token, teamId, `/v9/projects/${project.id}/env`, { fetchImpl });
  const existingEnvs = existingEnvsRes.data?.envs || [];
  for (const item of varsToSync) {
    const match = existingEnvs.find((e) => e.key === item.key && Array.isArray(e.target) && e.target.includes('production'));
    if (match) {
      const upd = await vercelRequest(token, teamId, `/v9/projects/${project.id}/env/${match.id}`, {
        method: 'PATCH',
        body: { value: item.value, target: ['production'], type: 'plain' },
        fetchImpl,
      });
      if (!upd.ok) {
        throw new Error(`更新 Vercel 环境变量 ${item.key} 失败 (HTTP ${upd.status}): ${JSON.stringify(upd.data)}`);
      }
    } else {
      const add = await vercelRequest(token, teamId, `/v10/projects/${project.id}/env`, {
        method: 'POST',
        body: { key: item.key, value: item.value, target: ['production'], type: 'plain' },
        fetchImpl,
      });
      if (!add.ok) {
        throw new Error(`写入 Vercel 环境变量 ${item.key} 失败 (HTTP ${add.status}): ${JSON.stringify(add.data)}`);
      }
    }
  }

  // 3. Bind canonical domain + optional 308 companion domain in Vercel
  const domainsToBind = [{ name: domainInfo.host, redirect: null, redirectStatusCode: null }];
  if (!skipApexRedirect && domainInfo.companionDomain && domainInfo.companionDomain !== domainInfo.host) {
    domainsToBind.push({
      name: domainInfo.companionDomain,
      redirect: domainInfo.host,
      redirectStatusCode: 308,
    });
  }

  const dnsChanges = [];
  for (const dom of domainsToBind) {
    const addDom = await vercelRequest(token, teamId, `/v10/projects/${project.id}/domains`, {
      method: 'POST',
      body: {
        name: dom.name,
        ...(dom.redirect ? { redirect: dom.redirect, redirectStatusCode: dom.redirectStatusCode } : {}),
      },
      fetchImpl,
    });
    if (!addDom.ok && addDom.status !== 409) {
      throw new Error(`Vercel 绑定域名 ${dom.name} 失败 (HTTP ${addDom.status}): ${JSON.stringify(addDom.data)}`);
    }

    // Query Vercel recommended DNS target for this domain
    const cfgRes = await vercelRequest(
      token,
      teamId,
      `/v6/domains/${encodeURIComponent(dom.name)}/config?projectIdOrName=${encodeURIComponent(project.id)}`,
      { fetchImpl }
    );
    const isApex = dom.name === domainInfo.apexDomain;
    if (isApex) {
      const recommendedIp = cfgRes.data?.recommendedIPv4?.[0]?.value?.[0] || '76.76.21.21';
      const dnsRes = await ensureDnsRecord(
        cloudflareZone,
        { type: 'A', name: dom.name, content: recommendedIp, proxied: false },
        { fetchImpl }
      );
      dnsChanges.push({ domain: dom.name, type: 'A', value: recommendedIp, action: dnsRes.action });
    } else {
      const recommendedCname = cfgRes.data?.recommendedCNAME?.[0]?.value || 'cname.vercel-dns.com';
      const dnsRes = await ensureDnsRecord(
        cloudflareZone,
        { type: 'CNAME', name: dom.name, content: recommendedCname, proxied: false },
        { fetchImpl }
      );
      dnsChanges.push({ domain: dom.name, type: 'CNAME', value: recommendedCname, action: dnsRes.action });
    }
  }

  // 4. Trigger production deployment from confirmed GitHub commit SHA
  const deployRes = await vercelRequest(token, teamId, '/v13/deployments', {
    method: 'POST',
    body: {
      name: projectName,
      project: project.id,
      target: 'production',
      gitSource: {
        type: 'github',
        org: githubInfo.owner,
        repo: githubInfo.repoName,
        ref: githubInfo.branch,
        sha: githubInfo.commitSha,
        ...(githubInfo.repoId ? { repoId: githubInfo.repoId } : {}),
      },
    },
    fetchImpl,
  });
  if (!deployRes.ok || !deployRes.data.id) {
    throw new Error(`触发 Vercel 生产部署失败 (HTTP ${deployRes.status}): ${JSON.stringify(deployRes.data)}`);
  }

  // 5. Poll deployment until READY
  const deploymentId = deployRes.data.id;
  let finalDeployment = deployRes.data;
  for (let i = 0; i < maxPollAttempts; i += 1) {
    const state = String(finalDeployment.readyState || finalDeployment.status || '').toUpperCase();
    if (state === 'READY') break;
    if (TERMINAL_VERCEL_STATES.has(state)) {
      throw new Error(`Vercel 构建失败 (${state}): deploymentId=${deploymentId}`);
    }
    await sleepFn(pollIntervalMs);
    const pollRes = await vercelRequest(token, teamId, `/v13/deployments/${deploymentId}`, { fetchImpl });
    if (pollRes.ok) finalDeployment = pollRes.data;
  }

  const finalState = String(finalDeployment.readyState || finalDeployment.status || '').toUpperCase();
  if (finalState !== 'READY') {
    throw new Error(`Vercel 构建轮询超时 (当前状态: ${finalState}, deploymentId=${deploymentId})`);
  }

  // 6. Verify public HTTPS 200 on canonical & 308 on companion (with brief retries for fresh TLS issuance)
  const canonicalProbe = await probeUrl(domainInfo.canonicalOrigin, { fetchImpl, sleepFn });
  let companionProbe = null;
  if (!skipApexRedirect && domainInfo.companionDomain && domainInfo.companionDomain !== domainInfo.host) {
    companionProbe = await probeUrl(`https://${domainInfo.companionDomain}`, { fetchImpl, sleepFn });
  }

  return {
    projectId: project.id,
    projectName: project.name || projectName,
    projectCreated,
    deploymentId,
    deploymentUrl: finalDeployment.url ? `https://${finalDeployment.url}` : null,
    readyState: finalState,
    syncedEnvKeys: varsToSync.map((v) => v.key),
    dnsChanges,
    httpsCheck: {
      canonical: canonicalProbe,
      companion: companionProbe,
    },
  };
}

async function probeUrl(url, { fetchImpl = fetch, sleepFn = sleep, retries = 3, retryDelayMs = 5000 } = {}) {
  let lastResult = { url, status: 0, location: null, ok: false };
  for (let attempt = 0; attempt < retries; attempt += 1) {
    if (attempt > 0) await sleepFn(retryDelayMs);
    try {
      const res = await fetchImpl(url, { method: 'GET', redirect: 'manual' });
      const ok = res.status === 200 || res.status === 308 || res.status === 301;
      lastResult = {
        url,
        status: res.status,
        location: res.headers.get('location') || null,
        ok,
      };
      if (ok) return lastResult;
    } catch (err) {
      lastResult = { url, status: 0, location: null, ok: false, error: err.message };
    }
  }
  return lastResult;
}

export async function deployBackendSsl({
  apexDomain,
  env,
  timeoutMs = DEFAULT_SITE_DEPLOYMENTS_TIMEOUT_MS,
  fetchImpl = fetch,
}) {
  const domain = String(apexDomain || '').trim().toLowerCase().replace(/^www\./, '').replace(/\.$/, '');
  const endpoint = String(env.SITE_DEPLOYMENTS_API_URL || DEFAULT_SITE_DEPLOYMENTS_API_URL).trim();
  const token = String(env.SITE_DEPLOYMENTS_API_TOKEN || '').trim();
  const applicant = String(env.SITE_DEPLOYMENTS_APPLICANT_ID || '').trim();

  if (!domain || !domain.includes('.')) {
    throw new Error(`无效的 SSL 根域名: "${apexDomain}"`);
  }
  if (!endpoint) throw new Error('缺少 SITE_DEPLOYMENTS_API_URL');
  if (!token) throw new Error('缺少 SITE_DEPLOYMENTS_API_TOKEN，无法调用后端 SSL 证书部署接口。');
  if (!applicant) throw new Error('缺少 SITE_DEPLOYMENTS_APPLICANT_ID，无法调用后端 SSL 证书部署接口。');

  const requestedAt = new Date().toISOString();
  let res;
  try {
    res = await fetchImpl(endpoint, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        register_domain: domain,
        applicant_feishu_id: applicant,
      }),
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (err) {
    throw new Error(
      `SSL 证书接口请求失败或超时（严禁盲目自动重试！请核查后决定是否加 --skip-ssl 续跑）：requestedAt=${requestedAt}, register_domain=${domain}, error=${err.message}`
    );
  }

  const payload = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(
      `SSL 证书接口返回 HTTP ${res.status}（严禁盲目自动重试！requestedAt=${requestedAt}, register_domain=${domain}）: ${payload.error || payload.message || ''}`
    );
  }

  const success = payload?.success === true;
  const deployStatus = String(payload?.deploy_result?.status || (success ? 'success' : 'unknown'));
  const serviceDomain = payload?.service_domain ? String(payload.service_domain) : null;
  const taskId = payload?.deploy_submit?.task_id ? String(payload.deploy_submit.task_id) : null;
  const errorDetail = payload?.deploy_result?.error || payload?.error || null;

  return {
    status: success && deployStatus === 'success' ? 'verified' : deployStatus === 'timeout' ? 'timeout' : 'failed',
    success,
    deployStatus,
    registerDomain: domain,
    serviceDomain,
    taskId,
    requestedAt,
    error: errorDetail,
  };
}
