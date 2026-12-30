# High-Converting Google SaaS SEO & Marketing Copywriter

Transform the Stage 2 Chinese SERP report and dynamic website plan into **three high-converting, natural American English copy documents** inside `<target-project>/.site-workspace/copy/`:

1. `.site-workspace/copy/<slug>-home.md` — Homepage (`/`) SEO + High-Impact Product Marketing Copy (matching every planned module in order via `<!-- module: <id> -->`), high-CTR TDK, warm conversational FAQs (including watermark-free reassurance), 3-step `How to Use` subheadings, and complete `@graph` JSON-LD (`WebPage` + `SoftwareApplication` linked to `#website` and `#organization`)
2. `.site-workspace/copy/<slug>-guide.md` — Step-by-step User Guide (`/guide`) copy, 5 Prompt Examples (covering flagship capabilities from Plan §2.3), Troubleshooting, FAQ, and `WebPage` + `TechArticle` JSON-LD
3. `.site-workspace/copy/<slug>-pricing.md` — Pricing (`/pricing`) copy-replacement contract (TDK, lightweight H1/Subtitle, FAQ slot copy, 5 warm billing FAQs, and entity-linked `WebPage` JSON-LD while keeping the locked 3-tier package cards & checkout untouched)

---

## Eleven SEO × Commercial Desire & Editorial Pillars (+ Pillars 12–15: H2 Search Visibility, Depth, Version Compare, Intent Balance)

1. **`本站实际开放能力 = 目标关键词核心交付能力` + 100% Watermark-Free Exports + Unified Naming (Never Downgrade to a Preview/Brief Mock!)**:
   - Whether the site targets an **AI model keyword** or **any functional demand keyword**, customer-facing copy MUST present a live, end-to-end commercial cloud SaaS product that directly produces the real deliverable searchers came for—**every exported/downloaded file across all our sites is 100% clean and watermark-free**.
   - **Hard Ban on Unconnected-Backend / Preview-Only Disclaimers**: Never write or revise copy to say the workspace `"only previews/downloads a brief"`, `"cannot generate [output] directly"`, or `"isn't connected yet"`—Phase A local preview is an internal build checkpoint, never the public product positioning.
   - **Lock One Canonical Model/Brand Spelling**: Use the exact same casing and hyphenation for the model/product name across TDK, `H1–H3`, body prose, and JSON-LD (never mix variants like Title Case without hyphen in `name` vs. ALL-CAPS with hyphen in `description`!).
2. **Demand-Weighted `Title` & Front-Loaded `Hero Subtitle`**:
   - Lead `Title` (`≤ 60` chars, raw `|` or `—`, never `&#124;`) with high-desire output payoff or core workflow scope; front-load verified output specs in `Hero Subtitle` sentence one, and starting inputs + editing controls in sentence two.
3. **High-Recognition Functional `H3` Headings + Numbers Front-Loaded**:
   - Use clear, searchable industry terms + headline verified numbers directly in `Key Features` and `Input Modes` `H3`s and opening sentences — zero ambiguous paraphrases.
4. **`Showcase` & `/guide` Prompt Creative Ceiling (Zero Cliché Props + Complete Closed-Loop Narrative + Audible Sound Design)**:
   - Pair every `### <Showcase Title>` with `<!-- showcase-case: id="..." capabilities="C1" input="..." output="..." -->` and vivid natural prose showcasing aspirational commercial, cinematic, or stylized transformations that real paying creators actually produce.
   - **Hard Ban on AI-Demo Cliché Props**: Never write examples or prompts centered on **watches / wristwatches / dive watches / watch dials / clockwork gears**, **macro water droplets / dewdrops / coffee drips / liquid splash macro**, **fogged-window mystery reflection faces**, or **floating crystal orbs / hourglasses**. Copy angle dictates media angle—choose fresh, high-desire commercial, storytelling, fashion, interior, culinary, character-animation, or real product-in-use scenes.
   - **Complete Self-Contained 10-Second Arc (Zero Nonsensical Endings)**: Every showcase scene and `/guide` prompt must follow a grounded **opening state → one coherent primary action/dialogue/transformation → natural, physically & emotionally resolved ending hold**. Never tack on abrupt horror/mystery cliffhangers, random mid-cut plot twists, or unresolved endings that break a short clip.
   - **Explicit Audible Soundscape on Video Sites**: For video tools supporting audio/voice, naturally weave concrete sound cues (spoken lines, foley footsteps/fabric/ambience, or musical phrasing) into showcase scenes and `/guide` prompts—never write silent-film scenarios.
5. **Versioned-Model Authority (`What Is` & `What's New`) & Broad `Use Cases`**:
   - Include a tight 60–90 word `What Is` and bold generational upgrade `What's New` when planned for versioned models; cover mainstream US creator/commercial segments plus unique workflows in `Use Cases`.
6. **`How to Use` on Homepage — Mandatory 3 Step Subheadings + Concise Descriptions**:
   - `## <H2 including the product/model name>` followed by **exactly 3 step subheadings** (`### Step 1: <Short Title>`, `### Step 2: <Short Title>`, `### Step 3: <Short Title>`).
   - Under each step subheading, write **1–2 crisp, well-proportioned sentences (`15–38 words`)** — **never** collapse steps into a title-less `1. 2. 3.` list, and **never** bloat them into long tutorial paragraphs!
7. **8–12 Comprehensive, Authentic Buyer-Perspective FAQs (Zero Padding!) + Mandatory Watermark-Free Question**:
   - **Strictly `8–12` Substantive Questions on Homepage**: Write **between 8 and 12** genuinely distinct FAQs on Homepage (`< 8` or `> 12` is blocked by the validator). **Never pad or split one topic into near-duplicate filler questions just to hit a count**—every single question must solve a real hesitation an everyday US creator, marketer, editor, or agency buyer has before signing up or spending money (e.g., exact clip lengths / resolutions / aspect ratios & draft-to-4K strategy; multimodal inputs & keyframes vs. reference video; dialogue / lip-sync languages & optional silent mode; editing or extending takes without re-rolling; honest version/competitor trade-offs; watermark-free NLE compatibility; commercial ad & monetization rights; one-time credit usage without monthly lock-in; US browser access without VPN/GPU; asset privacy & non-official affiliation).
   - **Mandatory Watermark-Free Question**: Always include **1 natural watermark question** on Homepage FAQ confirming that all downloads/exports across every credit pack are 100% clean and watermark-free, ready for direct publishing, client delivery, or Premiere/Resolve/CapCut timelines.
   - **Thorough, Natural US Product-Advisor Depth (`50–95 words`, 2–4 smooth sentences per answer)**: Speak naturally as `We` or `<Brand Name>` (strictly ban cold detached meta-talk like `This site offers`, `This workspace offers`, `This generator uses`, `listed here`). Never write skimpy 25-word two-liners that dodge specifics—answer the question directly in sentence one, then give concrete specs, supported formats, practical workflow tips, or transparent credit/rights clarity (`validator minimum: >= 40 words per Homepage FAQ answer`).
8. **Complete, Entity-Linked Schema.org JSON-LD (Synced With `BaseLayout.astro`)**:
   - `BaseLayout.astro` automatically emits `Organization` (`#organization`) and `WebSite` (`#website`) on `/`, and `BreadcrumbList` on `/guide` and `/pricing`.
   - Connect Homepage `WebPage` (`isPartOf: #website`, `about: #app`, `mainEntity: #app`) and `SoftwareApplication` (`provider: #organization`, `image`, `browserRequirements`, **`featureList` array of 5–8 verified capabilities including watermark-free exports**, **`offers` `AggregateOffer` synced to `configs/generated-pricing.json`**, and **a distinct, objective product-entity `description` that does NOT copy-paste `WebPage.description`**!).
9. **Homepage Outcome Voice vs. `/guide` Operational Voice**:
   - Homepage `Key Features` focuses on deliverable results and creative value (sharing **1** closing CTA); `/guide` owns step-by-step imperative instructions and 5 flagship-aligned Prompt Examples (`<!-- capabilities: C... -->`).
10. **Focused CTAs (`?mode=` / `?case=`) & Product-Anchored `Final CTA`**:
    - Keep bare `-> /#tool` CTAs `≤ 6` on Homepage; bind `?mode=` on mode buttons and `?case=` on prompt-prefill buttons; re-anchor product name + core payoff in `Final CTA`.
    - **Every CTA label = action + object/result, 2–6 words, phrased like a person would say it** and specific to its module: `Turn a Photo Into a Video`, `Animate Your First Frame`, `Compare Credit Packs`. Standalone `Get Started`, `Try Now`, `Start`, `Submit`, `Learn More`, `Sign Up` are blocked by the validator.
    - **In-text internal links are required, not just buttons**: Homepage body sentences must link `[descriptive anchor](/guide)` and `[descriptive anchor](/pricing)`; `/guide` body must link back to `/` (or `/#tool`). Take anchor wording from Plan §5's anchor clusters; anchors describe the target page (`step-by-step <Model> guide`, `compare credit packs`), use natural keyword variants, and vary across mentions. `click here`, `here`, `learn more`, `read more` are blocked.
    - **Capability status & Spec Frequency Discipline**:
      - In **Pre-API Launch** mode (no restrictive backend API spec supplied upfront), highlight **all verified official core generation specs** prominently (e.g., for video models: max single-pass duration like `up to 30 seconds`, `Native 4K` + `720p / 1080p` output tiers, and all supported input modalities `text, image, video reference, and audio`). When explicit backend API limits ARE supplied, lock strictly to those API limits. Never sell `官方有但本站未接` items (such as developer REST APIs or separate `Flash` SKUs) as workspace features.
      - **Spec Frequency Cap**: Lead with high-value buyer specs (`30s`, `Native 4K`, `1080p/720p`, multimodal inputs); mention secondary constants like `24fps` **at most 1–3 times on a page** (in technical specs / capability context)—never repeat `24fps` mechanically across Hero, Showcase cards, Input Modes, and CTAs.
    - **Not the official site**: never call the site "official" or imply ownership of the model.
11. **Cross-Page Pricing Pair Integrity (`200/$9.90`, `650/$29.90`, `1,200/$49.90`)**:
    - Across `/`, `/guide`, and `/pricing`, bind `$9.90` ↔ `200`, `$29.90` ↔ `650`, `$49.90` ↔ `1,200` (`one-time payment`, `credits never expire`).
12. **Search-Visible H2 Architecture (Hard Gate — No Poetic or Rhetorical H2s)**:
    - Google reads `H2`s as the page's topic outline. Every Homepage `H2` must carry **the brand/model name OR a clear category/search-intent term** (`AI video`, `examples`, `key features`, `use cases`, `how to use`, `pricing`, `FAQ`, `vs`). Zero-keyword lines like *"Two shots, two ways to direct motion"* or *"What will you shoot first?"* are blocked by the validator.
    - **≥ 70% of Homepage `H2`s name the brand/model** (validator floor: 60%). Write them the way a searcher would phrase the topic, then make them read naturally:
      - Showcase → `<Brand> AI Video Examples: <concrete outcome>`
      - Key Features → `<Brand> Key Features` / `Key Features of the <Brand> AI Video Generator`
      - Use Cases → `<Brand> Use Cases for <audience>` (or `Who Is <Brand> For?`)
      - How to Use → `How to Use <Brand> in 3 Steps`
      - Pricing Preview → `<Brand> Pricing: One-Time Credit Packs`
      - FAQ → `<Brand> FAQ`
    - Put **one 10–25 word subtitle sentence directly under each `H2`** (before any `H3`). It sets up the module for readers and carries 1–2 secondary keywords naturally.
    - Keep creative voice in `H3`s and body copy, not in `H2`s. Showcase `H3`s should still name the technique or output (e.g. *"Text-to-Video: Rally Car Drift on a Clay Bend"*), not a mood line alone.
13. **Homepage Depth & Keyword-Family Distribution (Hard Gate)**:
    - Homepage visible copy must reach **≥ 1,000 words (target 1,200+)**. Earn the length with specifics — real settings, limits, inputs, and decisions a buyer cares about — never with filler or keyword repetition.
    - Before writing, assign each module its share of the keyword family from the Stage 2 plan: the head term, 4–8 secondary terms (features, modes, specs), and long-tail questions. Spread them across Hero, Key Features, Use Cases, How to Use, and FAQ instead of dumping everything into FAQ. Never force the full long head phrase (e.g. *"<Brand> AI Video Generator"*) into every paragraph; use the brand/model name and natural variants.
    - Use Cases items get 2–3 sentences each (`30–55` words), not one-line fragments. Homepage FAQ answers aim for `50–90` words with one concrete tip.
14. **Versioned Models: Honest `<Brand> vs <Previous Version>` Comparison (When Verified)**:
    - If the keyword carries a version number and the plan verifies the previous version's public specs, add a compact comparison (`What's New` or `<Brand> vs <Previous Version>`) as a short table or 3–5 bullets.
    - Never write a clean sweep: if the new version doesn't change an axis, say so (e.g. *"Both versions generate up to 30 seconds"*). Write `not published` for unverifiable specs. Skip the module entirely rather than guess.
15. **Intent Balance for Tool Keywords**:
    - For commercial/transactional tool keywords, informational modules (`What Is`, long explainers) stay under ~40% of Homepage copy. The page should feel like a product people can use right now, not an encyclopedia entry; deep how-to detail belongs on `/guide`.

---

## Step-by-Step Workflow

Locate the directory containing this `instructions.md` (`<module-dir>`).

### Step 1: Extract Verified Plan, Capability/Showcase Inventory & Pricing/Schema Context

```bash
node "<module-dir>/scripts/prepare-copy-context.mjs" \
  --project "<target-project>" \
  --output "<target-project>/.site-workspace/copy/copy-context.json"
```

Read `<slug>-serp-report.md`, `<slug>-website-plan.md`, `copy-context.json` (includes `platformFacts.watermarkFreeOutputs` and `pricingFacts.aggregateOffer`), [references/american-english-and-boundaries.md](./references/american-english-and-boundaries.md), and [references/three-page-copy-templates.md](./references/three-page-copy-templates.md).

### Step 2: Author Three-Page Drafts & Run Independent Subagent Review on Homepage Copy

1. **Homepage (`.site-workspace/copy/<slug>-home.md`)**: Treat the Chinese research/plan strictly as a fact & module inventory—**draft in cohesive, natural American English** (following `references/american-english-and-boundaries.md` §0, never translating Chinese outlines literally or filling `<...>` slots like a dry spec sheet) and run an internal **Self-Adversarial Critique Pass** before review. Lock unified model/brand spelling, highlight all verified official core specs (keeping secondary constants like `24fps` `<= 3` mentions), render `plannedHomeModules` in order with **brand-anchored `H2` + 10–25 word subtitle per module** (Pillar 12), reach **≥ 1,000 visible words (target 1,200+)** with the keyword family spread across modules (Pillar 13), author 3-step `How to Use` subheadings (`15–38` words each), write **8–12 authentic, non-padded buyer-perspective FAQs (`50–95` words each, minimum `40` words, covering specs/inputs, workflow tips, commercial use, watermark-free exports, one-time credits, and access/privacy)**, and complete the full entity-linked `@graph` JSON-LD.
2. **Mandatory Subagent Review of Homepage Copy (`.site-workspace/copy/<slug>-copy-review.md`)**:
   - **Immediately after drafting `<slug>-home.md`**, launch a **separate read-only reviewer subagent** (fresh context) to audit **Homepage copy (`<slug>-home.md`) ONLY** against `.site-workspace/research/official-source.json` (when present), `.site-workspace/research/serper-evidence.json`, and [references/homepage-copy-review-rubric.md](./references/homepage-copy-review-rubric.md).
   - Save the subagent's report verbatim to `.site-workspace/copy/<slug>-copy-review.md` (containing the Official Core Spec Parity Table, graded `BLOCKER` / `MAJOR` / `MINOR` findings, and `总分: <N>/100`).
   - Revise `<slug>-home.md` to fix **every** `BLOCKER`, `MAJOR`, and any `❌` / `⚠️` / `🔁` item in the Official Core Spec Parity Table, then record each fix as `FIXED` under `## 4. 主 Agent 修复回执` in `<slug>-copy-review.md`.
3. **User Guide (`.site-workspace/copy/<slug>-guide.md`)**: Structure as the **6-Chapter Product Manual** (for the Left Sticky Index Navigation UI): **5 Quick Start steps**, **Multimodal Input Modes** (covering all supported inputs such as text, image/keyframes, video reference, and audio/dialogue), **Resolution / Duration / Aspect-Ratio Markdown Reference Table**, **Prompt Formula + Weak vs. Strong Prompt Comparison Table**, **5 Prompt Examples** covering all `guideMustCoverCapabilityIds`, **≥ 5 Troubleshooting fixes**, **≥ 8 warm FAQs**, and entity-linked `TechArticle` JSON-LD.
4. **Pricing Copy Replacement (`.site-workspace/copy/<slug>-pricing.md`)**: Protect `configs/generated-pricing.json` 3-tier cards & checkout 100%; author TDK, `H1` + `Subtitle`, `PricingFAQ` slots, **5 warm billing FAQs**, and entity-linked `WebPage` JSON-LD.

### Step 3: Validate Copy & Homepage Review Gate

```bash
node "<module-dir>/scripts/validate-copy-docs.mjs" --project "<target-project>" --sync --require-review
```

Fix every `ERROR` (and review any editorial `WARN` notes) until `[PASS]`, then update `site-state.json` (`--stage copywriting --status completed`).

---

## References

- Warm FAQ craftsmanship, 3-step structure, canonical naming, complete JSON-LD & commercial rules: [references/american-english-and-boundaries.md](./references/american-english-and-boundaries.md)
- Plan-synced Homepage, 6-Chapter Guide Manual & Pricing templates: [references/three-page-copy-templates.md](./references/three-page-copy-templates.md)
- Independent Homepage Copy Audit rubric & `<slug>-copy-review.md` contract: [references/homepage-copy-review-rubric.md](./references/homepage-copy-review-rubric.md)
