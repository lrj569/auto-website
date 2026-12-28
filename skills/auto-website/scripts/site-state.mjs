#!/usr/bin/env node
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { atomicWriteJson, parseDotEnvText } from './_lib/runtime.mjs';

const VALID_STAGES = new Set([
  'bootstrap',
  'research_plan',
  'copywriting',
  'media_assets',
  'ui_development',
  'google_oauth',
  'deployment',
]);

export function loadSiteState(projectDir) {
  const resolvedProject = path.resolve(projectDir);
  const statePath = path.join(resolvedProject, '.site-workspace', 'site-state.json');
  if (!existsSync(statePath)) {
    throw new Error(`未找到站点状态文件: ${statePath}（请先执行 bootstrap-site.mjs 初始化新站）`);
  }
  return {
    projectDir: resolvedProject,
    statePath,
    state: JSON.parse(readFileSync(statePath, 'utf8')),
  };
}

export function updateSiteStage({
  projectDir,
  stage,
  status,
  note = '',
  googleClientId = '',
} = {}) {
  if (!VALID_STAGES.has(stage)) {
    throw new Error(`未知阶段标识 "${stage}"。可选值: ${[...VALID_STAGES].join(', ')}`);
  }
  const { statePath, state } = loadSiteState(projectDir);
  if (stage === 'deployment' && !state.deploymentUnlocked) {
    throw new Error('部署阶段当前处于锁定状态：必须先经过人工确认并收到“部署代码”指令，执行 approve-deploy 后方可更新。');
  }

  const now = new Date().toISOString();
  state.stages[stage] = {
    status,
    updatedAt: now,
    ...(note ? { note } : {}),
  };
  if (googleClientId && googleClientId.trim()) {
    state.googleClientId = googleClientId.trim();
  }
  state.updatedAt = now;
  atomicWriteJson(statePath, state);
  return state;
}

const VALID_GOOGLE_CLIENT_ID_RE = /^\d+-[a-z0-9_-]+\.apps\.googleusercontent\.com$/i;

export function markHumanCheckpoint(projectDir, { allowMissingOauth = false } = {}) {
  const { projectDir: resolvedProject, statePath, state } = loadSiteState(projectDir);
  const envPath = path.join(resolvedProject, '.env');
  if (existsSync(envPath)) {
    const parsedEnv = parseDotEnvText(readFileSync(envPath, 'utf8'));
    if (parsedEnv.PUBLIC_GOOGLE_CLIENT_ID?.trim()) {
      state.googleClientId = parsedEnv.PUBLIC_GOOGLE_CLIENT_ID.trim();
    }
  }
  if (!allowMissingOauth && !VALID_GOOGLE_CLIENT_ID_RE.test(String(state.googleClientId || ''))) {
    throw new Error(
      '禁止在 PUBLIC_GOOGLE_CLIENT_ID 为空或无效时进入人工确认断点！请先执行 modules/google-oauth/instructions.md，在浏览器打开 Google Cloud Auth Platform -> Clients 创建或复用 Web application 客户端，并运行 save-client-id.mjs 将 PUBLIC_GOOGLE_CLIENT_ID 写入目标站点 .env。'
    );
  }
  const now = new Date().toISOString();
  state.phase = 'awaiting-human-confirmation';
  state.updatedAt = now;
  atomicWriteJson(statePath, state);
  return state;
}

export function approveDeployment(projectDir) {
  const { statePath, state } = loadSiteState(projectDir);
  const now = new Date().toISOString();
  if (state.deploymentUnlocked) return state;
  if (state.phase !== 'awaiting-human-confirmation') {
    throw new Error('请先完成本地预览并进入人工确认断点。');
  }
  state.deploymentUnlocked = true;
  state.humanApprovedAt = now;
  state.phase = 'phase-b-deploying';
  state.stages.deployment = {
    status: 'unlocked',
    updatedAt: now,
  };
  state.updatedAt = now;
  atomicWriteJson(statePath, state);
  return state;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [command, ...rest] = process.argv.slice(2);
  const { values } = parseArgs({
    args: rest,
    options: {
      project: { type: 'string' },
      stage: { type: 'string' },
      status: { type: 'string' },
      note: { type: 'string' },
      'google-client-id': { type: 'string' },
      'allow-missing-oauth': { type: 'boolean', default: false },
      json: { type: 'boolean', default: false },
    },
  });

  if (!command || !values.project) {
    console.error('用法: site-state.mjs <status|update-stage|checkpoint|approve-deploy> --project <站点目录>');
    process.exit(1);
  }

  if (command === 'status') {
    const { state } = loadSiteState(values.project);
    console.log(JSON.stringify(state, null, 2));
  } else if (command === 'update-stage') {
    if (!values.stage || !values.status) {
      throw new Error('update-stage 需要同时传入 --stage 与 --status');
    }
    const updated = updateSiteStage({
      projectDir: values.project,
      stage: values.stage,
      status: values.status,
      note: values.note || '',
      googleClientId: values['google-client-id'] || '',
    });
    console.log(values.json ? JSON.stringify(updated, null, 2) : `已更新阶段 ${values.stage} -> ${values.status}`);
  } else if (command === 'checkpoint') {
    const state = markHumanCheckpoint(values.project, {
      allowMissingOauth: values['allow-missing-oauth'],
    });
    if (values.json) {
      console.log(JSON.stringify(state, null, 2));
    } else {
      console.log('==============================================================');
      console.log('⏸ 已到达人工确认节点（Phase A 完成，等待你确认后再部署）');
      console.log('==============================================================');
      console.log(`站点名称: ${state.brandName} (${state.domain.canonicalOrigin})`);
      console.log(`业务接口: ${state.api.baseUrl} (AppID: ${state.api.appId})`);
      console.log(`Google 登录 Client ID（请复制填写至业务后台）:`);
      console.log(`  ${state.googleClientId || '[尚未写入 PUBLIC_GOOGLE_CLIENT_ID]'}`);
      console.log('\n本地预览检查无误后，发送指令“部署代码”即可启动正式上线流程。');
    }
  } else if (command === 'approve-deploy') {
    const state = approveDeployment(values.project);
    console.log(values.json ? JSON.stringify(state, null, 2) : `已解锁正式部署阶段 (${state.domain.canonicalOrigin})`);
  } else {
    throw new Error(`未知子命令 "${command}"`);
  }
}
