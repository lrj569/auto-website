#!/usr/bin/env node
import {
  existsSync, lstatSync, mkdtempSync, readFileSync, realpathSync, rmSync, unlinkSync, writeFileSync,
} from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { setTimeout as delay } from 'node:timers/promises';
import {
  getUserWebSkillsDir, normalizeGitHubHttpsUrl, parseDotEnvText, runGitNonInteractive,
} from './_lib/runtime.mjs';
import { checkPaths, differences, scanFiles, syncPackage, validatePackage } from './_lib/bundle.mjs';

const script = fileURLToPath(import.meta.url);
const packageRoot = path.resolve(path.dirname(script), '..');
const publicRepo = 'lrj569/auto-website';
const prefix = 'skills/auto-website/';

export function isDevSourceRepo(orchestratorDir) {
  const resolvedOrch = path.resolve(orchestratorDir);
  const skillsRoot = path.dirname(resolvedOrch);
  const repoRoot = path.dirname(skillsRoot);
  if (path.basename(skillsRoot) !== 'skills') return false;
  const pkgPath = path.join(repoRoot, 'package.json');
  const srcRuntime = path.join(repoRoot, 'src', 'lib', 'runtime.mjs');
  const syncScript = path.join(repoRoot, 'scripts', 'sync-lib.mjs');
  if (!existsSync(pkgPath) || !existsSync(srcRuntime) || !existsSync(syncScript)) {
    return false;
  }
  try {
    const pkg = JSON.parse(readFileSync(pkgPath, 'utf8'));
    return pkg?.name === 'web-skills';
  } catch {
    return false;
  }
}

function isReadOnlyPluginCachePath(dirPath) {
  const norm = path.resolve(dirPath).replaceAll('\\', '/').toLowerCase();
  return norm.includes('/plugins/');
}

function gitTree(entries) {
  const files = new Map();
  for (const { path: name, mode, type, sha } of entries) {
    if (!name.startsWith(prefix) || type === 'tree') continue;
    if (type !== 'blob' || !['100644', '100755'].includes(mode) || !/^[a-f0-9]{40}$/.test(sha)) {
      throw new Error('非法远程对象 ' + name);
    }
    const file = name.slice(prefix.length);
    if (files.has(file)) throw new Error('重复远程文件 ' + file);
    files.set(file, sha);
  }
  checkPaths(files);
  return files;
}

async function remoteTree(url, branch, token, request) {
  if (path.isAbsolute(url) || url.startsWith('file://')) {
    const cwd = url.startsWith('file://') ? fileURLToPath(url) : url;
    const sha = runGitNonInteractive(['rev-parse', '--verify', 'refs/heads/' + branch], { cwd }).trim();
    const listing = runGitNonInteractive(['ls-tree', '-rz', sha, '--', prefix], { cwd });
    const entries = listing.split('\0').filter(Boolean).map(line => {
      const [mode, type, id] = line.slice(0, line.indexOf('\t')).split(' ');
      return { mode, type, sha: id, path: line.slice(line.indexOf('\t') + 1) };
    });
    return { sha, files: gitTree(entries) };
  }
  const repo = url.match(/^https:\/\/github\.com\/([\w.-]+\/[\w.-]+)\.git$/)?.[1];
  if (!repo) throw new Error('无效的 GitHub 来源');
  async function get(route) {
    const res = await request('https://api.github.com/repos/' + repo + route, {
      headers: token ? { Authorization: 'Bearer ' + token } : {},
      signal: AbortSignal.timeout(15000), redirect: 'error',
    });
    if (!res.ok) throw new Error('GitHub HTTP ' + res.status + '，请检查网络、读取权限和限流');
    return res.json();
  }
  const { sha } = await get('/commits/' + encodeURIComponent(branch));
  if (!/^[a-f0-9]{40}$/.test(sha)) throw new Error('无效的远程提交');
  const tree = await get('/git/trees/' + sha + '?recursive=1');
  if (!tree.truncated) return { sha, files: gitTree(tree.tree) };

  // A truncated response cannot determine deletions. Walk only the package subtree.
  const entries = [];
  async function collect(id, base) {
    const page = await get('/git/trees/' + id);
    if (page.truncated) throw new Error('远程目录清单不完整');
    for (const item of page.tree) {
      const name = base + item.path;
      if (item.type === 'tree') {
        if (prefix.startsWith(name + '/') || name.startsWith(prefix)) await collect(item.sha, name + '/');
      } else entries.push({ ...item, path: name });
    }
  }
  await collect(sha, '');
  return { sha, files: gitTree(entries) };
}

async function acquireLock(root) {
  const file = path.join(path.dirname(root), '.auto-website.update.lock');
  for (let attempt = 0; attempt < 12; attempt++) {
    try {
      writeFileSync(file, String(process.pid), { flag: 'wx', mode: 0o600 });
      return () => unlinkSync(file);
    } catch (error) {
      if (error.code !== 'EEXIST') throw error;
    }
    try {
      const pid = Number(readFileSync(file, 'utf8'));
      if (Number.isSafeInteger(pid) && pid > 0) process.kill(pid, 0);
    } catch (error) {
      if (error.code === 'ENOENT') continue;
      if (error.code === 'ESRCH') {
        try { unlinkSync(file); } catch (err) { if (err.code !== 'ENOENT') throw err; }
        continue;
      }
    }
    await delay(250);
  }
  throw new Error('更新锁仍被占用 ' + file);
}

export async function checkForUpdates({
  orchestratorDir = packageRoot, repo, branch, envFile, checkOnly = false,
  homeDir = os.homedir(), force = false, request = fetch,
} = {}) {
  const requested = path.resolve(orchestratorDir);
  if (lstatSync(requested).isSymbolicLink()) throw new Error('拒绝链接目录 ' + requested);
  const root = realpathSync(requested);
  if (isDevSourceRepo(root)) return { ok: true, status: 'skipped_dev_repo', reloadRequired: false };
  if (isReadOnlyPluginCachePath(requested) || isReadOnlyPluginCachePath(root)) throw new Error('请通过插件安装渠道更新 ' + root);
  if (path.basename(root) !== 'auto-website' || !existsSync(path.join(root, 'scripts', 'check-update.mjs'))
      || !existsSync(path.join(root, 'SKILL.md'))) {
    throw new Error('无法确认安装位置 ' + root);
  }
  const envCandidates = [
    path.join(getUserWebSkillsDir(homeDir), '.env'),
    path.join(root, '.env'),
    ...(envFile ? [path.resolve(envFile)] : []),
  ];
  const fileEnv = {};
  for (const candidate of envCandidates) {
    if (existsSync(candidate) && lstatSync(candidate).isFile()) {
      for (const [k, v] of Object.entries(parseDotEnvText(readFileSync(candidate, 'utf8')))) {
        if (v === '' && fileEnv[k] !== undefined && fileEnv[k] !== '') continue;
        fileEnv[k] = v;
      }
    }
  }
  const env = { ...fileEnv, ...process.env };
  const source = repo || env.WEB_SKILLS_REPO || publicRepo;
  const ref = branch || env.WEB_SKILLS_BRANCH || 'main';
  const local = path.isAbsolute(source) || source.startsWith('file://');
  const url = local ? source : normalizeGitHubHttpsUrl(source);
  const anonymous = local || url.toLowerCase() === normalizeGitHubHttpsUrl(publicRepo);
  const token = anonymous ? '' : (env.WEB_SKILLS_TOKEN || '').trim();
  const release = checkOnly ? null : await acquireLock(root);
  let tmp;
  try {
    const { sha, files } = await remoteTree(url, ref, token, request);
    const changed = differences(scanFiles(root), files);
    const reloadRequired = changed.some(file => file.endsWith('.md') || file === 'agents/openai.yaml');
    const result = { ok: true, commitSha: sha, changed, reloadRequired };
    if (!changed.length) validatePackage(root, false);
    if (!changed.length && !force) return { ...result, status: 'up_to_date' };
    if (checkOnly) return { ...result, status: changed.length ? 'available' : 'up_to_date' };

    tmp = mkdtempSync(path.join(os.tmpdir(), 'auto-website-'));
    const git = args => runGitNonInteractive(args, { cwd: tmp, githubPat: token, timeoutMs: 60000 });
    git(['init', '--quiet']);
    git(['fetch', '--no-tags', '--depth=1', '--', url, sha]);
    git(['-c', 'core.autocrlf=false', 'checkout', sha, '--', prefix]);
    const candidate = path.join(tmp, prefix);
    if (differences(validatePackage(candidate), files).length) throw new Error('候选包与远端文件树不一致');
    syncPackage(candidate, root, files);
    return { ...result, status: 'updated' };
  } finally {
    try { if (tmp) rmSync(tmp, { recursive: true, force: true }); }
    finally { release?.(); }
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === script) {
  const { values } = parseArgs({ options: {
    repo: { type: 'string' }, branch: { type: 'string' }, force: { type: 'boolean' },
    'env-file': { type: 'string' }, 'orchestrator-dir': { type: 'string' }, 'check-only': { type: 'boolean' },
  } });
  try {
    const result = await checkForUpdates({
      repo: values.repo, branch: values.branch, force: values.force, checkOnly: values['check-only'],
      envFile: values['env-file'], orchestratorDir: values['orchestrator-dir'],
    });
    console.log(JSON.stringify(result, null, 2));
  } catch (error) {
    console.log(JSON.stringify({ ok: false, status: 'failed', message: error.message }));
    process.exitCode = 1;
  }
}
