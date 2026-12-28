# 中文调研报告与整站规划报告模板

> 结构模板。判断方法见 `intent-and-matrix-rules.md`，质量标准与好坏示例见 `quality-rubric.md`。所有结论引用 `[S#]`（编号来自报告 §6 来源索引）。

两份文档保存在目标站点 `.site-workspace/` 下：
1. `.site-workspace/research/<slug>-serp-report.md`
2. `.site-workspace/specs/<slug>-website-plan.md`

---

## 文档一：SERP 与市场调研报告

```markdown
---
keyword: "<exact primary keyword>"
slug: "<slug>"
market: "US / en"
data_mode: "<serper-only | serper+dataforseo>"
competitor_url: "<url or auto>"
observed_at: "YYYY-MM-DD"
---

# SERP 与市场调研报告：<keyword>

## 1. 调研背景与数据溯源
- 核心关键词、市场（`gl=us, hl=en`）、数据模式
- 实际查询的种子词（核心 / 社区）、Autocomplete 是否成功、Trends 是否获取、credits 消耗

## 2. 搜索意图、受众与模型词专项
- **词性**：`demand` / `model` / `mixed`
- **核心受众**：2–3 类，写清「谁、拿什么素材、要交付什么、靠什么判断好用」
- **子意图分布**：输入方式 / 对比 / 规格 / 价格 / 教程 / prompts，各附 `[S#]`
- **PAA 与直接答案**：标注哪些进首页（促单）、哪些进 `/guide`（实操排错）
- **社区真实疑问（Reddit / YouTube）**：3–6 条，附 `[S#]`
- **free 意图**：相关候选词与 PAA、本站是否有免费额度、承接方式
- **生命周期**：阶段判断与依据；下一代版本承接策略

## 3. Google Top 10 与同质化诊断
| 排名 | URL | 类型（官方/新闻/UGC/聚合平台/第三方站） | Title / H1 | 主打卖点 | 来源 | 本站反超切口 |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | ... | ... | ... | ... | `[S1]` | ... |

- **SERP 结构结论**：第三方站数量与独立站可排空间
- **标题撞车点与破局点**

## 4. 本站能力清单与卖点评估
### 4.1 能力清单（按本站状态区分）
| 能力编号 | 能力 / 特性 | 本站状态（`本站可用` / `待接口确认` / `官方有但本站未接`） | 关键参数 | 来源 |
| --- | --- | --- | --- | --- |
| `C1` | ... | `本站可用` | ... | `[S#]` |

- **代际升级**（版本模型）：相对上一代的已证实变化，附来源

### 4.2 候选卖点评估
| 候选卖点（含硬数字） | 需求强度（`核心刚需` / `高价值加分` / `小众进阶`） | 需求依据 | 差异度 | 建议落位 |
| --- | --- | --- | --- | --- |
| ... | `核心刚需` | `[S#]` | ... | `Title后缀 + Hero Subtitle首句` |

### 4.3 竞品文案与模块拆解
提供了竞品 URL 或自动挑选的 2–3 个第三方站：TDK、H1–H3 话题、Schema 类型、内容缺口。

## 5. 证据边界与剔除记录
- 传闻或无一手来源的项（不进卖点）
- 已剔除方向（`<keyword> api`、基础 Tab 门页词等）

## 6. 来源索引
| 编号 | URL | 类型（`serp` / `paa` / `community` / `官方文档` / `API 参数`） |
| --- | --- | --- |
| `S1` | https://... | `serp` |
```

---

## 文档二：整站 SEO 与内容架构规划报告

```markdown
---
title: "<Brand Name> 网站 SEO 与内容架构规划报告"
keyword: "<exact primary keyword>"
slug: "<slug>"
brand_name: "<Brand Name>"
keyword_kind: "<demand | model | mixed>"
product_type: "<video | image | audio | text | other>"
data_mode: "<serper-only | serper+dataforseo>"
planning_mode: "v1-three-page"
source_report: ".site-workspace/research/<slug>-serp-report.md"
last_updated: "YYYY-MM-DD"
---

# <Brand Name> 网站 SEO 与内容架构规划报告

## 1. 定位、命名与 Top 3 卖点
- **标准写法**：站点名 `<Brand Name>`（严格沿用 `.site-workspace/site-state.json` 中的 `brandName`，严禁自行编造新品牌词）/ 模型 `<Canonical Model Spelling>` / 域名 `<https://...>`
- **非官方声明**：本站为独立第三方平台，not affiliated with `<Model Owner>`；Title / H1 不使用 Official 字样
- **平台事实**：导出无水印；3 档一次性积分包（`200/$9.90`、`650/$29.90`、`1,200/$49.90`，积分永不过期）
- **品类**：`<demand|model|mixed>` / `<video|image|audio|text|other>`（英文品类词 `<...>`）
- **受众与交付链路**
- **Top 3 卖点**（各附需求依据 `[S#]`）：1. Title 后缀 / 2. Subtitle 与 Showcase / 3. 工作流或交付质量

## 2. 首页（`/`）架构

### 2.1 首屏四字段
- **候选 Title**：1. 成品结果型 2. 完整工作流型 3. 特色输入型
- **最终 Title（≤ 60 字符）** + 选定理由（按 需求强度 → 结果感知 → 差异度）
- **Description（130–160 字符）**
- **H1**
- **Subtitle**

### 2.2 首页模块编排
- **编排说明**：what-is / whats-new 取舍、Showcase 题材方向、Use Cases 人群覆盖、FAQ 方向（含无水印、free 意图）

| 顺序 | 动态模块标识 | 英文主题方向 | 策划动作 | 承接词簇 | 要回答的访客问题与必写内容 | 与 `/guide`、`/pricing` 的边界 |
| --- | --- | --- | --- | --- | --- | --- |
| 01 | `hero` | ... | 核心锚点 | ... | ... | ... |
| ... | `key-features` | ... | 核心锚点 | ... | ... | ... |
| N-2 | `pricing-preview` | ... | 核心锚点 | ... | ... | ... |
| N-1 | `faq` | ... | 核心锚点 | ... | ... | ... |
| N | `final-cta` | ... | 核心锚点 | ... | ... | ... |

### 2.3 能力覆盖、证明目标与跨页承接
| 能力编号 | 能力 / 特性 | 受众收益 | `key-features` 展开方式 | `showcase` 作品证明 | `/guide` 承接 | 证明目标（访客应看到的变化） | 起始素材数量 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `C1` | ... | ... | `独立 H3 展开` | `必做案例` | `必做案例` | ... | 1 |

### 2.4 信息增量计划
本站独有、Top 10 没有的内容（实测样例、Prompt 写法、局限说明等），以及交给哪个阶段/模块。

## 3. 首发三页关键词归属
| 首发路由 | 页面角色 | 主攻核心词 | 辅助词簇 | 搜索量 / KD | 核心意图 | 防抢词边界 |
| --- | --- | --- | --- | --- | --- | --- |
| `/` | ... | `<primary keyword>` | ... | `未查询（默认 Serper）` | ... | ... |
| `/guide` | ... | `how to use <keyword>` | ... | ... | ... | ... |
| `/pricing` | ... | `<keyword> pricing` | ... | ... | ... | ... |

## 4. 长尾词矩阵与扩页
### 4.1 词群去向
| 词群 | 代表关键词 | 意图 | 月搜索量 | KD | CPC | 处置（首页模块 / `/guide` / `/pricing` / 二期扩页 / 剔除） | 依据 |
| --- | --- | --- | --- | --- | --- | --- | --- |

### 4.2 二期扩页（0–7 个，每行附 `[S#]`）
| 推荐等级 | 建议路由 | 页面定位 | 主攻长尾词 | 聚合词簇 | 主导意图 | 月搜索量 | KD | 为什么值得做（含 `[S#]`） |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |

## 5. URL 拓扑与内链
- 首发导航与页脚（保留 `/terms`、`/privacy`、`/refund`），二期扩页挂载建议

| 来源页面 | 目标页面 | 嵌入模块与语境 | 锚文本词簇（主词 + 2–3 个自然变体） | 目的 |
| --- | --- | --- | --- | --- |
| `/` | `/guide` | ... | ... | ... |
| `/` | `/pricing` | ... | ... | ... |
| `/guide` | `/` | ... | ... | ... |
| `/pricing` | `/` | ... | ... | ... |
```
