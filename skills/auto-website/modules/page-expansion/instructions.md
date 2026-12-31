# On-Demand Page Expansion Module (3 → 5–8 High-Indexation Pages)

Expand an existing 3-page SaaS site (`/`, `/guide`, `/pricing`) into **5–8 high-information-gain public pages** when the operator explicitly requests post-launch expansion (new site builds still launch with the standard 3-page baseline).

## 1. Guardrails & Scope Boundaries

- **On-Demand Only**: Trigger only when the user explicitly asks to expand an existing or live site.
- **Protected Business Surfaces**: Never break authentication buttons, checkout/payment routes, `configs/generated-pricing.json` package contracts, Footer Legal routes (`/terms`, `/privacy`, `/refund`), or Header ↔ Footer navigation parity.
- **Zero Media Reuse & Source-Matched Pairing**: Every expansion page and showcase slot must use exclusively generated media under `public/media/p1/` or `public/media/expansion/` (zero reuse of V1 homepage/guide assets). Any video card displaying starting reference stills (`REFS`) must pair the video with its genuine originating source image(s); pure text-to-video clips must be labeled honestly as `Text to Video` without fake `REFS`.
- **Evidence-First Claims**: Every spec, limit, credit cost, and workflow claim must trace to verified first-party documentation, real test clips, or `configs/generated-pricing.json`.

---

## 2. Page Selection: Doorway Blacklist vs. 5 Golden Expansion Slots

### 2.1 Strictly Blacklisted Doorway Pages
- **Never split default homepage tabs into standalone pages** (`/text-to-video`, `/image-to-video`, `/text-to-image`, `/image-to-image`, or brand-prefixed synonyms). Homepage `/` already owns baseline generation; splitting tabs creates thin doorway overlap and triggers *"Crawled - currently not indexed"*.
- **Only exception**: Real 28–90 day GSC query data proves high independent impressions that `/` fails to capture, AND the operator explicitly approves `gscVerifiedOverride: true`.

### 2.2 Golden Replacement Roster (Pick 2–5 Pages)
1. **Categorized Prompt & Camera/Style Playbook (`/<model>-prompts` or `/prompts`, Archetype B)**
   - Targets `<model> prompts`, `camera movement prompts`, `best <model> prompt examples`.
   - Implements the **8-Module Video Prompt Guide** (see `references/prompts-vs-review-patterns.md`): Hero + Quick Starter, Basic vs. Pro Formula + breakdown, Input/Mode Binding Rules, **12–20 categorized copyable English prompts** (`data-prompt-case` + `<pre><code>` + `data-copy-prompt` + `Try it` into `/#tool`), Basic vs. Pro Upgrades, Negative Constraints Cheat Sheet, 8–10 Visual Troubleshooting Matrix, and `≥ 8` visible HTML FAQs.
2. **Single-Model Hands-On Review (`/<model>-review` or `/review`, Archetype B)**
   - Targets `<model> review`, `is <model> worth it`, `<model> quality and limits`.
   - Editorial long-form review with Quick Verdict (Best For / Skip If / Strengths / Real Limits), Test Method & Evidence Scope, timestamped clip audits, candid failure boundaries, real task credit budget table, and `≥ 8` FAQs.
3. **Head-to-Head Competitor Comparison (`/vs/<model>-vs-<competitor>`, 1–2 pages, Archetype B)**
   - Targets bottom-of-funnel buyer queries (`A vs B`).
   - Wide-format (`1200–1280px`) layout with top sticky section nav, Quick Verdict, verified spec & task-cost table, paired scenario showcases (synchronized play/pause/restart + audio single-track mutual exclusion), `Pass check` per clip, honest evidence boundary, and `≥ 8` FAQs.
4. **Generational Upgrade Diff (`/vs/<model-new>-vs-<model-prev>` or `/whats-new`, Archetype B)**
   - Targets version upgrade queries (`what's new`, `v2.5 vs v2.0`), detailing verified spec, workflow, edit/extension, and commercial access differences.
5. **Optional Flex Slot (Specialized Sub-Tool Archetype A OR Vertical Commercial Playbook)**
   - Only when the model has a genuinely distinct signature feature beyond basic text/image generation (e.g., `/lip-sync`, `/video-extend`, `/character-consistency`) or a high-LTV deliverable workflow (e.g., `/ai-product-video-ads`, `/<competitor>-alternatives`).

---

## 3. Five-Step Execution Loop

1. **Keyword Matrix & Competitor Word-Count Benchmark**
   - Query US-EN Serper Top-10, PAA, and Related Searches (plus GSC data if live).
   - Estimate `competitorAvgWords` across accessible Top-3 editorial/comparison pages for each Archetype B candidate.
   - Present the proposed 2–5 page matrix (`route | primaryKeyword | archetype | competitorAvgWords | targetWords | navTier | uniqueInformationGain`) for operator confirmation.
2. **Freeze Plan**
   - Save approved entries in `<target-project>/.site-workspace/expansion-pages.json`:
     `{"slug": "<slug>", "pages": [{"route", "primaryKeyword", "archetype", "competitorAvgWords", "supportingKeywords", "status"}]}`.
3. **Exclusive Media Production & Competitor-Beating Page Implementation**
   - **Archetype B Word Count (excl. `#tool`, nav & `<footer>`)**: **Hard floor `≥ 2,000` words, ceiling `3,500` words**, targeting `max(2000, min(3000, round(competitorAvgWords * 1.15)))` with natural **`1.9%–3.8%`** primary keyword density.
   - **Archetype A Word Count**: **`1,000–1,800` words** focused strictly on specialized inputs, `?case=` presets, and vertical use cases.
   - **Editorial E-E-A-T v2 Standard (Zero AI-Slop & Zero Internal Leakage)**:
     - Open with a concrete production scenario + immediate *"Start with A when… / Start with B when…"* routing sentence.
     - Attach a verifiable `Pass check` to every showcased clip (what frame, motion, label, or audio cue to inspect).
     - Include a **Real Task Credit Budget Table** grounded in `configs/generated-pricing.json` (never invent per-second rates if unpublished; use transparent pack math or apples-to-apples checklists).
     - Strictly forbid AI-slop (`delve`, `elevate`, `seamless`, `unlock`, `unleash`, `revolutionary`, `game-changer`, `effortless`, `supercharge`, `breathtaking`, `jaw-dropping`) and internal leakage (`Model A`, `Model B`, `TBD`, `Pending`, `Sample pending`, `public/media/...`, fake competitor buttons).
   - **Commercial Site Schema Guardrail**:
     - Archetype B emits **only** `Article` + `BreadcrumbList` JSON-LD.
     - Archetype A emits `["SoftwareApplication", "WebApplication"]` + `BreadcrumbList`.
     - **Strictly forbid** `FAQPage`, `HowTo`, `Offer`, or unverified `Review`/`AggregateRating` JSON-LD on commercial sites. Keep `≥ 8` FAQs as clean visible semantic HTML (`<section id="faq">`).
4. **Navigation Reorganization & Bidirectional Internal Linking**
   - Remove homepage `#anchor` links from top nav and Footer so every slot points to a real page or dropdown.
   - Standard 5–8 page top nav:
     - `Home (or Studio) | Prompts | Guide | Resources ▾ (Review / VS Competitor / Version Diff) | Pricing`
     - With 1 signature sub-tool: `Home | <Signature Feature> | Prompts | Guide | Resources ▾ | Pricing`
   - Mirror Header links 1:1 in Footer (`Workspace & Docs` + `Resources` + protected `Legal`), and add contextual cross-links from `/` and `/guide` to every expansion page.
5. **Metadata Sync & Quantitative Audit**
   - Register routes in `src/config/page-policies.json` (`prerender: true`, `index: true`, `sitemap: "manifest"`, `llms: true`), `website-config.js` (`pageTdk`), and `src/lib/site-structured-data.mjs`.
   - Run `content-metadata.mjs` and the expansion audit script:
     ```bash
     node "<skill-dir>/modules/page-expansion/scripts/audit-expansion-pages.mjs" \
       --project "<target-project>" \
       [--url "http://localhost:3000"]
     ```
   - Never run a production deployment until the operator explicitly sends **`部署代码`**.
