# Astro UI Builder — Open-Ended Art Direction & Full-Fidelity Interactive Implementation

Transform locked Stage 3 English copy documents (`.site-workspace/copy/<slug>-{home,guide,pricing}.md`) into an original, high-craft Astro SaaS product experience **without fixed widget menus, single-width container monotony, media reuse shortcuts, or broken generator mocks**.

Locate the directory containing this `instructions.md` (`<module-dir>`) and run bundled scripts from `<module-dir>/scripts/`.

---

## Core Design & Interactive Fidelity Laws

1. **Zero Media Reuse Across Pages, Sections, or CSS Backdrops**:
   - **Every visual slot on the site must render its own uniquely generated asset.** Never reuse Hero preview clips in `Showcase`, never reuse `Showcase` clips in `Key Features` or `Final CTA` CSS `url(...)`, and never reuse Homepage assets in `/guide` `5 Prompt Examples`.
2. **Modern SaaS Standalone Product Aesthetic, `ui-ux-pro-max` Design Leadership & Layout-First Rhythm**:
   - **Prioritize `ui-ux-pro-max` Companion Skill (Do NOT Replace It)**: Whenever `ui-ux-pro-max` is installed on the host, invoke it FIRST to author `design-system/<slug>/MASTER.md` and `design-system/<slug>/pages/<page>.md`—letting it lead visual hierarchy, surface craft, component styling (including turning plain spec tables like `Technical Specs` into refined Bento/parameter cards), and micro-interactions. Use `select-design-system.mjs` as the cross-site anti-homogenization ledger (and fallback when `ui-ux-pro-max` is absent).
   - **Strictly Ban Print-Magazine / Editorial-Newspaper Styling**: Never choose serif newspaper headings (`Playfair Display`, `Cormorant`, `Libre Bodoni`, `Newsreader`, `EB Garamond`), zero-radius `4px` broadsheet rules, or zine/brutalist poster layouts for standalone SaaS websites. Keep typography crisp, modern sans-serif (`Space Grotesk`, `Plus Jakarta Sans`, `Outfit`, `DM Sans`, `Inter`) with polished SaaS surfaces, refined radii, and high-trust product hierarchy.
   - **Open-Ended Layouts + Layout-First Aspect Ratio & Visual Balance (Never Default Everything to Uniform 3×2 Grids)**: Choose the layout that best fits each module's content—**Bento asymmetric grids, alternating split rows, interactive feature-tab stages, staggered galleries, or uniform grids**—and decide each slot's layout proportions *before* choosing image `aspect_ratio` values. Give multi-input / before-after / multi-reference features generous wide stages (e.g., Bento `col-span-2`, alternating split row, or tabbed stage) so reference + output visuals never shrink into tiny postage stamps with large blank voids beneath them. Any transparent-PNG feature showcase must display a genuinely alpha-transparent asset (never a solid white square pasted over a fake checkerboard).
   - **Genuine Multi-Width Rhythm**: Never lock all `<section>` blocks to one uniform container width. Combine **at least 2–3 distinct spatial width spans** across Homepage, and weave in `>= 1` edge-complete alpha-transparent decorative cutout layer (`decorative-cutout`).
   - **`/guide` Left Sticky Index Navigation Layout (Mandatory)**: Build `/guide` as a structured **Desktop Dual-Column Product Manual** (`Left Sticky Index Sidebar` `220px–260px` listing all chapters & 5 prompt examples with `#section` anchor links and scroll-spy active highlighting + `Right Structured Documentation Column` with Markdown parameter/comparison tables, interactive playable examples, troubleshooting, and FAQ; plus a collapsible `"On this page"` jump-nav bar on mobile `< 1024px`). Never style `/guide` as a TOC-less marketing card stack.
3. **Mandatory Per-Module Media Realization**:
   - **Video Sites (`Showcase`, `Key Features`, `/guide` `5 Prompt Examples`)**: Render real playable `<video>` elements with audible tracks (never degrade video showcases or `/guide` examples into static `<img>`-only cards, never show `SILENT PREVIEW` badges, and **strictly ban any `Sample Preview`, `Sample Output`, `Sample Clip`, `Demo Preview`, `Demo Video`, `Mock Preview`, or `Simulated Output` labels anywhere on the site**—label badges directly with the real shot capability or spec such as `Spoken Dialogue & Rain Foley` or `Generated Output · Native 4K`!).
   - **`Key Features` (1:1 per `H3` Item)**: Every single `Key Features` item MUST present its own dedicated media matching that exact capability's meaning (video on video sites; high-res image OR motion-explanation video on image sites so visitors immediately see how the feature works). Whenever a feature describes transforming starting input(s) (e.g., image-to-video, multi-reference fusion, first/last frame, editing), display its **starting material(s) alongside the resulting output**.
   - **`How to Use` (3 UI-First SaaS Workflow Diagram Cards — NEVER 3 Bare Full-Bleed Photos!)**: Never render 3 full-bleed `<img>` photos of the same object (e.g. 3 teapots) with only a tiny header label on top! Each step (`data-howto-step="1|2|3"`) must render a dedicated light/clean UI diagram stage (`data-howto-visual="1|2|3"`) where **crisp coded HTML/CSS/SVG product UI is the centerpiece** and the generated image asset is embedded as a compact, contextual thumbnail inside the UI:
     - **Step 1 (`data-howto-visual="1"`)**: Centered white Prompt card (`Prompt` label + bordered input box with readable prompt text & cursor `|` + optional mode pills) paired right beside the compact Step 1 reference/subject thumbnail `<img>`.
     - **Step 2 (`data-howto-visual="2"`)**: Centered white Settings card with the compact Step 2 subject thumbnail `<img>` at top, proportional visual selector boxes (`1:1` / `3:4` / `16:9` or `1K`/`2K`/`4K`/duration chips matching Step 2 copy, one highlighted active), and a primary `Generate` button with a crisp SVG pointer cursor.
     - **Step 3 (`data-howto-visual="3"`)**: Centered horizontal export flow showing the finished Step 3 result thumbnail `<img>` on the left → primary `Download` button + SVG arrow `→` in the middle → crisp SVG folder/file-save graphic on the right holding the saved preview.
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
   - **Desktop (`>= 1024px`, `no-preference`)**: Wire real, visible pre-viewport `IntersectionObserver` entrance choreography (`data-reveal` attached to at least 3 major Homepage sections/modules, backed by real `[data-reveal]` initial `opacity: 0` + `transform` offset and smooth `transition` CSS + card/button hover micro-interactions); off-screen videos pause automatically. Never ship a dead `IntersectionObserver` snippet with zero visible motion on the page.
   - **Mobile (`< 768px`)**: Zero scroll-entrance animation; videos render lightweight `.webp` `poster` + pure Icon tap-to-play (`preload="none"`, zero mobile autoplay); `SiteHeader.astro` MUST provide accessible mobile navigation to `/guide` and `/pricing` (never hide `/guide` & `/pricing` behind `hidden lg:flex` with no mobile nav!).
   - **Clean Brand Short-Name + Generated Brand Logo, Google Favicons & `1200x630` Share Card**:
     - Use the concise brand short-name in header, footer copyright, and `Organization`, while keeping full primary SEO keywords in `<title>` and `<h1>`.
     - Render the site's generated brand logo (`/logo.webp` or `/logo.png`) in `SiteHeader.astro` and `Footer.tsx` (never leave the template's hardcoded `"F"` circle!), and run `configure-brand-share.py --project "<target-project>" --apply --verify` so `/favicon.ico`, `/favicon-32.ico`, `/favicon-48.ico`, `/favicon-96.ico`, `/apple-touch-icon.png`, `/icon-192.png`, `/icon-512.png`, `/site.webmanifest`, `Organization.logo`, `1200x630` `/share-img.png`, and all OpenGraph/Twitter share tags are 100% configured and verified.
6. **Mandatory Reuse of Bundled `components/ui/*` Component Library (Ban Raw Native Form Controls)**:
   - The bundled Astro template already ships a full Radix/shadcn UI library under `components/ui/` (`@/components/ui/select`, `input`, `textarea`, `button`, `label`, `switch`, `checkbox`, `dialog`, `sheet`, `popover`, `dropdown-menu`, `tooltip`, `progress`, `badge`, `card`, `skeleton`, `alert`, `toast`, etc.).
   - **Always compose interactive controls and form fields from `@/components/ui/*` instead of raw browser-native elements** (never use ugly raw `<select>` dropdowns, unstyled `<input>` / `<textarea>` / `<checkbox>`, or harsh default browser focus outlines). Customize visual styling via Tailwind classes / design tokens on top of `@/components/ui/*` so focus rings, dropdown popovers, hover states, and keyboard accessibility stay polished and consistent.
7. **Expansion-Page GA4 Business Event Tracking Rule**:
   - Whenever adding a new expansion page or component with a generator/task submission form, checkout button, or share action on a site that already has `lib/tracking/analytics.ts` (or before deploying), immediately wire the matching SiteScope v1.1 helpers (`trackGenerateClick` + `trackGenerateSubmitFailed`, `trackPaymentClick` + `trackPaymentStart`, `trackShareStart`), register any new `/api/task/*` or `/api/pay/*` submit endpoint in `TRACKED_SUBMIT_URLS` + `withTrackingHeaders`, and verify zero omissions with `node "<skill-dir>/modules/site-deployer/scripts/ga4-tracking.mjs" audit --project "<target-project>"`. Never manually fire `session_start`, `page_view`, `trial`, `use`, or `download_start`.

---

## Execution Workflow

1. **Extract Pure Copy Facts & Establish Design System (`ui-ux-pro-max` First + Anti-Homogenization Ledger)**:
   ```bash
   node "<module-dir>/scripts/extract-copy-payload.mjs" --project "<target-project>"
   node "<module-dir>/scripts/select-design-system.mjs" --project "<target-project>" --query "<2-5 style keywords>"
   ```
   - If the `ui-ux-pro-max` companion skill is installed, invoke it now to generate `design-system/<slug>/MASTER.md` and `design-system/<slug>/pages/*.md` (using the extracted copy facts and avoiding recently used palettes/styles from the ledger). Follow `MASTER.md` for visual hierarchy, module layout variety, surface elevation, and interactive motion.
2. **Design Original Multi-Width Layout (Layout-First) & Full Exclusive Media Plan**:
   - Plan each module's layout (Bento, alternating split rows, interactive tabs, staggered gallery, or grid) and exact media slot proportions FIRST, then author `<target-project>/.site-workspace/media/<slug>-media-plan.json` so every slot's `aspect_ratio` matches its real container cleanly (Hero, every `Showcase` item, every `Key Features` `H3` item, all 3 `How to Use` step thumbnails, all 5 `/guide` examples including starting + final assets, `>= 1` `decorative-cutout` layer, and `public/share-img.png`).
   - Read `../media-asset/instructions.md` and run the media module to validate, generate, inspect, cut out, and compress all assets.
3. **Implement `/`, `/guide`, `/pricing` & Generator Workspace**:
   - Read [references/editorial-and-technical-boundaries.md](./references/editorial-and-technical-boundaries.md).
   - Implement bespoke multi-width sections, custom `PricingSection.tsx` (preserving locked `$9.90/200`, `$29.90/650`, `$49.90/1,200`, `priceId`s, and `createCheckoutSession`), mobile header navigation, full `Try it` asset+prompt prefill, and studio progress/loading state.
4. **Sync Metadata, Pass Static & Rendered-UI Visual Gates** *(Never run `astro build` / `npm run build` automatically)*:
   ```bash
   node "<target-project>/scripts/content-metadata.mjs"
   node "<module-dir>/scripts/validate-ui-delivery.mjs" --project "<target-project>"
   node "<module-dir>/scripts/verify-rendered-ui.mjs" --project "<target-project>"
   ```
   - Inspect the generated `.site-workspace/ui-review/how-to-use.png`, `key-features.png`, and `home-full.png` screenshots directly to confirm clean visual balance (no postage-stamp multi-image cards, no white-box fake-checkerboard PNGs, and crystal-clear `How to Use` UI diagrams), fix any visual defect, then mark completion:
   ```bash
   node "<skill-dir>/scripts/site-state.mjs" update-stage --project "<target-project>" --stage ui_development --status completed
   ```

---

## References

- SEO spine vs. visual freedom, generator `Try it` asset prefill & studio progress contract, commercial pricing guardrails, and Astro template rules: [references/editorial-and-technical-boundaries.md](./references/editorial-and-technical-boundaries.md)
