import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';
import os from 'node:os';

const win = path.win32;
const tools = ['node.exe', 'npm.cmd', 'git.exe', 'python.exe', 'ffmpeg.exe', 'ffprobe.exe'];

function powershell(command, extraEnv = {}) {
  const exe = win.join(process.env.SystemRoot, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
  return execFileSync(exe, ['-NoProfile', '-NonInteractive', '-Command',
    "$ErrorActionPreference='Stop'; [Console]::OutputEncoding=[Text.Encoding]::UTF8; " + command],
  { encoding: 'utf8', windowsHide: true, env: { ...process.env, ...extraEnv } }).trim();
}

export function readWindowsPath() {
  return JSON.parse(powershell(String.raw`
    $user = [Microsoft.Win32.Registry]::CurrentUser.OpenSubKey('Environment')
    $raw = if ($user) { $user.GetValue('Path', '', 'DoNotExpandEnvironmentNames') } else { '' }
    @{
      raw = [string]$raw
      user = [Environment]::ExpandEnvironmentVariables([string]$raw)
      machine = [Environment]::GetEnvironmentVariable('Path','Machine')
    } | ConvertTo-Json -Compress
  `));
}

function saveUserPath(previous, next) {
  // Preserve expandable entries such as %USERPROFILE% and avoid overwriting concurrent edits.
  powershell(String.raw`
    $key = [Microsoft.Win32.Registry]::CurrentUser.CreateSubKey('Environment')
    if ($key.GetValue('Path', '', 'DoNotExpandEnvironmentNames') -cne [string]$env:WS_PREVIOUS_PATH) {
      throw 'User PATH changed during setup. Please retry.'
    }
    $key.SetValue('Path', $env:WS_NEXT_PATH, [Microsoft.Win32.RegistryValueKind]::ExpandString)
    $key.Close()
  `, { WS_PREVIOUS_PATH: previous, WS_NEXT_PATH: next });
}

function directories(value) {
  return value.split(';').map(dir => dir.trim().replace(/^"|"$/g, '')).filter(dir => win.isAbsolute(dir));
}

export function ensureWindowsPath({
  read = readWindowsPath, save = saveUserPath, exists = existsSync, env = process.env,
  node = process.execPath, temp = os.tmpdir(), dryRun = false,
} = {}) {
  const { raw, user, machine } = read();
  const saved = directories([machine, user].join(';'));
  const candidates = [
    win.dirname(node),
    win.join(env.ProgramFiles, 'nodejs'), win.join(env.ProgramFiles, 'Git', 'cmd'),
    win.join(env.LOCALAPPDATA, 'Programs', 'Python', 'Python312'),
    win.join(env.ProgramFiles, 'Python312'), win.join(env.LOCALAPPDATA, 'Microsoft', 'WinGet', 'Links'),
    ...directories(env.PATH),
  ];
  const blocked = [temp, env.VIRTUAL_ENV, env.CONDA_PREFIX].filter(Boolean);
  const added = [];
  const missing = [];
  for (const tool of tools) {
    const provides = dir => !/\\WindowsApps\\?$/i.test(dir) && exists(win.join(dir, tool));
    if (saved.some(provides)) continue;
    const directory = candidates.find(dir => provides(dir) && !blocked.some(base => {
      const relative = win.relative(base, dir);
      return !win.isAbsolute(relative) && !relative.startsWith('..');
    }));
    if (!directory) {
      missing.push(tool);
      continue;
    }
    saved.push(directory);
    added.push(directory);
  }
  if (added.length && !missing.length && !dryRun) {
    // Put installed Python before the Windows Store alias, retaining all existing entries.
    const next = [...added, raw].filter(Boolean).join(';');
    save(raw, next);
    const current = read();
    if (current.raw !== next) throw new Error('用户 PATH 写入后校验失败');
    return { added, missing, loginPath: [current.machine, current.user].filter(Boolean).join(';') };
  }
  return { added, missing, loginPath: [machine, user].filter(Boolean).join(';') };
}

export function verifyWindowsLogin(loginPath) {
  // Resolve Node in a separate shell: the current Node process can find its own
  // executable even when it is absent from the next session's PATH.
  powershell(String.raw`
    $env:Path = $env:WS_LOGIN_PATH
    $version = & (Get-Command node.exe -CommandType Application | Select-Object -First 1).Source -p 'process.versions.node'
    if ($LASTEXITCODE -ne 0 -or [version]$version -lt [version]'22.12.0') { throw 'Node.js 22.12.0+ required on login PATH' }
    & (Get-Command npm.cmd -CommandType Application | Select-Object -First 1).Source --version
    if ($LASTEXITCODE -ne 0) { throw 'npm failed on login PATH' }
  `, { WS_LOGIN_PATH: loginPath });
}
