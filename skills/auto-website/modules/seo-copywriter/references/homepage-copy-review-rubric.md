# Homepage Copy Independent Audit Rubric (`<slug>-copy-review.md`)

Right after drafting `.site-workspace/copy/<slug>-home.md`, launch a **separate read-only reviewer subagent** (fresh context, strictly forbidden from editing `<slug>-home.md` directly) to audit **Homepage copy (`<slug>-home.md`) ONLY** against `.site-workspace/research/official-source.json` (when present), `.site-workspace/research/serper-evidence.json`, and `.site-workspace/specs/<slug>-website-plan.md`.

Save the reviewer's output verbatim to `.site-workspace/copy/<slug>-copy-review.md`.

---

## 1. Four Audit Dimensions (100 Points Total)

> **Reviewer Anti-Downgrade Guardrail (Read First)**: Every site built in this workflow—whether a Pre-API Launch model-keyword site or any functional demand-keyword site—is a **live commercial cloud SaaS product** that directly generates and exports the finished deliverable matching `--keyword`'s search intent. **Never** criticize a Title, H1, or CTA for "making visitors expect direct generation", and **never** ask the writer to water down the product into `"preview-only"`, `"only previews/downloads a brief"`, or `"cannot generate directly"` disclaimers!

1. **Official Core Spec / Core Search-Intent Capability Parity (`35 pts`)**:
   - Cross-check `<slug>-home.md` directly against the official first-party source (`official-source.json`) and SERP evidence (`serper-evidence.json`)—do **not** rely solely on the plan if the plan downplayed an official flagship spec!
   - Check every buyer-decisive official spec for the target model category:
     - **Video models**: max single-pass clip duration (e.g. `30s`), native peak resolution (`Native 4K`) + standard HD tiers (`720p / 1080p`), frame rate (`24fps`), all supported input modalities (`Text`, `Image`, `Video Reference`, `Audio Reference`), keyframe anchoring (`First & Last Frame`), clip editing/continuation, and native multi-language dialogue/foley.
     - **Image models**: native resolution / upscale ceiling, aspect ratio range, reference/character lock count, inpainting/editing controls, typography/text rendering accuracy.
     - **Audio models**: max track/clip duration, voice/language count, sample rate/format, style/reference audio controls.
   - **Secondary Spec Anti-Repetition**: Flag `🔁 过度重复` whenever a secondary technical constant (such as `24fps`) is repeated `> 4` times across Homepage visible copy as a mechanical filler adjective while primary buyer specs (`30s`, `Native 4K`, `720p/1080p`, `video reference`) are missing or buried.

2. **Natural American English, Conversion Craft & Anti-Spec-Sheet Quality (`25 pts`)**:
   - Audit the page like a senior US SaaS conversion copyeditor—**passing banned-word regexes alone is NOT enough for a high score**.
   - Grade any of the following as **`MAJOR`** (requiring mandatory rewrite + `FIXED` receipt):
     - **Dry spec-sheet / engineering-manual prose**: paragraphs that merely list features (`Supports...`, `Allows users to...`, `Provides...`) without tying them to a tangible creator workflow or deliverable outcome;
     - **Mechanical template-filling or repetitive openings**: 3+ consecutive `Key Features`, `Use Cases`, or `Showcase` items opening with the same robotic verb pattern (`Generate...`, `Create...`, `Choose...`, `Users can...`) or reading like literal `<...>` slot fill-ins;
     - **Chinese-outline translation stiffness**: awkward literal syntax, textbook phrasing, or hollow filler an everyday American would never say out loud;
     - **Heading-echoing filler**: Hero subtitles, `H2` subtitles, or `Use Cases` that merely paraphrase the heading instead of delivering concrete specifics and buyer motivation.
   - Quote every offending sentence verbatim, explain why an everyday US creator/buyer would find it stiff or unconvincing, and provide a sharper, natural American English rewrite direction.

3. **SEO Search Visibility, Actionable CTAs & In-Text Internal Links (`25 pts`)**:
   - Verify `Title` (`<= 60` chars), `Description` (`130–160` chars), `H1`, and `H2` headings cover high-demand buyer keywords naturally (`>= 70%` of `H2`s carry the model/brand name + 10–25 word subtitle directly underneath).
   - Verify every CTA uses specific `action + object/result` phrasing (zero generic `Get Started` / `Learn More`) and body prose embeds natural descriptive in-text links to `/guide` and `/pricing`.

4. **Commercial Integrity, 8–12 Buyer-Grade FAQs, Non-Official Stance & JSON-LD Completeness (`15 pts`)**:
   - **FAQ Completeness & Zero-Padding Audit**: Verify Homepage FAQ contains **8–12 genuinely distinct questions** (`< 8` or `> 12` = `BLOCKER`), with **zero padded/repetitive filler questions** and **thorough `50–95` word answers (`< 40` words = `MAJOR`/`BLOCKER`)** written from a real US user's perspective (covering specs & aspect ratios, multimodal input nuances, editing/audio controls, honest comparison, 100% watermark-free NLE exports, commercial usage rights, one-time non-expiring credit billing, US browser access, and asset privacy).
   - Verify explicit `not affiliated with <Model Owner>` stance (zero `Official` claim), zero fake free-credit promises, exact locked credit-pack numbers (`$9.90/200`, `$29.90/650`, `$49.90/1,200`), and complete `@graph` JSON-LD (`WebPage` + `SoftwareApplication` with distinct `description`, `featureList`, and `AggregateOffer`).

---

## 2. Required Markdown Structure for `<slug>-copy-review.md`

```markdown
# <Brand Name> 首页文案独立审查报告 (`<slug>-home.md`)

- **审查对象**：`.site-workspace/copy/<slug>-home.md`
- **核对基准**：`official-source.json` + `serper-evidence.json` + `<slug>-website-plan.md`
- **总分: <N>/100**
- **审查结论: <PASS | CHANGES_REQUIRED>**

## 1. 官方核心规格与能力覆盖核对表

| 核心能力 / 官方规格 | 证据来源 | 首页当前状态 | 审查诊断与修改建议 |
| --- | --- | --- | --- |
| 单次最大生成时长（如 30s） | `[S#]` / 官方页 | `✅ 准确突出` / `⚠️ 不够明确` / `❌ 未提及` / `🔁 过度重复` | ... |
| 原生最高分辨率（如 Native 4K） | `[S#]` / 官方页 | ... | ... |
| 常规分辨率档位（如 720p / 1080p） | `[S#]` / 官方页 | ... | ... |
| 帧率参数（如 24fps 频次控制） | `[S#]` / 官方页 | ... | ... |
| 全模态输入（文字 / 图片 / 视频参考 / 音频） | `[S#]` / 官方页 | ... | ... |

## 2. 分级问题清单

*(级别仅限 `BLOCKER`、`MAJOR`、`MINOR`；若无问题写 `无`)*

| 编号 | 级别 | 所在模块 | 原文摘录 / 缺失点 | 问题原因 | 修改验收要求 |
| --- | --- | --- | --- | --- | --- |
| `R1` | `BLOCKER` | `Hero / Key Features` | ... | ... | ... |
| `R2` | `MAJOR` | `Input Modes` | ... | ... | ... |

## 3. 分项得分

- 官方核心规格与能力覆盖：`<n>/35`
- 地道美式英语与去 AI 味：`<n>/25`
- SEO 标题层级、CTA 与句内内链：`<n>/25`
- 商业边界、非官方声明与 Schema：`<n>/15`

## 4. 主 Agent 修复回执

*(由主 Agent 根据上述问题逐条修改 `<slug>-home.md` 后填写；所有 `BLOCKER`、`MAJOR` 以及第 1 表中的 `❌` / `⚠️` / `🔁` 项必须全部修复并标记 `FIXED`)*

| 对应编号 / 规格项 | 修改后在 `<slug>-home.md` 的落位与新文案摘要 | 状态 |
| --- | --- | --- |
| `R1` | ... | `FIXED` |
```
