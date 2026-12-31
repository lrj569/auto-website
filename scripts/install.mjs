#!/usr/bin/env node
import { existsSync, mkdirSync, readdirSync, lstatSync, readFileSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import {
  getAgentSkillTargets,
  getUserWebSkillsDir,
} from '../src/lib/runtime.mjs';
import { syncSharedRuntime } from './sync-lib.mjs';
import { syncPackage, validatePackage } from '../skills/auto-website/scripts/_lib/bundle.mjs';
import { migrateLegacySkills } from './legacy-skills.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..');

// Prefer the caller's explicit selection. Only session markers identify a running client.
export function resolveTargets(target, env = process.env) {
  const clients = ['claude', 'antigravity', 'codex'];
  if (target === 'all') return clients;
  if (target !== undefined) {
    const requested = target.split(',').map(name => name.trim().toLowerCase());
    if (requested.some(name => !clients.includes(name))) {
      throw new Error('不支持的安装目标，请使用 --target codex、claude、antigravity 或 all。');
    }
    return [...new Set(requested)];
  }
  const detected = [];
  if (env.CODEX_THREAD_ID || env.CODEX_SESSION_ID || env.CODEX_SHELL) detected.push('codex');
  if (env.CLAUDECODE === '1' || env.CLAUDE_CODE_ENTRYPOINT) detected.push('claude');
  if (env.ANTIGRAVITY_SESSION_ID || env.TERM_PROGRAM?.toLowerCase() === 'antigravity') detected.push('antigravity');
  if (detected.length !== 1) {
    throw new Error('无法唯一识别发起安装的客户端，请指定 --target codex、claude 或 antigravity。');
  }
  return detected;
}

export function installSkills({
  rootDir = repoRoot,
  target,
  projectDir = null,
  skillsDir = null,
  homeDir = os.homedir(),
  initUserEnv = false,
  migrateLegacy = false,
} = {}) {
  const requested = skillsDir ? [] : resolveTargets(target);
  syncSharedRuntime(rootDir);

  const source = path.join(rootDir, 'skills', 'auto-website');
  const files = validatePackage(source);
  const skills = ['auto-website'];
  const destinations = [];
  if (skillsDir) {
    destinations.push({ label: 'custom:skills-dir', dir: path.resolve(skillsDir) });
  } else if (projectDir) {
    const resolvedProject = path.resolve(projectDir);
    if (requested.includes('codex') || requested.includes('antigravity')) {
      destinations.push({ label: 'project:.agents (反重力 & Codex)', dir: path.join(resolvedProject, '.agents', 'skills') });
    }
    if (requested.includes('claude')) {
      destinations.push({ label: 'project:.claude (Claude Code)', dir: path.join(resolvedProject, '.claude', 'skills') });
    }
  } else {
    const agentTargets = getAgentSkillTargets(homeDir);
    for (const item of requested) {
      destinations.push({ label: item, dir: agentTargets[item] });
    }
  }

  const installed = [];
  const migration = { removed: [], retained: [] };
  for (const dest of destinations) {
    const folder = path.join(dest.dir, 'auto-website');
    const existing = lstatSync(folder, { throwIfNoEntry: false });
    if (existing && (!existing.isDirectory() || (readdirSync(folder).length &&
        !existsSync(path.join(folder, 'scripts', 'check-update.mjs')) &&
        !existsSync(path.join(folder, 'scripts', 'bootstrap-site.mjs'))))) {
      throw new Error('无法确认已有目录归属 ' + folder);
    }
    syncPackage(source, folder, files);
    installed.push({ target: dest.label, skill: 'auto-website', path: folder });
  }
  if (migrateLegacy) {
    for (const dest of destinations) {
      const result = migrateLegacySkills(dest.dir);
      migration.removed.push(...result.removed);
      migration.retained.push(...result.retained);
    }
  }

  let projectEnvExamplePath = null;
  if (projectDir) {
    const resolvedProject = path.resolve(projectDir);
    const srcExample = path.join(rootDir, '.env.example');
    const dstExample = path.join(resolvedProject, '.env.example');
    if (existsSync(srcExample) && !existsSync(dstExample)) {
      writeFileSync(dstExample, readFileSync(srcExample, 'utf8'), 'utf8');
      projectEnvExamplePath = dstExample;
    }
    const dstGitignore = path.join(resolvedProject, '.gitignore');
    if (!existsSync(dstGitignore)) {
      writeFileSync(dstGitignore, '.env\n.env.*\n!.env.example\n', 'utf8');
    }
    for (const ruleFile of ['AGENTS.md', 'CLAUDE.md']) {
      const srcRule = path.join(rootDir, ruleFile);
      const dstRule = path.join(resolvedProject, ruleFile);
      if (existsSync(srcRule) && !existsSync(dstRule)) {
        writeFileSync(dstRule, readFileSync(srcRule, 'utf8'), 'utf8');
      }
    }
  }

  let userEnvPath = null;
  let userEnvCreated = false;
  if (!projectDir && !skillsDir && initUserEnv) {
    const userDir = getUserWebSkillsDir(homeDir);
    mkdirSync(userDir, { recursive: true });
    userEnvPath = path.join(userDir, '.env');
    const examplePath = path.join(rootDir, '.env.example');
    if (!existsSync(userEnvPath) && existsSync(examplePath)) {
      writeFileSync(userEnvPath, readFileSync(examplePath, 'utf8'), { encoding: 'utf8', mode: 0o600 });
      userEnvCreated = true;
    }
  }

  return { skills, installed, userEnvPath, userEnvCreated, migration, projectEnvExamplePath };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { values } = parseArgs({
    options: {
      target: { type: 'string' },
      'project-dir': { type: 'string' },
      'skills-dir': { type: 'string' },
      'migrate-legacy': { type: 'boolean', default: false },
      'init-user-env': { type: 'boolean', default: false },
      'no-init-env': { type: 'boolean', default: false },
    },
  });

  const summary = installSkills({
    target: values.target,
    projectDir: values['project-dir'] || null,
    skillsDir: values['skills-dir'] || null,
    migrateLegacy: values['migrate-legacy'],
    initUserEnv: Boolean(values['init-user-env']) && !values['no-init-env'],
  });

  console.log(`=== Web Skills 安装完成（共 ${summary.skills.length} 个技能） ===`);
  for (const item of summary.installed) {
    console.log(`  [${item.target}] ${item.skill} -> ${item.path}`);
  }
  for (const dir of summary.migration.removed) console.log('已迁移旧目录 ' + dir);
  for (const dir of summary.migration.retained) console.warn('保留未能核实的旧目录 ' + dir);
  if (summary.projectEnvExamplePath) {
    console.log(`\n已同步环境配置模板: ${summary.projectEnvExamplePath}（可复制为 .env 并填入密钥）`);
  }
  if (summary.userEnvPath) {
    console.log(
      summary.userEnvCreated
        ? `\n已创建全局环境配置模板: ${summary.userEnvPath}（请填入团队密钥后运行 npm run doctor 检查）`
        : `\n检测到已有全局环境配置: ${summary.userEnvPath}`
    );
  } else if (summary.installed.length > 0) {
    console.log(`\n请将 .env 配置文件放入已安装的技能目录: ${path.join(summary.installed[0].path, '.env')}`);
  }
}
