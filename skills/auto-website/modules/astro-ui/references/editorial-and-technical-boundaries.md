# Editorial, Interactive Generator, Motion & Astro Template Boundaries

## 1. Exclusive Media & Per-Module Realization Rules

1. **Zero Media Reuse Across Sections, Pages, or CSS**:
   - Every `<video>`, `<img>`, and CSS `background-image: url(/media/...)` display slot must own its own dedicated asset file. Never share a video or its poster between first-screen `Hero` (`moduleId: "hero"`), second-module `#tool` Studio Workspace (`moduleId: "workspace"` when `heroToolPlacement === "second-module"`), `Showcase`, `Key Features`, `How to Use`, `Final CTA`, and `/guide`.
2. **Playable Audible Videos with Unified Pure-Icon Controls**:
   - On video sites, `Showcase`, `Key Features`, and `/guide` `5 Prompt Examples` must render real `<video>` elements with audible tracks (`poster` bound to their matching `.webp` first-frame cover).
   - All video play/pause and mute/unmute overlays across the entire site must share **one cohesive pure-icon visual language** (clean vector `<Play>` / `<Pause>` / `<Volume2>` / `<VolumeX>` SVG icons inside refined minimal buttons—never text-stuffed play buttons, never `SILENT PREVIEW` watermarks, and **never `Sample Preview` / `Sample Output` / `Demo Preview` / `Mock Preview` badges**).
3. **`Key Features` & `How to Use` Mandatory Visuals**:
   - **`Key Features`**: Render 1 dedicated visual demonstration per `H3` capability (video on video sites; high-res image or motion-explanation video on image sites). When a capability transforms starting material(s), render the paired starting asset(s) alongside the result.
   - **`How to Use`**: Render 3 **UI-first coded SaaS Workflow Diagram cards** (`data-howto-step="1|2|3"` + `data-howto-visual="1|2|3"`) where crisp HTML/CSS/SVG product UI is the visual hero on a clean light/tinted stage and each step's generated image is embedded as a focused thumbnail inside the UI—**never 3 full-bleed raw `<img>` photos with just an eyebrow badge on top, and never AI-painted garbled UI screenshots**:
     - **Step 1**: Centered white `Prompt` card with bordered readable prompt text + text cursor `|` (plus mode/model pills if in copy) right beside the compact Step 1 reference/source thumbnail `<img>`.
     - **Step 2**: Centered white Settings card with the compact Step 2 subject thumbnail `<img>` at top, proportional frame/parameter selector boxes (`1:1` / `3:4` / `16:9` or resolution/duration chips matching Step 2 copy, with one active), and a primary `Generate` button with an SVG pointer cursor.
     - **Step 3**: Centered horizontal export flow with the finished Step 3 output thumbnail `<img>` on the left → primary `Download` button + SVG arrow `→` in the middle → SVG folder/file-save icon on the right containing the saved preview.

---

## 2. Generator Workspace: `Try it` Asset Prefill + Studio-Grade Progress/Loading

1. **Preserve Real Backend Generation & Auth Hooks**:
   - `components/generator-common/generator.tsx` must retain `api` (`@/lib/api`), authentication checks (`useUser`, `openSignIn` / `useAuthModal`), and credit-upgrade modal flows.
   - **Strictly Forbidden**: Replacing generation with offline `.json` brief downloads (`Save brief`), `"generation isn't connected yet"` notices, or fake `"Local interaction preview / No video was submitted / no credits were used"` screens that bypass sign-in and `@/lib/api`.
2. **Universal `Try it` Prefills Assets + Prompt + Parameters**:
   - Every `Try it` action across Homepage (`Showcase`, `Key Features`) and `/guide` (`5 Prompt Examples`) navigates/scrolls smoothly to `#tool` (`/?case=<case-id>#tool` or custom event).
   - When `#tool` receives a case ID, it must populate:
     - The exact `prompt` text;
     - Matching `mode`, `aspectRatio`, `resolution`, and `duration`;
     - **The case's starting reference image(s)/media directly into the form upload area** (displaying the starting asset thumbnail(s) in the input dropzone and hydrating submittable `File` objects fetched from the local `/media/...` preset asset URL or preset reference state so the user can click Generate immediately without empty-upload errors).
3. **Studio-Grade Progress Bar & Loading Panel (Zero Tacky AI Clichés)**:
   - Clicking the Generate button switches the preview panel into a composed, industrial-grade rendering view:
     - Smooth eased horizontal progress bar (`role="progressbar"`, `aria-valuemin={0}`, `aria-valuemax={100}`, `aria-valuenow={progress}`) with crisp numeric percentage (`0%`–`100%`) and calm stage indicators (`01 Preparing source` → `02 Synthesizing frames & audio` → `03 Mastering export`);
     - Subtle matte frame shimmer / film-gate pulse—**zero** tacky emoji sparkles (`✨`, `🪄`, `🚀`), zero spinning rainbow neon rings.
4. **Use Bundled `components/ui/*` Primitives (No Raw Native Form Elements)**:
   - Whenever building generator forms, dropdowns, toggles, modals, drawers, tooltips, or progress bars, import from `@/components/ui/*` (`select.tsx`, `input.tsx`, `textarea.tsx`, `button.tsx`, `label.tsx`, `switch.tsx`, `checkbox.tsx`, `dialog.tsx`, `sheet.tsx`, `popover.tsx`, `dropdown-menu.tsx`, `tooltip.tsx`, `progress.tsx`, `badge.tsx`, `card.tsx`, `skeleton.tsx`, `alert.tsx`, `toast.tsx`).
   - **Forbidden**: Raw native `<select>` dropdowns or unstyled native form controls with ugly default browser focus/popup styling in `components/generator-common/` or `src/components/`. Style `@/components/ui/*` wrappers cleanly with the site's design tokens.

---

## 3. Modern SaaS Aesthetic, Multi-Width Spatial Rhythm, `/guide` Left Sticky TOC & Brand/Share Python Gate

1. **Zero Magazine / Print Editorial Styling**:
   - Standalone SaaS product sites must look and feel like high-trust modern web software—never print magazines, broadsheet newspapers, or brutalist zines. Ban serif display fonts (`Playfair Display`, `Cormorant`, `Libre Bodoni`, `Newsreader`, `EB Garamond`) and raw `0px` broadsheet rules.
2. **Multi-Tier Container Widths on Homepage**:
   - Combine at least **2–3 distinct width tiers** across Homepage plus `>= 1` alpha-transparent `decorative-cutout` visual accent.
3. **`/guide` Mandatory Left Sticky Index Navigation Layout**:
   - Desktop (`/guide`, `>= 1024px`) must render a **2-column documentation layout**: a sticky left `<aside>` index sidebar (`220px–260px`, listing all chapters & prompt examples via `#section` anchors with active scroll-spy highlighting) alongside a structured documentation main column containing Markdown spec/comparison tables, 5 interactive playable prompt examples, troubleshooting, and FAQ. Mobile (`< 1024px`) renders a collapsible `"On this page"` jump menu at the top.
4. **Mobile Header Navigation**:
   - `src/components/SiteHeader.astro` must keep `/guide` and `/pricing` reachable on mobile viewports (`< 1024px`).
5. **Generated Brand Logo, Google Favicons & `1200x630` Share Config (Python Enforced)**:
   - Generate a bespoke `1:1` brand logo (`public/logo.png` + `public/logo.webp`, rendered in `SiteHeader.astro` and `Footer.tsx`) and a bespoke `1200x630` social share card (`public/share-img.png`). Run `python configure-brand-share.py --project "<target>" --apply --verify` to generate all favicon/PWA sizes (`favicon.ico`, `favicon-32/48/96.ico`, `apple-touch-icon.png`, `icon-192.png`, `icon-512.png`), rewrite `public/site.webmanifest`, wire `Organization.logo`, and validate OpenGraph + Twitter Card metadata across `/`, `/guide`, and `/pricing`.

---

## 4. PricingSection, Dual-Device Motion & Template Compatibility

- **Locked Pricing Four-Factor Contract**: Preserve `200 Credits / $9.90 / PRD26K9ENRLEGHT8F`, `650 Credits / $29.90 / Most Popular / PRD268A1OS6MYWDHY`, `1,200 Credits / $49.90 / PRD26WTWXCD0TUOJ3` in `configs/generated-pricing.json` and `createCheckoutSession` in `PricingSection.tsx`; freely redesign visuals and 4–6 truthful bullets (zero fake strikethrough prices, concurrent job tiers, 24/7 support, or API claims).
- **Layout-First Aspect Ratio & Visual Density Balance**:
  - Do not force every section into uniform 3-column card grids; match layout to content (Bento asymmetric cards, alternating split rows, interactive tabbed stages, staggered galleries, or balanced grids).
  - Lock each slot's layout width/height first, then generate images in matching `aspect_ratio` so rows stay visually balanced without giant dead white voids or postage-stamp multi-image thumbnails squeezed into narrow columns.
  - Transparent-PNG feature demos must use genuine alpha-transparent cutouts—never a solid white rectangle pasted over a checkerboard background.
- **Desktop In-Viewport Staggered Motion / Mobile Zero-Motion & Poster-Only Video**:
  - Desktop (`>= 1024px`, `no-preference`): Attach `data-reveal` to both section headings and individual cards/feature rows/step cards (`>= 6` targets on Homepage) with perceptible initial offset & smooth spring-out easing (`[data-reveal] { opacity: 0; transform: translateY(28px); transition: opacity 0.65s cubic-bezier(0.22, 1, 0.36, 1), transform 0.65s cubic-bezier(0.22, 1, 0.36, 1); }` → `[data-reveal="visible"] { opacity: 1; transform: none; }`, plus sibling `transition-delay` stagger `0ms / 80ms / 160ms`) driven by `IntersectionObserver` **inside the visible viewport** (`threshold: 0.12` or negative bottom `rootMargin: '0px 0px -8% 0px'`—**never** positive bottom `rootMargin` lookahead that finishes off-screen!) plus subtle card/button hover micro-interactions; pause offscreen videos. Under `prefers-reduced-motion: reduce`, reset `[data-reveal]` only (never `* { transition: none !important }`).
  - Mobile (`< 768px`): `[data-reveal] { opacity: 1 !important; transform: none !important; transition: none !important; }`; videos show `.webp` `poster` + pure Icon tap-to-play (`preload="none"`, zero mobile autoplay).
- **Astro Standards**: No `fonts.googleapis.com` in `BaseLayout.astro`, no `client:only`, register `/guide` in `src/config/page-policies.json`, and run `node scripts/content-metadata.mjs` before `validate-ui-delivery.mjs`.
