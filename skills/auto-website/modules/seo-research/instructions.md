# SEO Research & Website Strategist

Turn a **model keyword** (or demand keyword) plus optional competitor URL into two Chinese deliverables in `<target-project>/.site-workspace/`:

1. `research/<slug>-serp-report.md` — SERP & market research report (every conclusion cites `[S#]`)
2. `specs/<slug>-website-plan.md` — website SEO & content architecture plan

Internal docs are written in Chinese (keep exact English keywords, model names, URLs, routes). Customer-facing copy downstream is natural American English.

---

## Ground Rules (single source — references do not repeat these)

1. **Full Production SaaS Positioning (Model Keywords & Functional Demand Keywords Alike — Never Downgrade to a Preview/Brief Mock)**:
   - Every standalone site—whether targeting an **AI model keyword** (`keyword_kind: model | mixed`) or **any functional demand keyword** (`keyword_kind: demand`, across video, image, audio, editing, upscaling, lip-sync, storyboarding, scripting, or any vertical tool workflow)—is a **live, commercial cloud SaaS product** delivering the real finished output that searchers of `--keyword` actually want.
   - **Strictly Forbidden Self-Sabotage**: Phase A's `"stop at local preview"` and template API scaffolding are internal engineering workflow rules only. **Never** position the website in report/plan as `"只做交互预览"`, `"离线下载草稿/brief 替代生成"`, or `"避免让访客误以为已经能生成..."`, and never strip out the keyword's core deliverable promise.
   - **Capability Status (`本站可用` / `待接口确认` / `官方有但本站未接`)**:
     - Every capability in report §4 carries one status: `本站可用` (confirmed API params, verified official core generation specs in Pre-API Launch, or core functional workflow capabilities matching a `demand` keyword's search intent), `待接口确认` (secondary UI quota/slot limit not yet finalized, e.g. exact max batch file count), or `官方有但本站未接` (separate business model or separate model SKU, e.g. developer REST API billing or a separate `Flash` lightweight SKU).
     - **When explicit backend API parameters ARE supplied upfront**: lock `本站可用` strictly to those API limits and mark unexposed specs `官方有但本站未接`.
     - **Pre-API Launch / Demand-Keyword Default (when no restrictive API spec is supplied)**: for model keywords, treat the target model's **official verified core generation specs** (max single-pass duration such as `30s`, native highest resolution such as `Native 4K` plus standard tiers `720p / 1080p`, frame rate, all supported input modalities `text / image / video / audio`, first/last frame control, clip editing & extension, multi-language dialogue/audio) as `本站可用`; for functional demand keywords, treat the core cloud SaaS capabilities required to fulfill `--keyword`'s search intent end-to-end as `本站可用`. Enter them into plan §2.3 and highlight them prominently.
   - Only `本站可用` / `待接口确认` items may enter plan §2.3. `官方有但本站未接` items may appear only in `what-is` / `whats-new` context.
   - All exports are watermark-free (platform fact). Pricing: 3 one-time credit packs (`200/$9.90`, `650/$29.90`, `1,200/$49.90`, credits never expire).
2. **Not the official site (and never invent a brand name).** Reuse the exact `brandName` initialized in `.site-workspace/site-state.json` (which defaults to the keyword/domain unless the user explicitly passed `--site-name`); **never invent an unrequested fictional brand name**. Title/H1 must not use `Official` or imply official ownership; for model/third-party brand keywords, plan §1 records the "not affiliated with <model owner>" disclosure direction (for pure generic demand keywords on our own brand domain, state independent SaaS brand identity). Lock one canonical brand/model spelling.
3. **Title selection order**: buyer demand strength → perceived output payoff → differentiation. A niche input format nobody searches for is never the Title hook. The "swap-name test" (would this Title still be true for a rival model?) is a tie-breaker, not a gate.
4. **Evidence or it didn't happen (and never flatten headline numeric differentiators).** Every SERP observation, capability, selling point, and expansion page cites `[S#]` from the evidence source index (report §6). Whenever official or top-tier sources expose concrete quantitative differentiators (e.g., max duration, max multimodal reference count, supported language/dialect count, resolution tiers, or official generational alias), capture the exact numbers in Report §4.1 & §4.2—never flatten them into vague generic labels. No fabricated volume/KD in `serper-only` mode — write `未查询（默认 Serper）`.
5. **Archetype-Adaptive Dynamic Modules & Top-of-Page Hero vs. `#tool` Architecture (Ban Lazy 7-Module Skeletons on Model Sites, Keep Demand Sites Focused)**:
   - Fixed anchors across all sites: `hero` first; `key-features` present; `pricing-preview` → `faq` → `final-cta` last.
   - **Hero vs. Second-Module `#tool` Placement (`model | mixed` vs. `demand`)**:
     - On **`model | mixed`** sites, `01: hero` is ALWAYS a **pure visual brand & flagship showcase first screen** (`H1` + `Subtitle` + flagship proof visual + `Primary CTA -> /#tool` button), while the interactive generation form (`#tool`) renders immediately below Hero as the **standalone second module** (never cram form inputs into the first-screen Hero on model sites).
     - On **`demand`** focused utility sites, Stage 4 automatically rotates between direct above-the-fold tool Hero (`inline-hero`) and split visual Hero + second-module `#tool` (`second-module`) via `style-ledger.json` so consecutive sites never share identical opening layouts.
   - **Broad Creative Model / Platform Keywords (`keyword_kind: model | mixed`)**: Never ship a bare 7-module skeleton! Plan **8–11 cohesive Homepage modules**, explicitly incorporating:
     - `showcase` (**3–4 high-desire commercial/creative examples**, never just 2);
     - `what-is` (whenever SERP/PAA includes `what is <model>` or generational/alias identity);
     - **`use-cases` (mandatory for `model | mixed`: 4–5 mainstream commercial & creator verticals where buyers actually spend credits)**;
     - **`comparison` (whenever `serper-evidence.json` → `intentDigest.comparison.hasStrongSignal` is `true`)**: compare `<Brand/Model>` honestly against the top detected rival models and/or its previous generation across verified public specs & workflow fit—**never omit `comparison` just because an older version lacks full docs when rival `vs` queries appear in SERP**;
     - **At least 1 interactive / first-run conversion accelerator module** chosen from SERP evidence—such as `prompt-starters` (3–4 ready-to-run prompt cards on Homepage with Copy + `Try it` prefill, zero extra video cost, prioritized whenever `intentDigest.prompts.hasStrongSignal` is `true`), `same-input-directions` (one starting asset steered into 2–3 distinct creative results), `input-modes`, `whats-new`, or `specs`;
     - `how-to-use` (3 steps).
   - **Focused Functional Demand Keywords (`keyword_kind: demand`)**: Keep lean and intent-driven (`>= 6` modules)—prioritize `before-after` / `showcase`, core workflow controls, `use-cases` (when multi-vertical), `comparison` (only when `vs` / alternative workflow intent appears in `intentDigest`), `how-to-use`, and closing conversion anchors without forcing encyclopedia bloat onto a single-purpose tool.
6. **Scope boundary.** Decide topics, intents, proof targets, and order. Never prescribe column counts, widths, widget names, aspect ratios, or shot scripts (Stage 4 owns those).
7. **Hard bans.** No `/text-to-video`, `/image-to-video`, `/text-to-image`, `/image-to-image` doorway pages; no `<keyword> api` or `/api` routes; V1 is exactly `/`, `/guide`, `/pricing`.

---

## Workflow

Locate this module's directory (`<module-dir>`). Each step writes a file; the next step reads it. Do not skip ahead.

### Step 1 — Collect evidence (default: Serper + Autocomplete + community)

```bash
node "<module-dir>/scripts/fetch-serper.mjs" \
  --case-keyword "<primary-keyword>" \
  --gl us --hl en \
  --output "<target-project>/.site-workspace/research/serper-evidence.json"
```

Default seeds (9 Serper credits): primary, `free`, `vs`, `prompts`, `how to use`, `what is`, `pricing`, `site:reddit.com`, `site:youtube.com`. Google Autocomplete runs automatically and never blocks on failure. The output contains:
- `intentDigest` — pre-extracted high-intent planning summary (`comparison.counterparts` + `[S#]`, `prompts.sampleQueries` + `[S#]`, `whatIs.questions` + `[S#]`, exact `freeAndPricing.freeCandidateCount`, `community.highlights`, and `recommendedModules`). Read `intentDigest` first so high-demand modules (especially `comparison` and `prompt-starters`) and `free` counts are never missed.
- `sources` (`S1..Sn`) — cite these IDs directly.

Optional: check Google Trends manually for lifecycle stage; if unavailable, write `Trends 未获取` in report §2.

### Step 2 — Optional DataForSEO (only on `/seo-dataforseo` or `researchOptions.dataforseoOptIn: true`)

```bash
node "<module-dir>/scripts/fetch-dataforseo.mjs" \
  --from-serper "<target-project>/.site-workspace/research/serper-evidence.json" \
  --confirm-opt-in \
  --output "<target-project>/.site-workspace/research/dataforseo-metrics.json"
```

### Step 3 — Official first-party source & competitors verification

- **Official First-Party Spec Verification (Mandatory when present in SERP)**: If SERP includes an official model owner or official cloud-platform page (e.g., `ai.byteplus.com`, `openai.com`, `deepmind.google`, `runwayml.com`, `klingai.com`), scrape it first so exact max duration, native & standard resolution tiers, frame rate, and all input modalities are archived on disk:
  ```bash
  node "<module-dir>/scripts/fetch-competitor-seo.mjs" --url "<official-url>" --mode official \
    --output "<target-project>/.site-workspace/research/official-source.json"
  ```
- **Third-Party Competitors**: Competitor URL given → run the extractor on it. Not given → pick 2–3 comparable third-party sites from the Top 10 (not the official site, news, or UGC) and run it for each:
  ```bash
  node "<module-dir>/scripts/fetch-competitor-seo.mjs" --url "<url>" \
    --output "<target-project>/.site-workspace/research/competitor-<n>.json"
  ```
- **Capabilities**: If the user supplied API parameters, use them as the `本站可用` baseline. Otherwise (Pre-API Launch), treat all verified official core generation specs from `official-source.json` as `本站可用` so buyers searching the model keyword see complete, accurate flagship specs; reserve `官方有但本站未接` for separate SKUs (`Flash` variant) or developer API billing. Add each official doc / API source to report §6 with type `官方文档` or `API 参数`.

### Step 4 — Write both reports (Lean Table-First Format — Zero Bloated Chinese Essays!)

Read [references/intent-and-matrix-rules.md](./references/intent-and-matrix-rules.md) (decision methods), [references/report-and-plan-template.md](./references/report-and-plan-template.md) (structure), and [references/quality-rubric.md](./references/quality-rubric.md) (quality bar, good-vs-bad snippets, category rules for video / image / audio). Keep both Chinese reports **tight, crisp, and table-driven** (target `<= 180` lines each; put facts, `[S#]` citations, quantitative specs, and anchor clusters directly in structured tables/bullets without writing multi-paragraph Chinese filler prose). Fill every table with specifics; no `...`, `同上`, `略`, `待补充`.

### Step 5 — Validate

```bash
node "<module-dir>/scripts/validate-research-plan.mjs" --project "<target-project>"
```

Fix every error and re-run until `[PASS]`. Do not mark the stage complete while it fails.

### Step 6 — Review Policy (Fast Consolidated Review on Full Builds vs. Standalone Stage 2 Review)

- **Full Site Builds (`Segment A`: `Stage 2` + `Stage 3` Unified)**: Skip spawning a separate Stage 2 review subagent! Once `validate-research-plan.mjs` (Step 5) passes `[PASS]`, mark `research_plan` completed immediately and proceed straight to Stage 3 English copywriting—Stage 3's mandatory Homepage review (`<slug>-copy-review.md`) consolidates both `official-source.json` / `serper-evidence.json` spec parity and US English editorial quality in a single pass (saving ~10 minutes of duplicate subagent cold-start and Chinese prose auditing).
- **Scoped Stage-2-Only Requests** (when the user asks *only* for SEO research/plan without Stage 3 copywriting): Have a **separate** reviewer score both docs against `references/quality-rubric.md`, write `.site-workspace/research/<slug>-review.md` (`总分: <N>/100`), revise if `< 80`, and run `node "<module-dir>/scripts/validate-research-plan.mjs" --project "<target-project>" --require-review`.

---

## Done Checklist (paste into your final message)

- [ ] Validator output (`[PASS]` line)
- [ ] Seed queries run (core / community counts) and Autocomplete status
- [ ] Number of `[S#]` citations in report and plan
- [ ] Capability counts by status (`本站可用` / `待接口确认` / `官方有但本站未接`)
- [ ] Reviewer score
