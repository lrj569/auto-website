# Web Skills 安装指引（供 Agent 执行）

用户请求安装 `https://github.com/lrj569/auto-website` 时，按下面的顺序完成安装和自检。默认只安装到当前发起请求的客户端。由 Agent 根据自己的身份明确传入目标。不要根据电脑上已有的目录猜测，也不要因为其他客户端未安装而补装。只有用户明确要求多个客户端时才扩大范围。仅安装工具，完成后停止。

公开安装和自动更新使用匿名 HTTPS。不要向用户索取 GitHub 账号、令牌、SSH 密钥或团队配置。业务授权不足时单独说明。

## 1. 用操作系统自带终端检查环境

即使本机还没有仓库，也可以先做这一步。

- Windows 在 PowerShell 中执行 `Get-Command winget,node,npm,git -ErrorAction SilentlyContinue`。
- macOS 和 Linux 在系统 Shell 里使用 `command -v` 分别检查 `node`、`npm`、`git` 以及适用的 `brew`、`apt-get`、`dnf` 等包管理器。
- 已有命令要实际运行版本检查。缺失或运行失败时进入下一步，避免重复安装可用工具。

## 2. 准备 Node.js 和 Git

需要 Node.js 22.12.0 或更高版本、npm 和 Git。仅补齐缺失或不满足版本的工具。

- Windows 优先使用 WinGet，安装包为 `OpenJS.NodeJS.LTS` 和 `Git.Git`。
- macOS 在系统终端执行下方引导。脚本用系统自带的 Bash 和 curl，识别已有 Homebrew 或调用官方安装器，补齐 Node.js、npm 和 Git，并把 Homebrew 的 `shellenv` 写入当前用户的 zsh 或 bash 登录配置。系统提示安装 Command Line Tools 时，完成授权后重新运行。已在仓库根目录时可直接运行 `/bin/bash scripts/setup-macos.sh`。

```bash
bootstrap="$(mktemp)" && /usr/bin/curl -fsSL https://raw.githubusercontent.com/lrj569/auto-website/main/scripts/setup-macos.sh -o "$bootstrap" && /bin/bash "$bootstrap"
```

  成功后打开新的登录终端继续第 3 步。若 Agent 的终端不继承登录环境，使用 `/bin/zsh -lc` 或 `/bin/bash -lc` 运行后续命令。
- Linux 优先使用发行版包管理器。包管理器缺失或提供的版本过低时，使用软件官方安装方式。
- 遇到系统权限、登录或交互式安装授权时，告诉用户具体需要确认的操作。完成授权后继续。

## 3. 刷新环境并验证命令

打开新终端或重新加载当前进程的 PATH。依次运行以下命令，Windows 如有 PowerShell 执行策略限制可使用 `npm.cmd`。

```text
node --version
npm --version
git --version
```

确认版本符合要求且三个命令都可执行。若失败，检查实际可执行路径和终端环境，修复后复测。通过后再执行仓库脚本。

## 4. 下载公开安装包

如果已经取得最新版公开仓库，可直接进入仓库根目录。否则在新的临时目录中执行以下命令，保留已有开发目录和个人配置。

```bash
git clone --depth 1 --branch main https://github.com/lrj569/auto-website.git auto-website
cd auto-website
```

安装器默认不再自动创建 `~/.web-skills/.env`；请将团队分发的 `.env` 配置文件直接放入已安装的 `auto-website/.env` 目录（自动更新会保留该文件；若本机已有旧版 `~/.web-skills/.env` 仍兼容兜底读取）。检查配置时仅显示字段名与就绪状态。

确认当前目录含 `scripts/setup-env.mjs`、`scripts/doctor.mjs` 和 `skills/auto-website/SKILL.md`。后续命令均在这个仓库根目录运行。

## 5. 只安装并验收当前客户端

在仓库根目录只执行当前客户端对应的一行。先运行安装命令，刷新终端环境后运行同一行的自检命令。

| 发起请求的客户端 | 安装命令 | 自检命令 |
| --- | --- | --- |
| Codex | `node scripts/setup-env.mjs --target codex` | `node scripts/doctor.mjs --target codex` |
| Claude Code | `node scripts/setup-env.mjs --target claude` | `node scripts/doctor.mjs --target claude` |
| Antigravity（反重力） | `node scripts/setup-env.mjs --target antigravity` | `node scripts/doctor.mjs --target antigravity` |

若当前客户端使用自定义 Skills 根目录，先执行 `node scripts/setup-env.mjs --skip-install-skills`，再执行 `node scripts/install.mjs --skills-dir "<当前客户端实际 Skills 根目录>"`。此时使用 `node scripts/doctor.mjs` 检查运行环境，并直接核对自定义目录内的入口和六个模块。跳过默认目录安装。

只有用户明确要求全部客户端时才使用 `--target all`。若无法识别当前客户端，先询问要安装到哪一端。安装过程会准备 Python、Pillow、FFmpeg 和 FFprobe，Windows 下还会核对永久 PATH。

逐项核对结果，发现缺失先排查并复测。

- 两条命令均成功退出，Node.js、npm、Git、Python、Pillow、FFmpeg 和 FFprobe 均可用。
- 模板和设计数据齐全。抠图、压缩及品牌分享图三个脚本均能启动，分别对应 `decorativeCutoutExtractor`、`mediaCompressor`、`brandShare`。
- 只核对指定目标的安装结果及入口。默认路径下该目标应显示 `INSTALLED`。需要新会话发现 Skill 时说明具体操作。

| 客户端 | 默认入口 |
| --- | --- |
| Claude Code | `~/.claude/skills/auto-website/SKILL.md` |
| Antigravity | `~/.gemini/config/skills/auto-website/SKILL.md` |
| Codex | `~/.codex/skills/auto-website/SKILL.md` |

最后报告工具版本、每个目标的实际安装路径、自检结果和仍缺少的配置项。业务凭据自检只证明配置存在。保留已安装的 Skill、个人配置与用户项目，清理本次安装专用的临时下载目录。
