#!/usr/bin/env node
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { ensureWindowsPath, verifyWindowsLogin } from './windows-path.mjs';
import { runDoctor } from './doctor.mjs';
import { installSkills, resolveTargets } from './install.mjs';
import { ensurePlaywrightCore } from '../skills/auto-website/modules/google-oauth/scripts/create-oauth-client.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..');

function hasCommand(cmd, args = ['--version']) {
  try {
    execFileSync(cmd, args, { stdio: 'ignore', windowsHide: true });
    return true;
  } catch {
    return false;
  }
}

export function buildInstallPlan(report, platform = process.platform, { commandChecker = hasCommand } = {}) {
  const missing = [];
  if (!report.binaries.git?.ok) missing.push('git');
  if (!report.binaries.python?.ok) missing.push('python');
  if (!report.binaries.ffmpeg?.ok || !report.binaries.ffprobe?.ok) missing.push('ffmpeg');

  if (missing.length === 0) {
    return { platform, packageManager: null, missing: [], commands: [] };
  }

  if (platform === 'win32') {
    const wingetIds = {
      git: 'Git.Git',
      python: 'Python.Python.3.12',
      ffmpeg: 'Gyan.FFmpeg',
    };
    const commands = missing.map((tool) => ({
      tool,
      bin: 'winget',
      args: [
        'install',
        '--id',
        wingetIds[tool],
        '-e',
        '--source',
        'winget',
        '--accept-source-agreements',
        '--accept-package-agreements',
      ],
    }));
    return { platform, packageManager: 'winget', missing, commands };
  }

  if (platform === 'darwin') {
    const brewPkgs = { git: 'git', python: 'python', ffmpeg: 'ffmpeg' };
    const commands = missing.map((tool) => ({
      tool,
      bin: 'brew',
      args: ['install', brewPkgs[tool]],
    }));
    return { platform, packageManager: 'brew', missing, commands };
  }

  const useApt = commandChecker('apt-get', ['--version']);
  const useDnf = !useApt && commandChecker('dnf', ['--version']);
  const pkgMap = { git: 'git', python: 'python3', ffmpeg: 'ffmpeg' };
  if (useApt) {
    return {
      platform,
      packageManager: 'apt-get',
      missing,
      commands: [
        { tool: 'all', bin: 'sudo', args: ['apt-get', 'update'] },
        { tool: missing.join(','), bin: 'sudo', args: ['apt-get', 'install', '-y', ...missing.map((t) => pkgMap[t])] },
      ],
    };
  }
  if (useDnf) {
    return {
      platform,
      packageManager: 'dnf',
      missing,
      commands: [
        { tool: missing.join(','), bin: 'sudo', args: ['dnf', 'install', '-y', ...missing.map((t) => pkgMap[t])] },
      ],
    };
  }
  return { platform, packageManager: null, missing, commands: [] };
}

async function main() {
  const { values } = parseArgs({
    options: {
      target: { type: 'string' },
      'dry-run': { type: 'boolean', default: false },
      'skip-install-skills': { type: 'boolean', default: false },
    },
  });

  if (!values['skip-install-skills']) {
    values.target = resolveTargets(values.target).join(',');
  }
  console.log('=== 1. 检查基础运行环境（Node / Git / Python / FFmpeg） ===');
  const windows = process.platform === 'win32';
  let brewPython;
  if (process.platform === 'darwin' && !values['dry-run']) {
    const prefix = execFileSync('/bin/bash', [path.join(__dirname, 'setup-macos.sh'), '--print-prefix'], {
      encoding: 'utf8', stdio: ['inherit', 'pipe', 'inherit'],
    }).trim();
    process.env.PATH = [path.join(prefix, 'bin'), path.join(prefix, 'sbin'), process.env.PATH].join(':');
    brewPython = path.join(prefix, 'bin', 'python3');
  }
  if (windows) {
    const initial = ensureWindowsPath({ dryRun: true });
    process.env.PATH = [...initial.added, initial.loginPath, process.env.PATH].filter(Boolean).join(';');
  }
  const beforeReport = runDoctor();
  // macOS may expose a system Python via Xcode or path_helper before Homebrew Python exists.
  if (brewPython && !existsSync(brewPython) && !beforeReport.binaries.pillow.ok) {
    beforeReport.binaries.python.ok = false;
  }
  if (!beforeReport.binaries.node.ok) throw new Error('建站需要 Node.js 22.12.0 或更高版本');
  const plan = buildInstallPlan(beforeReport);

  if (plan.missing.length === 0) {
    console.log('  已检测到基础命令（Node / Git / Python / FFmpeg）。');
  } else {
    console.log(`  检测到缺失工具: ${plan.missing.join(', ')}`);
    if (!plan.packageManager || plan.commands.length === 0) {
      console.error('  当前系统未检测到可用的自动包管理器（winget / brew / apt-get / dnf），请手动安装上述工具后重试。');
      process.exit(1);
    }
    for (const step of plan.commands) {
      const display = `${step.bin} ${step.args.join(' ')}`;
      if (values['dry-run']) {
        console.log(`  [DRY-RUN] 将执行: ${display}`);
      } else {
        console.log(`  正在自动安装 ${step.tool}: ${display}`);
        execFileSync(step.bin, step.args, { stdio: 'inherit' });
      }
    }
  }

  if (windows) {
    const { added, missing, loginPath } = ensureWindowsPath({ dryRun: values['dry-run'] });
    if (added.length && !missing.length) console.log(values['dry-run'] ? '  [DRY-RUN] 将补充用户 PATH' : '  已补充用户 PATH', added);
    if (!values['dry-run']) {
      if (missing.length) throw new Error('未找到可持久使用的工具目录：' + missing.join(', '));
      // Run the remaining checks using only the PATH available after signing in again.
      process.env.PATH = loginPath;
      verifyWindowsLogin(loginPath);
      if (!hasCommand('python', ['--version'])) throw new Error('请检查 Windows Python 执行别名和用户 PATH');
    }
  }

  if (values['dry-run']) {
    if (!beforeReport.binaries.pillow.ok) console.log('  [DRY-RUN] 安装 Python 后检查并补齐 Pillow');
  } else {
    const tools = windows || plan.missing.length ? runDoctor() : beforeReport;
    const { binaries } = tools;
    const missing = Object.keys(binaries).filter(name => name !== 'pillow' && !binaries[name].ok);
    if (missing.length) throw new Error('请检查基础工具及版本，刷新终端后重试：' + missing.join(', '));
    if (!binaries.pillow.ok) {
      const python = binaries.python.binary;
      console.log('  安装 Pillow');
      if (process.platform === 'linux' && hasCommand('apt-get')) {
        execFileSync('sudo', ['apt-get', 'install', '-y', 'python3-pil'], { stdio: 'inherit' });
      } else if (process.platform === 'linux' && hasCommand('dnf')) {
        execFileSync('sudo', ['dnf', 'install', '-y', 'python3-pillow'], { stdio: 'inherit' });
      } else if (process.platform === 'darwin') {
        // Install into this interpreter's user site, leaving Homebrew's managed packages intact.
        const userSite = execFileSync(python, ['-m', 'site', '--user-site'], { encoding: 'utf8' }).trim();
        execFileSync(python, ['-m', 'pip', 'install', '--only-binary=:all:', '--target', userSite, 'Pillow'], { stdio: 'inherit' });
      } else {
        execFileSync(python, ['-m', 'pip', 'install', 'Pillow'], { stdio: 'inherit' });
      }
    }
    const verified = binaries.pillow.ok ? tools : runDoctor();
    if (!verified.runtimeReady) {
      const failed = Object.keys(verified.bundledCapabilities).filter(key => !verified.bundledCapabilities[key]);
      if (!verified.binaries.pillow.ok) failed.unshift('Pillow');
      throw new Error('运行环境验证失败：' + failed.join(', '));
    }
    try {
      ensurePlaywrightCore({ autoInstall: true });
    } catch (err) {
      console.warn(`  [WARN] 预装 playwright-core 失败（首次配置 Google 登录时会自动重试）: ${err.message}`);
    }
  }

  if (!values['skip-install-skills']) {
    console.log(`\n=== 2. 安装 auto-website 单包到目标客户端 (${values.target}) ===`);
    if (values['dry-run']) {
      console.log(`  [DRY-RUN] 将运行 installSkills({ target: '${values.target}' })`);
    } else {
      const summary = installSkills({ rootDir: repoRoot, target: values.target });
      for (const item of summary.installed) console.log(`  [${item.target}] 已安装 ${item.path}`);
    }
  }

  console.log('\n=== 3. 最终环境体检 ===');
  const afterReport = runDoctor();
  for (const [name, info] of Object.entries(afterReport.binaries)) {
    console.log(`  [${info.ok ? 'OK' : 'MISSING'}] ${name}: ${info.version || '未检测到（若刚安装请重开终端复查）'}`);
  }
  for (const stage of Object.values(afterReport.stageCredentials)) {
    console.log(`  [${stage.ready ? 'READY' : 'INCOMPLETE'}] ${stage.label}`);
  }
  if (!values['dry-run'] && !afterReport.runtimeReady) process.exitCode = 1;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((err) => {
    console.error(err.message || err);
    process.exit(1);
  });
}
