// AUTO-SYNCED CORE RUNTIME — Edit src/lib/runtime.mjs and run `npm run sync`
import { execFileSync } from 'node:child_process';
import { randomUUID, createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __runtimeDir = path.dirname(fileURLToPath(import.meta.url));
const __normalizedRuntimeDir = __runtimeDir.replaceAll('\\', '/');

function isPathInside(parentDir, childDir) {
  if (!parentDir || !childDir) return false;
  const rel = path.relative(path.resolve(parentDir), path.resolve(childDir));
  return rel === '' || (rel !== '..' && !rel.startsWith(`..${path.sep}`) && !path.isAbsolute(rel));
}

function isWebSkillsSourceRepoRoot(candidateDir) {
  if (!candidateDir) return false;
  const resolved = path.resolve(candidateDir);
  return (
    existsSync(path.join(resolved, 'package.json')) &&
    existsSync(path.join(resolved, 'src', 'lib', 'runtime.mjs')) &&
    existsSync(path.join(resolved, 'scripts', 'sync-lib.mjs'))
  );
}

const RUNTIME_SKILL_ROOT = __normalizedRuntimeDir.endsWith('/scripts/_lib')
  ? path.resolve(__runtimeDir, '..', '..')
  : null;

const RUNTIME_BUNDLE_ROOT = __normalizedRuntimeDir.endsWith('/scripts/_lib')
  ? (() => {
      const maybeRepoRoot = path.resolve(__runtimeDir, '..', '..', '..', '..');
      return isWebSkillsSourceRepoRoot(maybeRepoRoot) ? maybeRepoRoot : null;
    })()
  : __normalizedRuntimeDir.endsWith('/src/lib')
    ? path.resolve(__runtimeDir, '..', '..')
    : null;

export const COMPANION_SKILLS = [
  {
    name: 'ui-ux-pro-max',
    requiredMarker: 'scripts/search.py',
    description: '界面风格与设计推理库（50+27 种风格）',
  },
  {
    name: 'lossless-webp-compressor',
    requiredMarker: 'scripts/compress_images_to_webp.py',
    description: '静态图片感知无损 WebP 压缩器',
  },
  {
    name: 'video-compressor',
    requiredMarker: 'scripts/compress_videos.py',
    description: '视频 H.264 MP4 压缩与首帧 WebP 封面生成器',
  },
];

export function getUserWebSkillsDir(homeDir = os.homedir()) {
  if (process.env.WEB_SKILLS_HOME && process.env.WEB_SKILLS_HOME.trim()) {
    return path.resolve(process.env.WEB_SKILLS_HOME.trim());
  }
  return path.join(homeDir, '.web-skills');
}

export function getStyleLedgerPath(homeDir = os.homedir()) {
  const dir = getUserWebSkillsDir(homeDir);
  mkdirSync(dir, { recursive: true });
  return path.join(dir, 'style-ledger.json');
}

export function resolveMediaApiConfig(env = {}) {
  const sharedToken = String(env.CY_AUO_API_TOKEN ?? '').trim();
  const sharedBase = String(env.CY_AUO_API_BASE ?? '').trim().replace(/\/+$/, '');

  const buildEndpoint = (kind, actionPath) => {
    const rawBase = String(env[`${kind}_API_BASE_URL`] ?? '').trim().replace(/\/+$/, '') || sharedBase;
    const apiKey = String(env[`${kind}_API_KEY`] ?? '').trim() || sharedToken;
    const rawModel = String(env[`${kind}_API_MODEL`] ?? '').trim().replace(/^\/+|\/+$/g, '');
    const routeModel = rawModel ? (rawModel.includes('/') ? rawModel : `wavespeedai/${rawModel}`) : '';
    const ready = Boolean(rawBase && apiKey && routeModel);
    return {
      ready,
      baseUrl: rawBase,
      apiKey,
      model: rawModel,
      routeModel,
      submitUrl: ready ? `${rawBase}/task/${routeModel}/${actionPath}` : '',
      checkUrlBase: ready ? `${rawBase}/task/${routeModel}/check` : '',
      r2UploadUrl: rawBase ? `${rawBase}/r2/upload` : '',
    };
  };

  return {
    image: buildEndpoint('IMAGE', 'text-to-image'),
    video: buildEndpoint('VIDEO', 'text-to-video'),
  };
}

export function getCacheDir(namespace = 'general', homeDir = os.homedir()) {
  const dir = path.join(getUserWebSkillsDir(homeDir), 'cache', namespace);
  mkdirSync(dir, { recursive: true });
  return dir;
}

export function getCredentialsDir(homeDir = os.homedir()) {
  const dir = path.join(getUserWebSkillsDir(homeDir), 'credentials');
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  return dir;
}

export function getAgentSkillTargets(homeDir = os.homedir()) {
  return {
    claude: path.join(homeDir, '.claude', 'skills'),
    antigravity: path.join(homeDir, '.gemini', 'config', 'skills'),
    codex: path.join(homeDir, '.codex', 'skills'),
  };
}

export function parseDotEnvText(rawText) {
  const result = {};
  const clean = String(rawText ?? '').replace(/^\uFEFF/, '');
  for (const rawLine of clean.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const normalized = line.startsWith('export ') ? line.slice(7).trim() : line;
    const eqIndex = normalized.indexOf('=');
    if (eqIndex <= 0) continue;
    const key = normalized.slice(0, eqIndex).trim();
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(key)) continue;
    let value = normalized.slice(eqIndex + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"') && value.length >= 2) ||
      (value.startsWith("'") && value.endsWith("'") && value.length >= 2)
    ) {
      value = value.slice(1, -1);
    } else {
      const commentIdx = value.indexOf(' #');
      if (commentIdx !== -1) {
        value = value.slice(0, commentIdx).trim();
      }
    }
    result[key] = value;
  }
  return result;
}

export function loadWebSkillsEnv({
  cwd = process.cwd(),
  envFile = null,
  homeDir = os.homedir(),
  skillDir = null,
} = {}) {
  const isDefaultHome = path.resolve(homeDir) === path.resolve(os.homedir());
  const activeSkillRoot = skillDir
    ? path.resolve(skillDir)
    : RUNTIME_SKILL_ROOT && (isDefaultHome || isPathInside(homeDir, RUNTIME_SKILL_ROOT))
      ? RUNTIME_SKILL_ROOT
      : null;

  const rawCandidates = [
    path.join(getUserWebSkillsDir(homeDir), '.env'),
    ...(isDefaultHome && RUNTIME_BUNDLE_ROOT ? [path.join(RUNTIME_BUNDLE_ROOT, '.env')] : []),
    ...(isDefaultHome ? [path.join(process.cwd(), '.env')] : []),
    path.join(cwd, '.env'),
    ...(activeSkillRoot ? [path.join(activeSkillRoot, '.env')] : []),
  ];
  if (envFile) {
    rawCandidates.push(path.resolve(cwd, envFile));
  }
  const seen = new Set();
  const candidates = [];
  for (const item of rawCandidates) {
    const resolved = path.resolve(item);
    if (!seen.has(resolved)) {
      seen.add(resolved);
      candidates.push(resolved);
    }
  }

  const merged = {};
  const loadedFiles = [];
  for (const candidate of candidates) {
    if (existsSync(candidate) && statSync(candidate).isFile()) {
      const parsed = parseDotEnvText(readFileSync(candidate, 'utf8'));
      for (const [k, v] of Object.entries(parsed)) {
        if (v === '' && merged[k] !== undefined && merged[k] !== '') {
          continue;
        }
        merged[k] = v;
      }
      loadedFiles.push(candidate);
    }
  }
  return { env: merged, loadedFiles };
}

export function findCompanionSkill(skillName, { cwd = process.cwd(), homeDir = os.homedir() } = {}) {
  const spec = COMPANION_SKILLS.find((item) => item.name === skillName);
  const marker = spec?.requiredMarker ?? 'SKILL.md';
  const isDefaultHome = path.resolve(homeDir) === path.resolve(os.homedir());
  const siblingSkillsDir =
    RUNTIME_SKILL_ROOT && (isDefaultHome || isPathInside(homeDir, RUNTIME_SKILL_ROOT))
      ? path.dirname(RUNTIME_SKILL_ROOT)
      : null;
  const checkCandidate = (dir, source) => {
    if (!dir) return null;
    const resolved = path.resolve(dir);
    if (existsSync(path.join(resolved, 'SKILL.md')) && existsSync(path.join(resolved, marker))) {
      return { found: true, name: skillName, path: resolved, source };
    }
    return null;
  };

  const directLocations = [
    [path.join(cwd, '.agents', 'skills', skillName), 'workspace:.agents'],
    [path.join(cwd, '.claude', 'skills', skillName), 'workspace:.claude'],
    ...(siblingSkillsDir ? [[path.join(siblingSkillsDir, skillName), 'sibling:skills-dir']] : []),
    [path.join(homeDir, '.gemini', 'config', 'skills', skillName), 'antigravity:global'],
    [path.join(homeDir, '.claude', 'skills', skillName), 'claude:global'],
    [path.join(homeDir, '.codex', 'skills', skillName), 'codex:global'],
  ];
  for (const [candidatePath, source] of directLocations) {
    const hit = checkCandidate(candidatePath, source);
    if (hit) return hit;
  }

  const pluginRoots = [
    [path.join(homeDir, '.gemini', 'config', 'plugins'), 'antigravity:plugin'],
    [path.join(homeDir, '.claude', 'plugins'), 'claude:plugin'],
  ];
  for (const [pluginRoot, sourcePrefix] of pluginRoots) {
    if (!existsSync(pluginRoot)) continue;
    try {
      for (const entry of readdirSync(pluginRoot, { withFileTypes: true })) {
        if (!entry.isDirectory()) continue;
        const hit = checkCandidate(path.join(pluginRoot, entry.name, 'skills', skillName), `${sourcePrefix}:${entry.name}`);
        if (hit) return hit;
      }
    } catch {
      // Ignore inaccessible plugin subfolders
    }
  }

  return { found: false, name: skillName, path: null, source: null };
}

export function sha256Hex(content) {
  return createHash('sha256').update(content).digest('hex');
}

export function atomicWriteText(filePath, content, { mode = 0o644 } = {}) {
  const resolved = path.resolve(filePath);
  mkdirSync(path.dirname(resolved), { recursive: true });
  const tmpPath = `${resolved}.${randomUUID()}.tmp`;
  writeFileSync(tmpPath, content, { encoding: 'utf8', mode });
  try {
    renameSync(tmpPath, resolved);
  } catch (err) {
    if (existsSync(tmpPath)) {
      try { unlinkSync(tmpPath); } catch { /* ignore */ }
    }
    throw err;
  }
}

export function atomicWriteJson(filePath, payload, { mode = 0o644 } = {}) {
  atomicWriteText(filePath, `${JSON.stringify(payload, null, 2)}\n`, { mode });
}

export function toSlug(input) {
  const slug = String(input ?? '')
    .trim()
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .replace(/-{2,}/g, '-');
  if (!slug) {
    throw new Error(`无法从输入 "${input}" 生成有效的英文短横线标识（slug）。`);
  }
  return slug;
}

export function normalizeDomainInfo(rawDomain) {
  const trimmed = String(rawDomain ?? '').trim();
  if (!trimmed) {
    throw new Error('域名不能为空（示例：example.com 或 www.example.com）。');
  }
  const withProtocol = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  let parsed;
  try {
    parsed = new URL(withProtocol);
  } catch {
    throw new Error(`无效的域名格式: "${rawDomain}"`);
  }
  const host = parsed.hostname.toLowerCase();
  if (!host.includes('.') || host === 'localhost' || /^\d+\.\d+\.\d+\.\d+$/.test(host)) {
    throw new Error(`正式上线域名必须是合法公网域名，当前输入: "${rawDomain}"`);
  }
  const apexDomain = host.startsWith('www.') ? host.slice(4) : host;
  const wwwDomain = `www.${apexDomain}`;
  const canonicalOrigin = `https://${host}`;
  return {
    host,
    apexDomain,
    wwwDomain,
    companionDomain: host.startsWith('www.') ? apexDomain : wwwDomain,
    canonicalOrigin,
  };
}

export function normalizeApiBaseUrl(rawApiInput, domainInfo = null) {
  const trimmed = String(rawApiInput ?? '').trim();
  if (!trimmed) {
    throw new Error('接口地址/接口名不能为空。');
  }
  if (/^https?:\/\//i.test(trimmed)) {
    const parsed = new URL(trimmed);
    return parsed.origin + parsed.pathname.replace(/\/+$/, '');
  }
  if (trimmed.includes('.')) {
    const parsed = new URL(`https://${trimmed}`);
    return parsed.origin + parsed.pathname.replace(/\/+$/, '');
  }
  if (domainInfo?.apexDomain && /^[a-z0-9-]+$/i.test(trimmed)) {
    return `https://${trimmed.toLowerCase()}.${domainInfo.apexDomain}`;
  }
  throw new Error(`无法解析接口地址 "${rawApiInput}"，请提供完整 https:// 域名或有效子域名前缀。`);
}

export function toDisplayBrandName(keyword, domainInfo, explicitName = '') {
  if (explicitName && explicitName.trim()) {
    return explicitName.trim();
  }
  const rawSource = String(keyword ?? '').trim() || domainInfo?.apexDomain?.split('.')[0] || 'AI Studio';
  // Strip trailing generic SEO category suffixes when a distinct model/brand stem precedes them
  const stripped = rawSource
    .replace(
      /\s+(?:ai\s+)?(?:video|image|photo|picture|audio|voice|speech|music|sound|3d|clip|film|art)\s+(?:generator|maker|creator|editor|studio|tool|converter|enhancer|upscaler|animator)(?:\s+(?:online|free|app|tool))*$/i,
      ''
    )
    .replace(/\s+(?:online|free)$/i, '')
    .trim();
  const source =
    stripped && stripped.length >= 2 && !/^(?:ai|free|online|the)$/i.test(stripped)
      ? stripped
      : rawSource;

  const acronyms = new Set(['ai', 'hd', '4k', '2k', '3d', '2d', 'tts', 'ocr', 'pdf', 'svg', 'ui', 'ux']);
  return source
    .split(/[\s_-]+/)
    .filter(Boolean)
    .map((word) => {
      const lower = word.toLowerCase();
      if (acronyms.has(lower)) return lower.toUpperCase();
      if (/^[qvx]\d+(?:\.\d+)?$/i.test(word)) return word.toUpperCase();
      return word.charAt(0).toUpperCase() + word.slice(1);
    })
    .join(' ');
}

export function normalizeGitHubHttpsUrl(repoSpec) {
  const trimmed = String(repoSpec ?? '').trim();
  if (!trimmed) {
    throw new Error('未配置模板仓库地址 TEMPLATE_REPO。');
  }
  if (/^https:\/\/github\.com\/[^/]+\/[^/]+/i.test(trimmed)) {
    return trimmed.endsWith('.git') ? trimmed : `${trimmed}.git`;
  }
  const sshMatch = trimmed.match(/^git@[^:]+:([^/]+\/[^/]+?)(?:\.git)?$/i);
  if (sshMatch) {
    return `https://github.com/${sshMatch[1]}.git`;
  }
  if (/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(trimmed)) {
    return `https://github.com/${trimmed.replace(/\.git$/, '')}.git`;
  }
  throw new Error(`不支持的 GitHub 仓库格式: "${repoSpec}"（请使用 owner/repo 或 https://github.com/owner/repo.git）`);
}

export function scrubSecrets(message, secrets = []) {
  let output = String(message ?? '');
  for (const secret of secrets) {
    if (secret && typeof secret === 'string' && secret.length >= 4) {
      output = output.split(secret).join('***REDACTED***');
    }
  }
  return output;
}

export function runGitNonInteractive(args, { cwd = process.cwd(), githubPat = '', timeoutMs = 0 } = {}) {
  const gitArgs = [
    '-c', 'credential.helper=',
    '-c', 'credential.interactive=false',
    '-c', 'core.askPass=',
  ];
  if (process.platform === 'win32') {
    gitArgs.push('-c', 'http.sslBackend=schannel', '-c', 'http.version=HTTP/1.1');
  }
  const secrets = [];
  const authConfig = {};
  if (githubPat && githubPat.trim()) {
    const token = githubPat.trim();
    secrets.push(token);
    const basic = Buffer.from(`x-access-token:${token}`, 'utf8').toString('base64');
    secrets.push(basic);
    const index = Number(process.env.GIT_CONFIG_COUNT || 0);
    authConfig.GIT_CONFIG_COUNT = String(index + 1);
    authConfig[`GIT_CONFIG_KEY_${index}`] = 'http.https://github.com/.extraheader';
    authConfig[`GIT_CONFIG_VALUE_${index}`] = `AUTHORIZATION: basic ${basic}`;
  }
  gitArgs.push(...args);

  const childEnv = {
    ...process.env,
    ...authConfig,
    GIT_TERMINAL_PROMPT: '0',
    GCM_INTERACTIVE: '0',
    GCM_GUI_PROMPT: '0',
    GIT_ASKPASS: '',
    SSH_ASKPASS: '',
  };

  const execOpts = {
    cwd,
    env: childEnv,
    encoding: 'utf8',
    windowsHide: true,
    stdio: ['ignore', 'pipe', 'pipe'],
  };
  if (Number(timeoutMs) > 0) {
    execOpts.timeout = Number(timeoutMs);
  }

  try {
    return execFileSync('git', gitArgs, execOpts);
  } catch (err) {
    const stderr = scrubSecrets(err.stderr || err.message || 'Git 执行失败', secrets);
    throw new Error(`Git 操作失败 (${args[0] || 'git'}): ${stderr.trim()}`);
  }
}

export function copyDirectoryClean(sourceDir, targetDir, { excludeNames = new Set() } = {}) {
  mkdirSync(targetDir, { recursive: true });
  for (const entry of readdirSync(sourceDir, { withFileTypes: true })) {
    if (excludeNames.has(entry.name)) continue;
    const srcPath = path.join(sourceDir, entry.name);
    const dstPath = path.join(targetDir, entry.name);
    if (entry.isDirectory()) {
      copyDirectoryClean(srcPath, dstPath, { excludeNames });
    } else if (entry.isFile()) {
      writeFileSync(dstPath, readFileSync(srcPath));
    }
  }
}

export function removeDirectorySafe(targetDir) {
  if (existsSync(targetDir)) {
    rmSync(targetDir, { recursive: true, force: true });
  }
}
