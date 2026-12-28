#!/usr/bin/env node
import { existsSync, lstatSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import {
  atomicWriteJson,
  atomicWriteText,
  loadWebSkillsEnv,
  parseDotEnvText,
  runGitNonInteractive,
} from '../../../scripts/_lib/runtime.mjs';

const ENV_KEY = 'PUBLIC_GOOGLE_CLIENT_ID';
const VALID_CLIENT_ID_RE = /^\d+-[a-z0-9_-]+\.apps\.googleusercontent\.com$/i;
const ASSIGNMENT_LINE_RE = /^(\uFEFF?)[\t ]*(?:export[\t ]+)?PUBLIC_GOOGLE_CLIENT_ID[\t ]*=[^\r\n]*/;

function gitHasOutput(projectRoot, args) {
  try {
    return runGitNonInteractive(args, { cwd: projectRoot }).trim() !== '';
  } catch {
    return false;
  }
}

export function buildCloudConsoleUrl(
  pathname = '/auth/clients',
  { projectId = '', accountEmail = '', hl = 'en' } = {}
) {
  const url = new URL(pathname, 'https://console.cloud.google.com');
  const trimmedProject = String(projectId || '').trim();
  const trimmedEmail = String(accountEmail || '').trim();
  const trimmedHl = String(hl || '').trim();
  if (trimmedProject) url.searchParams.set('project', trimmedProject);
  if (trimmedEmail) url.searchParams.set('authuser', trimmedEmail);
  if (trimmedHl) url.searchParams.set('hl', trimmedHl);
  return url.toString();
}

export function inspectOAuthContext({ projectDir, envFile = null, homeDir = undefined }) {
  const root = path.resolve(projectDir);
  const statePath = path.join(root, '.site-workspace', 'site-state.json');
  const state = existsSync(statePath) ? JSON.parse(readFileSync(statePath, 'utf8')) : null;
  const { env } = loadWebSkillsEnv({ cwd: root, envFile, homeDir });

  const targetEnvPath = path.join(root, '.env');
  const targetEnv = existsSync(targetEnvPath)
    ? parseDotEnvText(readFileSync(targetEnvPath, 'utf8'))
    : {};

  const siteJsonPath = path.join(root, 'configs', 'generated-site.json');
  const siteJson = existsSync(siteJsonPath)
    ? JSON.parse(readFileSync(siteJsonPath, 'utf8'))
    : null;

  const primaryKeyword =
    (state?.keyword || state?.primaryKeyword || siteJson?.name || state?.brandName || '').trim();
  const canonicalOrigin = (state?.domain?.canonicalOrigin || siteJson?.canonicalUrl || '').trim();
  const gcpProjectId = (env.GCP_OAUTH_PROJECT_ID || '').trim();
  const gcpAccountEmail = (env.GCP_OAUTH_ACCOUNT_EMAIL || '').trim();
  const consoleUrl = buildCloudConsoleUrl('/auth/clients', {
    projectId: gcpProjectId,
    accountEmail: gcpAccountEmail,
    hl: 'en',
  });

  return {
    projectRoot: root,
    slug: state?.slug || siteJson?.slug || '',
    primaryKeyword,
    canonicalOrigin,
    appId: state?.api?.appId || '',
    apiBaseUrl: state?.api?.baseUrl || '',
    gcpProjectId,
    gcpAccountEmail,
    consoleUrl,
    existingClientId: targetEnv[ENV_KEY] || null,
    authorizedJavaScriptOrigins: [
      'http://localhost:3000',
      'http://localhost:3001',
      ...(canonicalOrigin ? [canonicalOrigin] : []),
    ],
  };
}

export function mergeEnvWithClientId(originalText, clientId, replace = false) {
  const lines = String(originalText ?? '').split(/(\r?\n)/);
  const matches = [];
  for (let i = 0; i < lines.length; i += 1) {
    if (ASSIGNMENT_LINE_RE.test(lines[i])) matches.push(i);
  }
  if (matches.length > 1) {
    throw new Error(`.env 中存在多个重复的 ${ENV_KEY} 配置行，请先清理重复项。`);
  }

  const beforeParsed = parseDotEnvText(originalText);
  const previous = beforeParsed[ENV_KEY]?.trim() || '';
  if (previous === clientId) {
    return { updatedText: originalText, changed: false };
  }
  if (previous && !replace) {
    throw new Error(
      `目标 .env 已存在不同的 ${ENV_KEY} (${previous})；确认迁移替换请显式传入 --replace。`
    );
  }

  const newline = originalText.includes('\r\n') ? '\r\n' : '\n';
  const updatedText = matches.length
    ? lines
        .map((line, idx) =>
          idx === matches[0] ? line.replace(ASSIGNMENT_LINE_RE, `$1${ENV_KEY}=${clientId}`) : line
        )
        .join('')
    : `${originalText}${originalText && !originalText.endsWith('\n') ? newline : ''}${ENV_KEY}=${clientId}${newline}`;

  const afterParsed = parseDotEnvText(updatedText);
  if (afterParsed[ENV_KEY] !== clientId) {
    throw new Error(`回读校验失败：未能从更新后的 .env 正确解析 ${ENV_KEY}。`);
  }
  delete beforeParsed[ENV_KEY];
  delete afterParsed[ENV_KEY];
  if (JSON.stringify(beforeParsed) !== JSON.stringify(afterParsed)) {
    throw new Error(`安全中止：更新 ${ENV_KEY} 会意外改动 .env 中的其他配置项。`);
  }

  return { updatedText, changed: true };
}

export function saveGoogleClientId({
  projectDir,
  clientId,
  replace = false,
  skipGitCheck = false,
}) {
  const root = path.resolve(projectDir);
  const trimmedId = String(clientId ?? '').trim();
  if (!VALID_CLIENT_ID_RE.test(trimmedId)) {
    throw new Error(
      `无效的 Google Web Client ID "${trimmedId}"（必须形如 123456-abc.apps.googleusercontent.com）。`
    );
  }

  if (!skipGitCheck && existsSync(path.join(root, '.git'))) {
    const tracked = gitHasOutput(root, ['ls-files', '--', '.env']);
    const ignored = gitHasOutput(root, ['check-ignore', '--', '.env']);
    if (tracked || !ignored) {
      throw new Error('目标项目 .env 必须处于未追踪且被 .gitignore 忽略的状态，严禁将凭据纳入 Git。');
    }
  }

  const envPath = path.join(root, '.env');
  if (existsSync(envPath) && !lstatSync(envPath).isFile()) {
    throw new Error('目标 .env 必须是普通文件。');
  }

  const original = existsSync(envPath) ? readFileSync(envPath, 'utf8') : '';
  const { updatedText, changed } = mergeEnvWithClientId(original, trimmedId, replace);
  if (changed || !existsSync(envPath)) {
    atomicWriteText(envPath, updatedText, { mode: 0o600 });
  }

  // Sync google_oauth stage status into .site-workspace/site-state.json if present
  const statePath = path.join(root, '.site-workspace', 'site-state.json');
  if (existsSync(statePath)) {
    const state = JSON.parse(readFileSync(statePath, 'utf8'));
    const now = new Date().toISOString();
    state.googleClientId = trimmedId;
    state.updatedAt = now;
    if (state.stages?.google_oauth) {
      state.stages.google_oauth = { status: 'completed', updatedAt: now };
    }
    atomicWriteJson(statePath, state);
  }

  return {
    ok: true,
    envPath,
    clientId: trimmedId,
    changed,
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { values } = parseArgs({
    options: {
      project: { type: 'string' },
      'client-id': { type: 'string' },
      replace: { type: 'boolean', default: false },
      inspect: { type: 'boolean', default: false },
      'env-file': { type: 'string' },
    },
  });

  if (!values.project) {
    console.error(
      '用法: node save-client-id.mjs --project <target-project> (--inspect | --client-id <id.apps.googleusercontent.com> [--replace])'
    );
    process.exit(1);
  }

  if (values.inspect) {
    console.log(
      JSON.stringify(
        inspectOAuthContext({ projectDir: values.project, envFile: values['env-file'] || null }),
        null,
        2
      )
    );
    process.exit(0);
  }

  const res = saveGoogleClientId({
    projectDir: values.project,
    clientId: values['client-id'],
    replace: values.replace,
  });
  console.log(
    `${ENV_KEY} ${res.changed ? '已安全写入' : '已匹配无需改动'}: ${res.envPath}`
  );
}
