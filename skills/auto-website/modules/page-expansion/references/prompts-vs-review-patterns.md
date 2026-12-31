# Expansion Page Patterns: 8-Module Prompts, Wide VS Comparison & Hands-On Review

Read this reference when implementing Archetype B expansion pages so every route maintains high editorial craft, zero internal leakage, and verified DOM/UX hooks.

---

## 1. Video Prompt Playbook — 8-Module Standard (`/prompts`)

Desktop (`≥ 1024px`) uses a two-column layout with a sticky left-hand index (`data-toc-sidebar`, `lg:sticky lg:top-24 lg:self-start`, numbered `01`–`08`, active scroll-spy via `requestAnimationFrame` + click-lock) and right `min-w-0` editorial stream. Mobile (`< 1024px`) uses a sticky collapsible `<details data-toc-mobile>` bar.

| # | Module (English H2 Direction) | Required Deliverables |
| :--- | :--- | :--- |
| **01** | **Hero & Quick Starter** | H1 targeting `<Model> Prompt Guide`, concise subtitle, dual CTAs (**Jump to Prompt Library** + **Open Generator**), and a 1-line copyable starter skeleton. |
| **02** | **Prompt Architecture: Basic vs. Pro Formula** | Basic 3-part formula (`Subject + Scene + Action`) vs. Pro 7-part director formula (`Style Anchor + Opening Camera + Spatial Reference + Paced Action & Physics + Practical Light & Material + Closing Micro-Motion + Audio/Negative Boundary`), plus **1 full segmented breakdown table**. |
| **03** | **Input, Mode & Reference Binding Rules** | Structured table tailored strictly to the model's real supported modes (text, first/last frame, multi-reference, edit, extend, native audio): state what to keep, what to change, and what to omit. |
| **04** | **Categorized Prompt Library (12–20 Examples)** | **12–20 copyable English prompts** across 5–6 practical categories (Camera & Lens, Lighting & Texture, Character Acting, Physics & Action, Stylized, Native Audio if supported). SSR renders all cards; client tabs filter cleanly. Each card requires `data-prompt-case`, `<pre><code>`, `data-copy-prompt`, `Try it` (`/?case=...#tool`), technical breakdown, and playable exclusive video/poster where featured. |
| **05** | **Basic vs. Pro Prompt Upgrade** | **2–3 side-by-side transformations** of the same scene showing flat Basic phrasing vs. upgraded Pro phrasing + **What Changed** (3 specific fixes). |
| **06** | **Negative Constraints & Consistency Guardrails** | Copyable table of exclusions (no subtitles, no watermark, no BGM, single uncut take) and spatial/prop/ending consistency locks. |
| **07** | **Visual Troubleshooting & Prompt-Fix Matrix** | **8–10 real failure modes** (`Symptom | Likely Prompt Cause | Exact Prompt Fix`) covering flat plastic lighting, weightless motion, exaggerated expressions, style drift, overly smooth stop-motion, prop morphing, spatial orientation flips, frozen endings, audio/lip-sync drift, and reference background bleed. |
| **08** | **FAQ & Final CTA** | **`≥ 8` visible HTML Q&As** (direct first-sentence answers, no `FAQPage` JSON-LD) + closing CTA to `/#tool`. |

---

## 2. Wide-Format VS Comparison Page (`/vs/<model>-vs-<competitor>`)

### Two-Stage Human-AI Collaboration
- **Stage 1 (Plan + Shared Inputs + Prompt Pack + Preview)**: Generate shared reference stills/first frames, write fair syntax-adapted prompts for both models, and build the clean wide-format comparison page. If only first-party clips are embedded, disclose that evidence boundary explicitly and never fabricate cross-model visual superiority.
- **Stage 2 (Ingest Paired Local Videos → Archive & Close)**: When the operator supplies local paired videos from both models, archive them under `public/media/p1/comparisons/<slug>/`, extract posters/metadata, update frame-level observations and `Quick Verdict`, and verify synced playback.

### Layout & Interaction Rules
- **Wide Container (`1200–1280px`)**: Do NOT squeeze paired videos with a 300px sidebar. Use a lightweight **sticky top section anchor nav** (`data-section-nav`) that scrolls horizontally on mobile.
- **Reading Order**: Hero (H1 + single-sentence positioning + CTA for our model only) → **Quick Verdict** (1-line summary + two-column `Choose X if… / Choose Y if…`) → **Spec & Capability Matrix** (horizontal-scroll container with sticky first column) → **Head-to-Head Scenarios** (shared starting inputs + paired video cards with **Synchronized Play/Pause/Restart** and **Audio Single-Track Mutual Exclusion** + `Pass check` + collapsible copyable Prompt + CTA for our model only) → **Real Task Credit & Cost Breakdown** → **Workflow Fit** → **`≥ 8` Visible HTML FAQs** → Closing CTA.
- **Zero Internal Copy Leakage**: Never render `Model A`, `Model B`, `case-01`, `TBD`, `Pending`, `Sample pending`, `(VERIFIED)`, `public/media/...`, or disabled/external competitor buttons.

---

## 3. Single-Model Hands-On Review Page (`/review`)

- **Editorial Tone**: Structured long-form review (not a generic marketing card wall). Uses desktop sticky left-hand TOC (`data-toc-sidebar`, `01`–`08`) + mobile collapsible `<details data-toc-mobile>`.
- **Decision-First Skeleton**:
  1. Title, lead summary, real updated date.
  2. **Quick Verdict**: Best For, Skip If, Biggest Strengths, Real Limitations.
  3. **Test Method & Evidence Scope**: Distinguish verified specs, live studio capabilities, and clip audits (never call unaudited clips controlled benchmarks).
  4. **Timestamped Clip Audits**: 3+ exclusive playable clips with exact timestamp notes (`0–3s`, `3–7s`, `7–10s`), `Pass check`, and prompt/settings details.
  5. **Core Capabilities & Workflow Reality**: Where the model reliably delivers vs. where prompt discipline is required.
  6. **Candid Limitations & Failure Boundaries**: Honest disclosure of native resolution/duration caps, edge-case artifacts, and when another workflow fits better.
  7. **Real Task Cost & Credit Value**: Grounded in `configs/generated-pricing.json` pack pricing and realistic draft + retry workflows.
  8. **Final Recommendation & `≥ 8` Visible HTML FAQs**: Additive Q&As + links to `/prompts`, `/vs/...`, `/guide`, and `/#tool`.
- **Schema Rule**: Emit `Article` + `BreadcrumbList` only — never fabricate star ratings or `AggregateRating`.
