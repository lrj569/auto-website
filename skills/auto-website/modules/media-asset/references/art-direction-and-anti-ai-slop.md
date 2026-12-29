# Art Direction, Portrait Distinctiveness & Media Plan Contract

## 1. Media Plan JSON Schema (`.site-workspace/media/<slug>-media-plan.json`)

```json
{
  "schemaVersion": "1.0.0",
  "slug": "example-studio",
  "media": [
    {
      "id": "hero-stage-video",
      "type": "video",
      "role": "primary-showcase",
      "moduleId": "hero",
      "proofTarget": "Two characters' lip movement matches their spoken lines while the camera tracks alongside them",
      "scenario": "short-film dialogue scene",
      "copyAlignmentSummary": "Demonstrates synchronized character dialogue and camera tracking in 1080p clarity.",
      "request": {
        "prompt": "Medium tracking shot on 50mm cinema prime in crisp morning daylight...",
        "aspect_ratio": "16:9",
        "resolution": "768p",
        "duration": 10
      },
      "output": {
        "raw": ".site-workspace/media/raw/hero-stage-video.mp4",
        "final": "public/media/hero/hero-stage-video.mp4",
        "poster": "public/media/hero/hero-stage-video-poster.webp"
      }
    },
    {
      "id": "kf-multi-ref-start-subject",
      "type": "image",
      "role": "starting-material",
      "moduleId": "key-features-3",
      "copyAlignmentSummary": "Reference 1 of 2: the runner whose face and outfit must carry into the result.",
      "request": { "prompt": "Full-body photo of a runner in a lime windbreaker...", "aspect_ratio": "3:4" },
      "output": { "raw": ".site-workspace/media/raw/kf3-subject.png", "final": "public/media/kf/kf3-subject.webp" }
    },
    {
      "id": "kf-multi-ref-start-scene",
      "type": "image",
      "role": "starting-material",
      "moduleId": "key-features-3",
      "copyAlignmentSummary": "Reference 2 of 2: the coastal trail location the runner is placed into.",
      "request": { "prompt": "Wide photo of a coastal cliff trail at golden hour...", "aspect_ratio": "16:9" },
      "output": { "raw": ".site-workspace/media/raw/kf3-scene.png", "final": "public/media/kf/kf3-scene.webp" }
    },
    {
      "id": "kf-multi-ref-result",
      "type": "video",
      "role": "result-asset",
      "moduleId": "key-features-3",
      "capabilityId": "C3",
      "pairedWith": ["kf-multi-ref-start-subject", "kf-multi-ref-start-scene"],
      "continuityAnchors": ["runner's face and lime windbreaker", "coastal cliff trail geometry"],
      "proofTarget": "The runner from reference 1 appears unchanged on the trail from reference 2",
      "scenario": "sportswear brand social ad",
      "copyAlignmentSummary": "Multi-reference feature: two inputs combined into one consistent shot.",
      "request": { "prompt": "The runner in the lime windbreaker jogs along the coastal cliff trail...", "aspect_ratio": "16:9", "resolution": "768p", "duration": 10 },
      "output": { "raw": ".site-workspace/media/raw/kf3.mp4", "final": "public/media/kf/kf3.mp4", "poster": "public/media/kf/kf3-poster.webp" }
    },
    {
      "id": "how-to-step-1",
      "type": "image",
      "role": "step-guide",
      "moduleId": "how-to-use-step-1",
      "stepIndex": 1,
      "stepAction": "Step 1 Choose Input: clean starting reference portrait frame loaded into the coded multimodal studio input card",
      "continuitySubject": "indie filmmaker protagonist in emerald trench coat at evening tram stop",
      "copyAlignmentSummary": "Step 1 clean photographic starting reference frame paired with the card's coded Text/Image/Video/Audio input selector.",
      "request": { "prompt": "Crisp 35mm editorial reference portrait still of a late-20s East Asian woman in an emerald-green trench coat standing beside a wet brass tram-shelter pillar at blue-hour dusk, natural skin texture, clean optical depth.", "aspect_ratio": "16:9" },
      "output": { "raw": ".site-workspace/media/raw/step-1.png", "final": "public/media/how-to/step-1.webp" }
    },
    {
      "id": "creator-portrait-1",
      "type": "image",
      "role": "editorial-visual",
      "moduleId": "use-cases",
      "hasHumanSubject": true,
      "castingProfile": {
        "archetypeId": "east-asian-art-director-clean-strobe",
        "genderPresentation": "female",
        "ageRange": "late-20s",
        "facialDistinctiveness": "sharp high cheekbones, straight dark bob with micro-bangs, direct confident gaze, natural skin pores and subtle mole near left cheekbone",
        "hairAndStyling": "structured cobalt-blue wool blazer over crisp white tee",
        "lightingOptics": "85mm f/2.8 commercial portrait lens, soft daylight key with clean silver bounce, neutral warm-stone backdrop"
      },
      "copyAlignmentSummary": "High-fashion brand campaign portrait frame matching short-form commercial output.",
      "request": {
        "prompt": "Editorial commercial portrait photographed on 85mm prime lens in clean natural daylight...",
        "aspect_ratio": "4:5",
        "resolution": "2k",
        "quality": "high",
        "output_format": "png"
      },
      "output": {
        "raw": ".site-workspace/media/raw/creator-portrait-1.png",
        "final": "public/media/sections/creator-portrait-1.webp"
      }
    },
    {
      "id": "floating-prism-accent",
      "type": "image",
      "role": "decorative-cutout",
      "moduleId": "pricing",
      "copyAlignmentSummary": "Tactile iridescent glass prism sculptural accent breaking the pricing stage border.",
      "request": {
        "prompt": "Single complete sculptural brushed-titanium anddichroic glass lens prism floating in full view, centered with wide 18% empty margin on all four sides, isolated on a pure solid #FFFFFF studio background, crisp softbox product lighting, zero cropped edges.",
        "aspect_ratio": "1:1",
        "resolution": "2k",
        "quality": "high",
        "output_format": "png"
      },
      "output": {
        "raw": ".site-workspace/media/raw/floating-prism-accent.png",
        "cutout": ".site-workspace/media/cutouts/floating-prism-accent.png",
        "final": "public/media/accents/floating-prism-accent.webp"
      }
    }
  ]
}
```

---

## 2. Curing Generic AI Portrait Syndrome (Men & Women Distinctiveness)

Default text-to-image priors collapse human subjects into repetitive clichés (the same scruffy dark-bearded man in an olive/navy overshirt, the same messy-bun woman leaning over a wooden desk, bathed in muddy amber-teal HDR lighting). Enforce all four rules whenever humans appear:

1. **Never Shoot "People Working at a Cluttered Desk"**:
   - Ban coworking tables, laptops on wooden desks, wall moodboards, color swatch fans, tripod-on-table meta-shots, and background garment racks.
   - Instead, depict the **finished cinematic/commercial frame itself**, or compose a **striking character portrait** with clear facial recognition.
2. **Distinct Casting Across Every Slot**:
   - Explicitly specify bone structure, eye shape, skin micro-texture, distinct hairstyle silhouette, age bracket (`early-20s`, `mid-30s`, `50s silver-haired`, etc.), ethnicity, and structured wardrobe colors.
   - Vary framing and gaze across the page (e.g., direct eye-level `85mm` close portrait vs. dynamic `35mm` environmental action frame) rather than repeating three-quarter downcast profiles.
3. **Authentic Optical Grammar (Anti-Plastic, Anti-Muddy-HDR)**:
   - Include real camera & lighting cues: `clean commercial strobe with diffused key light`, `bright open-shade natural daylight`, `Kodak Portra 400 natural film latitude`, `authentic skin pores, fine vellus hair, natural facial asymmetry, crisp catchlights in eyes`.
   - Never use `HDR`, `hyper-detailed skin`, `cinematic orange and teal glow`, or `warm tungsten desk lamp against dark room`.

---

## 3. Decorative Cutout PNG Rules (`role: "decorative-cutout"`)

- **Full Containment**: State `single complete uncropped [object], centered in frame with generous 15-20% empty margin around top, bottom, left, and right edges`.
- **Clean Key Background**: Request `isolated on a uniform flat pure #FFFFFF background` (for dark/colorful subjects) or `uniform flat pure #050505 background` (for luminous/light subjects), avoiding heavy floor shadows that touch the bottom edge.
- **Zero Edge Clipping**: `extract-decorative-png.py` automatically rejects any cutout where foreground alpha pixels touch the outer 2px border (`EDGE_CLIPPED`).

---

## 4. Audible Soundscape, `How to Use` Step Visuals, `Key Features` Coverage & 10s Pacing

- **100% Audible Video Prompts (Zero Silent Videos)**:
  - Never write `silent`, `no audio`, `no sound`, `no music`, or `muted` in any video prompt.
  - Every 10-second video prompt must specify realistic audio matching the action: spoken dialogue in quotes, crisp foley (footsteps on wet gravel, espresso steam hiss, linen rustle, timber creak), ambient room/outdoor tone, or understated score.
- **Zero Cliché Benchmark Props & Meaningless Subjects**:
  - Never generate **watches / dive watches / watch dials / clockwork**, **macro water droplets / dewdrops / liquid splashes**, or **random horror/mystery faces appearing in window reflections**.
  - Never generate **360° product turntables or objects spinning in place**, **camera orbits around a product with no story**, **one action looping or repeating**, **origami / paper craft / cards**, or **abstract geometric shapes / floating 3D objects**. These are what a model falls back on when it doesn't know what to prove.
  - Pick subjects by asking: which capability does this prove (`proofTarget`), and for which real user scenario (`scenario`)? Good: a skincare ad where the same model's face stays consistent across 3 shots; a vertical social clip where a dancer hits the beat on the drop; an e-commerce shot where the uploaded sneaker photo becomes a runner mid-stride on a trail.
- **`Key Features` 1:1 Exclusive Media**:
  - Generate one dedicated asset per `Key Features` `H3` item (audible video on video sites; high-res image OR friendly motion-explanation video on image sites so visitors immediately grasp what the feature does). When a feature transforms a starting image/frame/reference, also generate its paired `starting-material` asset.
- **`How to Use` 3 Step Visuals = Clean UI-First SaaS Workflow Diagrams + Embedded Subject Thumbnails (NEVER 3 Bare Full-Bleed Photos!)**:
  - **Why 3 full-bleed photos of the same object fail (e.g., 3 teapot photos with a tiny eyebrow label on top)**: Even if all 3 photos share a subject, showing 3 full-bleed still photos fails to visually explain *Step 1 (Prompt / Input)*, *Step 2 (Aspect Ratio / Resolution / Generate)*, and *Step 3 (Download / Save)*. Visitors only see 3 repetitive product photos.
  - **Why "AI-painted UI screenshots" also fail**: Asking a raw image generator to paint text buttons, prompt boxes, arrows, or monitors produces garbled text and awkward literal props.
  - **Mandatory UI-First Two-Layer Execution**:
    1. **Media Layer (`how-to-step-1/2/3`)**: Generate 3 clean, compact visual assets of **one shared `continuitySubject`** specifically designed to be **embedded as focused thumbnails INSIDE each step's coded UI diagram** (not full-bleed hero banners):
       - **Step 1 asset**: Clean starting reference swatch / source subject thumbnail (or soft subtle texture/setting backdrop matching the prompt) placed right beside the coded Prompt input box.
       - **Step 2 asset**: Clean isolated product/subject preview thumbnail on a clean light/neutral background (placed above the aspect-ratio/resolution selector cards inside the Settings UI card).
       - **Step 3 asset**: Crisp finished generated result image of that same subject (placed on the left of the `Result → Download → Folder` export flow diagram).
       - Never include AI-painted upload boxes, garbled UI text, arrows, waveforms, or monitors in the image prompts.
    2. **Coded UI Layer (`astro-ui`)**: The **visual centerpiece** of each step's `data-howto-visual="1|2|3"` stage MUST be a crisp, uncluttered HTML/CSS/SVG SaaS workflow diagram on a clean light/tinted canvas—**never a full-bleed `<img>` with just a tiny top pill**:
       - **Step 1 (`data-howto-visual="1"`)**: Centered white UI card showing a bold `Prompt` label, a bordered input box with real readable prompt text + text cursor `|` (plus mode/model pills if Step 1 mentions them), and the Step 1 reference thumbnail `<img>` tucked neatly beside the prompt box.
       - **Step 2 (`data-howto-visual="2"`)**: Centered white UI card showing the compact Step 2 subject thumbnail `<img>` at top, proportional frame/parameter selector boxes (`1:1`, `3:4`, `16:9` or `1K`/`2K`/`4K`/duration chips matching Step 2 copy, with one option highlighted as active), and a primary `Generate` button with a crisp SVG pointer cursor.
       - **Step 3 (`data-howto-visual="3"`)**: Centered horizontal 3-part export flow on a clean card canvas: the Step 3 finished result thumbnail `<img>` on the left → primary `Download` button (plus watermark-free/format badge if mentioned) + crisp SVG arrow `→` in the middle → crisp SVG folder/file-save icon on the right with the saved output preview peeking out.
- **Paired Continuity (`pairedWith`)**:
  - Generate the starting asset(s) first, inspect them, and copy their exact subject visual anchors (`continuityAnchors`: subject identity, colors, setting geometry) into the result prompt while changing only the targeted motion/edit dimension. For multi-input capabilities, `pairedWith` is an array with one start per input.
- **10-Second `2-5-3` Single-Event Cadence (Not a Loop)**:
  - `0–3s`: Clear opening composition with immediate subject separation.
  - `3–7s`: Primary action, dialogue exchange, camera movement, or transformation peak.
  - `7–10s`: Scene-specific natural physical & emotional resolution (e.g., speaker finishes the line with a subtle nod as harbor wind settles; skateboarder lands cleanly and glides into a composed wide hold)—never paste identical mechanical ending boilerplate across every prompt, and never start a new twist after second 7.
