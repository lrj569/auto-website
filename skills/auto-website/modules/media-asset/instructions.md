# Media Asset Producer — Exclusive Per-Slot Generation, Audible Video & Compression

Generate and deliver production-ready images, visual step guides, decorative alpha cutouts, and **audible 10-second videos** into `<target-project>/public/media/` strictly driven by the UI designer's locked container aspect ratios.

Locate the directory containing this `instructions.md` (`<module-dir>`) and run scripts from `<module-dir>/scripts/`.

---

## Non-Negotiable Media Production Laws

1. **Zero Media Reuse Across the Entire Site (1:1 Exclusive Ownership)**:
   - **Never share or reuse a generated video, image, or video poster across different sections or pages.**
   - Every single visual slot must have its own dedicated, uniquely generated asset:
     - **First-Screen `Hero` Visual Stage (`moduleId: "hero"`)**: Dedicated flagship film/visual exclusive to the opening Hero stage;
     - **Second-Module `#tool` Studio Workspace (`moduleId: "workspace"`, mandatory whenever `design-system.json` → `layoutArchitecture.heroToolPlacement === "second-module"`)**: Dedicated default output preview reel/visual exclusive to the second-module `#tool` generator workspace (strictly forbidden to reuse `moduleId: "hero"`'s video or image inside `#tool`!);
     - **Homepage `Showcase`**: Dedicated result asset per showcase item (plus dedicated `starting-material` asset whenever the item demonstrates input-to-output transformation);
     - **Homepage `Key Features`**: **Every single `H3` feature MUST have its own dedicated media asset** illustrating that exact capability (video for video capabilities; high-res image OR friendly motion demonstration video on image sites when showing how a feature transforms/operates; plus dedicated `starting-material` asset whenever the feature is about transforming an input image/reference/frame). Choose each slot's `aspect_ratio` **Layout-First** to match its planned UI slot (e.g., wide ratios for Bento `col-span-2` / alternating split rows / multi-image comparisons; square/portrait only when the card slot is designed for it), and run genuine alpha cutout whenever demonstrating transparent-PNG output (never leave a solid white square on a fake checkerboard);
     - **Homepage `How to Use`**: **Exactly 3 dedicated generated subject thumbnails** (`Step 1`, `Step 2`, `Step 3`) of one shared `continuitySubject` designed to sit **inside** `astro-ui`'s coded UI-first SaaS workflow diagrams (`data-howto-visual="1|2|3"`): Step 1 reference swatch/source thumbnail beside the Prompt input box; Step 2 clean isolated subject preview above the aspect-ratio/resolution selector & Generate button; Step 3 finished generated output on the left of the `Result → Download → Folder` export flow. **NEVER render 3 bare full-bleed photos of the same object (like 3 teapots) with only an eyebrow label on top**, and never ask the image generator to paint garbled UI buttons, arrows, or monitors. Declare `stepIndex`, `stepAction`, `continuitySubject` per slot;
     - **`/guide` `5 Prompt Examples`**: **All 5 examples** get their own dedicated final output asset (`5` audible videos on video sites, `5` images on image sites) PLUS their own dedicated `starting-material` image/clip whenever `Starting Material` is used (never reuse a video's first frame as a fake starting image, and never reuse homepage showcase clips!);
     - **Decorative Alpha Cutouts (`role: "decorative-cutout"`), Brand Logo (`role: "brand-logo"` → `public/logo.png`) & Social Share Card (`role: "social-share"` → `public/share-img.png`)**: At least `>= 1` edge-complete transparent PNG/WebP decorative layer, a bespoke `1:1` modern SaaS brand icon mark (`public/logo.png` + `public/logo.webp`, expanded via `configure-brand-share.py` into Google Search `48x48`/`96x96` favicons, `favicon.ico`, `apple-touch-icon.png`, `icon-192.png`, `icon-512.png`, and `site.webmanifest`), and an exact `1200x630` Google/OpenGraph/Twitter social share card (`public/share-img.png`).

2. **100% Audible Videos — Strictly Zero Silent Clips**:
   - **Never generate silent videos** and **never write `silent`, `no audio`, `no sound`, `no music`, or `muted` in any video prompt**.
   - Every video prompt must include concrete, scene-matched sound direction (natural dialogue, crisp foley footsteps/fabric/environment, or atmospheric score). `compress-media.py` verifies via `ffprobe` that every delivered `.mp4` contains a real audio stream and blocks silent outputs.

3. **Every Proof Slot Proves Something — Zero Meaningless Subjects**:
   - Every `hero` / `showcase` / `key-features` / `guide-example` result slot declares `proofTarget` (the observable change a visitor should see, taken from Plan §2.3) and `scenario` (a planned Use Case or mainstream commercial context: ads, social, short film, e-commerce, music). If you cannot write a concrete `proofTarget`, the subject is wrong — pick another.
   - Banned subjects (blocked by the validator): **watches / clockwork**, **water droplets / liquid splash macro**, **mystery-reflection jump-scares**, **360° turntables, objects spinning in place, camera orbiting a product with no story**, **single actions looping or repeating**, **origami / paper craft / playing or flash cards**, **abstract geometric shapes / floating 3D objects**.
   - Each 10-second video is **one complete event** with a `2-5-3` arc (setup → peak → natural resolution specific to that scene). Never a seamless loop, never a new twist after second 7, never copy-pasted ending lines.
   - **Starting assets match real inputs**: when a capability uses multiple inputs (multi-image reference, first + last frame, subject + style), generate one `starting-material` slot per input (count from Plan §2.3 `起始素材数量` via `copy-context.json`), set `capabilityId` on the result, and list every start in `pairedWith: [..]` so visitors can see which input drives which part of the result.

4. **Authentic Human Portrait Distinctiveness (Zero Copy-Paste Spoofing)**:
   - Ban coworking desks, teams huddled around laptops, wall moodboards, and muddy amber-teal AI HDR patina.
   - Whenever `>= 2` slots feature human subjects, author genuinely distinct `castingProfile` fields (`facialDistinctiveness`, `hairAndStyling`, `lightingOptics` must each describe specific, non-duplicated traits—copy-pasting the prompt text across fields is blocked by `validate-media-plan.mjs`).

5. **Edge-Complete Decorative Cutouts & Multi-Round Vision Review (`<= 2` Retries)**:
   - Decorative cutouts must keep `>= 15%` uniform solid-color margin around all 4 borders and pass `extract-decorative-png.py` (`EDGE_CLIPPED` check).
   - Visually inspect every downloaded image, cutout, and video `0.5s / 5.0s / 9.5s` contact sheet side-by-side before compression; rewrite and `reset-slot` any weak, clipped, plastic-looking, or abruptly cut slot.

---

## Execution Workflow

Use the interpreter checked by the installer for all Python steps below (python on Windows, python3 on macOS and Linux). It must import Pillow.

1. **Validate Exclusive Media Plan Against Copy Payload**:
   ```bash
   node "<module-dir>/scripts/validate-media-plan.mjs" --project "<target-project>"
   ```

2. **Generate Assets & Extract Video Review Frames**:
   ```bash
   node "<module-dir>/scripts/run-media-batch.mjs" run --project "<target-project>"
   node "<module-dir>/scripts/run-media-batch.mjs" extract-frames --project "<target-project>"
   ```

3. **Extract & Verify 4-Edge Unclipped Decorative Cutouts**:
   ```bash
   python "<module-dir>/scripts/extract-decorative-png.py" --input "<raw-path>" --output "<cutout-path>"
   ```

4. **Fast Contact-Sheet Visual & Audio dB Inspection + Targeted Retries**:
   ```bash
   python "<module-dir>/scripts/build-qc-contact-sheets.py" --project "<target-project>"
   ```
   - Instead of opening 70+ individual raw images and `.jpg` frames one by one, inspect the 3–4 generated labeled contact sheets under `.site-workspace/media/qc-sheets/{videos,images}-qc-sheet-*.jpg` (each video row prints `0.5s / 5.0s / 9.5s` frames alongside `ffprobe` `mean_volume` / `max_volume` dB flags!). Open an individual high-res frame only when a cell looks suspicious, and `reset-slot` + regenerate any defective, garbled-text, cloned-face, or `TOO_QUIET`/`NO_AUDIO` slot.

5. **Audio-Verified Compression, First-Frame WebP Poster & Brand/Favicon/Share Python Configuration**:
   ```bash
   python "<module-dir>/scripts/compress-media.py" --project "<target-project>"
   python "<module-dir>/scripts/configure-brand-share.py" --project "<target-project>" --apply --verify
   node "<skill-dir>/scripts/site-state.mjs" update-stage --project "<target-project>" --stage media_assets --status completed
   ```

---

## References

- Exclusive slot mapping, audible soundscape grammar, visual step-guide art direction, portrait casting, and cutout rules: [references/art-direction-and-anti-ai-slop.md](./references/art-direction-and-anti-ai-slop.md)
