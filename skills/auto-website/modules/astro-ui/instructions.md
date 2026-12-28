# Astro UI Builder — Open-Ended Art Direction & Full-Fidelity Interactive Implementation

Transform locked Stage 3 English copy documents (`.site-workspace/copy/<slug>-{home,guide,pricing}.md`) into an original, high-craft Astro SaaS product experience **without fixed widget menus, single-width container monotony, media reuse shortcuts, or broken generator mocks**.

Locate the directory containing this `instructions.md` (`<module-dir>`) and run bundled scripts from `<module-dir>/scripts/`.

---

## Core Design & Interactive Fidelity Laws

1. **Zero Media Reuse Across Pages, Sections, or CSS Backdrops**:
   - **Every visual slot on the site must render its own uniquely generated asset.** Never reuse Hero preview clips in `Showcase`, never reuse `Showcase` clips in `Key Features` or `Final CTA` CSS `url(...)`, and never reuse Homepage assets in `/guide` `5 Prompt Examples`.
2. **Modern SaaS Standalone Product Aesthetic (Zero Magazine / Newspaper Styles) & Multi-Width Spatial Rhythm**:
   - **Strictly Ban Print-Magazine / Editorial-Newspaper Styling**: Never choose serif newspaper headings (`Playfair Display`, `Cormorant`, `Libre Bodoni`, `Newsreader`, `EB Garamond`), zero-radius `4px` broadsheet rules, or zine/brutalist poster layouts for standalone SaaS websites. Keep typography crisp, modern sans-serif (`Space Grotesk`, `Plus Jakarta Sans`, `Outfit`, `DM Sans`, `Inter`) with polished SaaS surfaces, refined radii, and high-trust product hierarchy.
   - **Genuine Multi-Width Rhythm**: Never lock all `<section>` blocks to one uniform container width. Combine **at least 2–3 distinct spatial width spans** across Homepage, and weave in `>= 1` edge-complete alpha-transparent decorative cutout layer (`decorative-cutout`).
   - **`/guide` Left Sticky Index Navigation Layout (Mandatory)**: Build `/guide` as a structured **Desktop Dual-Column Product Manual** (`Left Sticky Index Sidebar` `220px–260px` listing all chapters & 5 prompt examples with `#section` anchor links and scroll-spy active highlighting + `Right Structured Documentation Column` with Markdown parameter/comparison tables, interactive playable examples, troubleshooting, and FAQ; plus a collapsible `"On this page"` jump-nav bar on mobile `< 1024px`). Never style `/guide` as a TOC-less marketing card stack.
3. **Mandatory Per-Module Media Realization**:
   - **Video Sites (`Showcase`, `Key Features`, `/guide` `5 Prompt Examples`)**: Render real playable `<video>` elements with audible tracks (never degrade video showcases or `/guide` examples into static `<img>`-only cards, never show `SILENT PREVIEW` badges, and **strictly ban any `Sample Preview`, `Sample Output`, `Sample Clip`, `Demo Preview`, `Demo Video`, `Mock Preview`, or `Simulated Output` labels anywhere on the site**—label badges directly with the real shot capability or spec such as `Spoken Dialogue & Rain Foley` or `Generated Output · Native 4K`!).
   - **`Key Features` (1:1 per `H3` Item)**: Every single `Key Features` item MUST present its own dedicated media matching that exact capability's meaning (video on video sites; high-res image OR motion-explanation video on image sites so visitors immediately see how the feature works). Whenever a feature describes transforming starting input(s) (e.g., image-to-video, multi-reference fusion, first/last frame, editing), display its **starting material(s) alongside the resulting output**.
   - **`How to Use` (3 Hybrid SaaS Workflow UI + Media Step Cards)**: Never slap 3 bare `<img>` stills or bizarre physical-object metaphors above the step titles! Wrap the **3 dedicated generated scene progression images** (`Step 1`, `Step 2`, `Step 3`) inside **crisp coded HTML/CSS/SVG SaaS Workflow UI frames** (`data-howto-step="1|2|3"`) that visually mirror the exact controls named in each step's copy (Step 1: real legible input-mode tabs + prompt snippet + reference asset slot; Step 2: real legible resolution/duration/aspect-ratio parameter pills + ordered beat indicators; Step 3: browser preview player scrubber + vector synced-audio waveform + clean `Watermark-Free MP4` export badge).
   - **`/guide` `5 Prompt Examples`**: Every example renders its own dedicated Starting Material visual (when applicable), prompt with Copy button, `Try it` button, and its own dedicated playable/viewable final output!
4. **Unified Pure-Icon Video Controls, Full `Try it` Asset+Prompt Form Prefill & Studio Progress Panel**:
   - **Unified Pure-Icon Play/Audio Buttons**: Across Hero, `Showcase`, `Key Features`, and `/guide`, all video play/pause and mute/unmute controls must use **clean, consistent pure vector Icon buttons** (no text-cluttered play pills, no emoji).
   - **Any `Try it` Loads BOTH Starting Assets AND Prompt/Settings into `#tool` Form**: Clicking `Try it` anywhere on `/` or `/guide` smoothly scrolls to `#tool` and populates the form's **prompt, mode, aspect ratio/duration, AND loads the example's actual starting reference image(s)/media directly into the form upload slots** (hydrating visible thumbnails + submittable `File` / preset reference objects so clicking Generate works immediately without asking the user to upload a file first!).
   - **Preserve Real Backend Generation + Studio-Grade Progress Bar & Loading State**:
     - Keep real `api` (`@/lib/api`), `useUser`, `openSignIn` / `useAuthModal`, and `InsufficientCreditsModal` wired in `components/generator-common/generator.tsx`—**never** replace generation with a fake `Save brief` / `.json` file download!
     - Because each Astro island has its own isolated React context root, wrap the exported `<Generator />` tree in `<AppProviders><UpgradeModalProvider>...</UpgradeModalProvider></AppProviders>` (without `driveUserState`, which belongs solely to `HeaderControls.tsx`) whenever `useToast()` or `useUpgradeModal()` is called inside `generator.tsx`.
     - **Template Generator Endpoints Are Sample Scaffolding Only (NEVER Pause to Ask for API Docs)**: The default model submit/poll routes inside the bundled template (`lib/api.ts`, `components/generator-common/*`) are sample placeholders. Unless the user explicitly provides custom API documentation or `--api-endpoint`, **never stop or prompt the operator for model submit/query API specs or sample payloads**—keep the template's API client shell bound to `website-config.js` (`api.baseUrl` + `api.appId`) and continue uninterrupted through Phase A.
     - Clicking the Generate/Create button transitions the preview stage into a **refined, studio-grade loading & progress panel** (smooth eased progress bar with `role="progressbar"`, percentage readout, calm industrial stage micro-labels like `Preparing inputs` → `Rendering frames & audio` → `Finalizing master`, and subtle film-frame skeleton shimmer—strictly zero tacky AI sparkles ✨, rainbow neon rings, or robotic hype). In local `DEV` preview before backend DNS cutover, allow smooth preview progression so operators can verify the full loading/progress UX cleanly.
5. **Dual-Device Motion, Mobile Navigation & Brand Identity**:
   - **Desktop (`>= 1024px`, `no-preference`)**: Pre-viewport `IntersectionObserver` entrance choreography; off-screen videos pause automatically.
   - **Mobile (`< 768px`)**: Zero scroll-entrance animation; videos render lightweight `.webp` `poster` + pure Icon tap-to-play (`preload="none"`, zero mobile autoplay); `SiteHeader.astro` MUST provide accessible mobile navigation to `/guide` and `/pricing` (never hide `/guide` & `/pricing` behind `hidden lg:flex` with no mobile nav!).
   - **Clean Brand Short-Name + Generated Brand Logo, Google Favicons & `1200x630` Share Card**:
     - Use the concise brand short-name in header, footer copyright, and `Organization`, while keeping full primary SEO keywords in `<title>` and `<h1>`.
     - Render the site's generated brand logo (`/logo.webp` or `/logo.png`) in `SiteHeader.astro` and `Footer.tsx` (never leave the template's hardcoded `"F"` circle!), and run `configure-brand-share.py --project "<target-project>" --apply --verify` so `/favicon.ico`, `/favicon-32.ico`, `/favicon-48.ico`, `/favicon-96.ico`, `/apple-touch-icon.png`, `/icon-192.png`, `/icon-512.png`, `/site.webmanifest`, `Organization.logo`, `1200x630` `/share-img.png`, and all OpenGraph/Twitter share tags are 100% configured and verified.
6. **Mandatory Reuse of Bundled `components/ui/*` Component Library (Ban Raw Native Form Controls)**:
   - The bundled Astro template already ships a full Radix/shadcn UI library under `components/ui/` (`@/components/ui/select`, `input`, `textarea`, `button`, `label`, `switch`, `checkbox`, `dialog`, `sheet`, `popover`, `dropdown-menu`, `tooltip`, `progress`, `badge`, `card`, `skeleton`, `alert`, `toast`, etc.).
   - **Always compose interactive controls and form fields from `@/components/ui/*` instead of raw browser-native elements** (never use ugly raw `<select>` dropdowns, unstyled `<input>` / `<textarea>` / `<checkbox>`, or harsh default browser focus outlines). Customize visual styling via Tailwind classes / design tokens on top of `@/components/ui/*` so focus rings, dropdown popovers, hover states, and keyboard accessibility stay polished and consistent.

---

## Execution Workflow

1. **Extract Pure Copy Facts & Select Non-Repeating Style**:
   ```bash
   node "<module-dir>/scripts/extract-copy-payload.mjs" --project "<target-project>"
   node "<module-dir>/scripts/select-design-system.mjs" --project "<target-project>" --query "<2-5 style keywords>"
   ```
2. **Design Original Multi-Width Layout & Full Exclusive Media Plan**:
   - Author `<target-project>/.site-workspace/media/<slug>-media-plan.json` covering exclusive slots for Hero, every `Showcase` item, every `Key Features` `H3` item, all 3 `How to Use` step guides, all 5 `/guide` examples (starting + final assets), `>= 1` `decorative-cutout` layer, and `public/share-img.png`.
   - Read `../media-asset/instructions.md` and run the media module to validate, generate, inspect, cut out, and compress all assets.
3. **Implement `/`, `/guide`, `/pricing` & Generator Workspace**:
   - Read [references/editorial-and-technical-boundaries.md](./references/editorial-and-technical-boundaries.md).
   - Implement bespoke multi-width sections, custom `PricingSection.tsx` (preserving locked `$9.90/200`, `$29.90/650`, `$49.90/1,200`, `priceId`s, and `createCheckoutSession`), mobile header navigation, full `Try it` asset+prompt prefill, and studio progress/loading state.
4. **Sync Metadata & Pass Strict Delivery Gate** *(Never run `astro build` / `npm run build` automatically)*:
   ```bash
   node "<target-project>/scripts/content-metadata.mjs"
   node "<module-dir>/scripts/validate-ui-delivery.mjs" --project "<target-project>"
   node "<skill-dir>/scripts/site-state.mjs" update-stage --project "<target-project>" --stage ui_development --status completed
   ```

---

## References

- SEO spine vs. visual freedom, generator `Try it` asset prefill & studio progress contract, commercial pricing guardrails, and Astro template rules: [references/editorial-and-technical-boundaries.md](./references/editorial-and-technical-boundaries.md)
