# Web Skills 自动建站 · 同事使用手册

面向欧美 SaaS 独立站的单入口建站 Skill `auto-website`，原生支持 **Claude Code**、**反重力（Antigravity）** 与 **Codex**，兼容 **Windows / macOS / Linux**。

---

## 一、同事只复制这一句话

```text
帮我安装这个 Skill 仓库：https://github.com/lrj569/auto-website
```

安装和自动更新通过公开仓库完成，无需 GitHub 账号、SSH 或个人令牌。联网调研、素材生成、登录和部署各自需要对应的业务授权。

**在哪个客户端发送，就只装到哪个客户端。** 在 Codex 中发送时只安装到 Codex，Claude Code 和反重力同理。

**Agent 安装入口**　先读取 [INSTALL.md](INSTALL.md)，只执行当前客户端对应的安装与自检命令。仅当用户明确要求安装到全部客户端时才使用 `--target all`。

### 安装后在哪里找

`~` 表示当前系统用户的主目录。以下是本仓库安装器的默认位置。

| 客户端 | 安装后的入口文件 |
| --- | --- |
| Codex | `~/.codex/skills/auto-website/SKILL.md` |
| Claude Code | `~/.claude/skills/auto-website/SKILL.md` |
| Antigravity | `~/.gemini/config/skills/auto-website/SKILL.md` |

若客户端实际使用其他 Skills 根目录，在克隆的仓库根目录执行 `node scripts/install.mjs --skills-dir "<实际 Skills 根目录>"`。安装器会自动创建 `auto-website` 子目录。重开客户端会话，确认能找到 `auto-website`。

### 系统准备与复查

- **Windows** 安装脚本检查系统和当前用户的永久 PATH，只为缺失的 Node.js、npm、Git、Python、FFmpeg 和 FFprobe 补充当前用户目录。临时目录和当前虚拟环境不会作为新增来源。检查结果以重新读取的永久 PATH 为准。可用 `node scripts/setup-env.mjs --target codex --dry-run` 只预览。已开着的客户端需重新登录 Windows 或重启后再验证。
- **macOS** 首次安装由 Agent 按 [安装指南](INSTALL.md) 使用系统 Bash 引导 Homebrew，补齐 Node.js 和 Git。若系统弹出 Command Line Tools 安装或管理员授权窗口，请按提示确认。脚本自动检测并补充 zsh 或 bash 登录配置，重复执行会复用已有配置。新登录终端中用 `node scripts/doctor.mjs --target codex` 验证（替换成当前客户端）。图形客户端若未继承终端环境，可从已配置好的登录终端启动。
- **已安装的同事** 在最新版分发仓库目录执行 `node scripts/setup-env.mjs --skip-install-skills` 即可单独检查并补齐环境。

## 二、手动安装 Skills（开发者可选方式）

以下方式适用于已准备好 Node.js 和 Git 的电脑。

首次安装推荐让 Agent 按 [INSTALL.md](INSTALL.md) 完成全部自检。

### 指定单个客户端安装（以 Codex 为例）
```bash
git clone https://github.com/lrj569/auto-website.git
cd auto-website
node scripts/setup-env.mjs --target codex
node scripts/doctor.mjs
```
Claude Code 使用 `--target claude`，反重力使用 `--target antigravity`。省略目标时会尝试识别当前会话，无法唯一识别时停止并提示指定客户端。

---

### 从七个旧入口迁移

在已获取单包版本的仓库根目录运行以下命令。需要 Node.js 22.12.0+ 和 Git。

```bash
node scripts/install.mjs --target codex --migrate-legacy
node scripts/doctor.mjs --target codex
```

原已安装七入口用户和使用旧私有更新源的单入口用户都需从本公开仓库安装一次。如果个人配置中设置了旧的 `WEB_SKILLS_REPO`，移除该覆盖项以恢复默认公开来源。

示例只迁移 Codex。其他客户端请将安装和自检命令中的 `codex` 换成对应目标。安装器先校验新的 `auto-website/`，再移除与七入口基线 `513a1d3` 文件完全匹配的旧目录。未识别的版本、带个人文件的目录和链接会保留并列出路径。重新打开会话后检查客户端实际加载的入口。首次迁移需要使用新版安装器，旧更新器依赖历史目录名称。

### 日常调用与更新

统一从 `auto-website` 入口说出任务，例如“只调研这个关键词”“仅修改首页文案”“压缩现有视频”。入口按需加载包内六个模块。每次新建站点前检查当前安装目录，远端代码直接覆盖包内差异。个人配置放在包外。离线时暂停新建，已有项目续做跳过更新。详见[自动更新机制](自动更新机制.md)。

## 三、配置团队密钥（只需首次配一次）

业务功能按需配置。个人配置文件为 `~/.web-skills/.env`（Windows 路径为 `C:\Users\<你的用户名>\.web-skills\.env`，macOS 为 `/Users/<你的用户名>/.web-skills/.env`）。下载和更新不需要填写 GitHub 凭据。

按需填入团队密钥：

| 配置分组 | 关键变量 | 用途说明 |
| :--- | :--- | :--- |
| **模板与仓库** | `TEMPLATE_REPO`、`GITHUB_PAT`、`GITHUB_OWNER` | 按需拉取远程模板及上线阶段推送代码 |
| **SEO 市场调研** | `SERPER_API_KEY` | **默认必配**：实时抓取欧美 Google 搜索结果与用户高频问题 |
| **深度词量查询** | `DATAFORSEO_API_KEY`（或 `LOGIN` + `PASSWORD`） | **按需选配**：仅在发送 `/seo-dataforseo` 指令时查询长尾词月搜索量与竞争难度 |
| **媒体素材生成** | `IMAGE_API_*`、`VIDEO_API_*` | 调用团队生图与生视频接口生成页面配图和演示视频 |
| **登录与统计** | `GCP_OAUTH_PROJECT_ID`、`GA4_ACCOUNT_ID`、`GOOGLE_OAUTH_*` | 自动配置 Google 登录 Client ID、GA4 流量统计与 GSC 站长验证 |
| **部署与域名** | `VERCEL_TOKEN`、`CLOUDFLARE_API_TOKEN`、`SITE_DEPLOYMENTS_API_*` | 自动解析双域名、部署 Vercel 并配置安全证书 |

配好后，可在仓库目录运行一次体检命令确认环境就绪（不会打印明文密钥）：
```bash
node scripts/doctor.mjs
```

---

## 四、日常建站怎么用（直接复制 Prompt）

每次建站只需准备好 **4 项基础信息**：`关键词`、`正式域名`、`业务接口`、`appid`（如有参考竞品网址也可一并附上）。

### 1. 常规建站指令（默认使用 Serper 快速调研）
```text
帮我新建一个欧美 SaaS 独立站：
- 关键词：<目标模型词或需求词>
- 正式域名：www.example.com
- 业务接口：https://art.example.com
- appid：example_app_id
- 参考竞品网址（可选）：https://competitor.com
```

### 2. 开启深度查词建站（额外用 DataForSEO 查搜索量与竞争难度）
在指令开头加上 `/seo-dataforseo` 即可开启：
```text
/seo-dataforseo ai video watermark remover
帮我新建这个欧美 SaaS 独立站，启用 DataForSEO 补充长尾词搜索量与 KD 难度：
- 关键词：ai video watermark remover
- 正式域名：www.example.com
- 业务接口：https://svc.example.com
- appid：example_app_id
```

### 3. 人工预览确认与正式上线（两段式安全卡点）
系统跑完本地开发与 Google 登录配置后，会**自动暂停**并向你展示：
1. 新站本地目录与预览方式；
2. 自动生成的 `PUBLIC_GOOGLE_CLIENT_ID`（**请复制并填入业务后台对应站点配置中**）。

你在本地检查页面文案、图片视频、登录配置确认无误后，直接回复以下四个字即可触发自动上线（流量统计埋点、GitHub 建仓推送、域名解析、Vercel 部署、证书配置与 GSC 收录提交）：
```text
部署代码
```

---

## 五、常见问题排查

- **Windows 下 Git 拉取 GitHub 偶发 `TLS connect error` 报错？**
  内置拉取逻辑已默认启用 Windows 原生安全通道；若你自己平时在终端手动 `git clone` 遇到此问题，可执行一次：
  ```powershell
  git config --global http.sslBackend schannel
  ```
- **新生成的网站代码存放在哪里？**
  默认存放在你用户主目录下的 `~/web-skills-sites/<站点标识>`（也可在 `.env` 中通过 `SITES_ROOT_DIR` 自定义存放目录），调研与规划过程文档保存在站点内的 `.site-workspace/` 目录中（已自动加入 `.gitignore`，不会污染线上代码）。
