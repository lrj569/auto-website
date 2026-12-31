# Canonical Three-Page English Copy Templates (Warm Editorial Voice & Complete Schema)

Save all three files under `<target-project>/.site-workspace/copy/`:
1. `<slug>-home.md` — **Dynamic Module Homepage** (renders every planned `moduleId` from `<slug>-website-plan.md` §2.2 in exact order!)
2. `<slug>-guide.md` — **Step-by-Step User Guide** (covers every `/guide 必做案例` capability ID from `<slug>-website-plan.md` §2.3!)
3. `<slug>-pricing.md` — **Pricing Copy Replacement** (aligned 100% to `configs/generated-pricing.json`)

Keep all customer-visible English strictly inside `<!-- customer-copy:start -->` and `<!-- customer-copy:end -->`.

---

## 1. Homepage Document (`.site-workspace/copy/<slug>-home.md`)

**CRITICAL RULES**:
1. **Write Cohesive Native US Prose First (Never Fill `<...>` Brackets Literally)**: The `<...>` placeholders below define **structural, SEO, and evidence contracts**—not literal phrasing templates. Draft like a senior US SaaS copywriter (concrete creator scenarios, varied sentence rhythm, zero dry spec-sheet `Supports... / Allows users to...` boilerplate) while hitting every contract.
2. **Unified Spelling**: Use **one exact canonical spelling** for the model/product across TDK, headings, prose, and JSON-LD.
3. **1:1 Module Order & Per-Item `showcase-case`**: Place `<!-- module: <exact-kebab-id> -->` above each top-level `### ...` delimiter in exact planned order, and attach `<!-- showcase-case: id="..." capabilities="C1" input="..." output="..." -->` to every showcase item.
4. **`How to Use` 3-Step Subheadings**: Always write `### Step 1: <Short Title>`, `### Step 2: <Short Title>`, `### Step 3: <Short Title>`, each followed by a **concise 15–38 word description** (never a bare `1. 2. 3.` list, and never overly long!).
5. **8–12 Authentic Buyer-Perspective FAQs (Elastic Depth, Zero Padding!) + Watermark-Free Question**: Write **8–12** genuinely distinct questions thinking from a real US creator/marketer/buyer's hesitation list before paying—**never pad with near-duplicate filler questions**, **always include 1 natural watermark-free export question**, and match answer length naturally to question complexity (`20–85` words per answer, `>= 32` words average across Homepage FAQs, crisp direct answers for yes/no questions and practical detail for workflow questions) in warm `We` / `<Brand Name>` voice.
6. **Complete Entity-Linked `@graph` JSON-LD**: Link `#webpage` → `#website` & `#app`, link `#app` → `#organization`, write a **distinct objective `SoftwareApplication.description`** (never copy-pasting `WebPage.description`), and include `featureList` + `AggregateOffer`.

```markdown
---
page: "home"
route: "/"
keyword: "<exact primary keyword>"
slug: "<slug>"
brand_name: "<Brand Name>"
keyword_kind: "<demand | model | mixed>"
product_type: "<video | image | audio | text | other>"
visible_word_count: 0
last_updated: "YYYY-MM-DD"
---

# <Brand Name> — Homepage English Copy (`/`)

## 1. SEO Metadata (TDK)

- **Title:** <Primary keyword + high-desire output payoff or core workflow scope (raw `|` or `—`, never `&#124;`), ≤ 60 chars>
- **Description:** <Distinctive inputs, multi-reference capacity, editing/control capabilities, and watermark-free output value, 130–160 chars>

## 2. Customer-Visible Copy

<!-- customer-copy:start -->

<!-- module: hero -->
### Hero

# <Brand/Model + Explicit Tool Category>

**Subtitle:** <Sentence 1 front-loads flagship verified output specs & quality/audio/control payoff. Sentence 2 highlights broad starting inputs and editing/extension flexibility.>

**Primary CTA:** <Specific action + deliverable (mandatory: on `model | mixed` sites and `second-module` demand sites, Hero is a pure visual first screen and this CTA smoothly scrolls visitors down to the standalone second-module `#tool` workspace)> -> /#tool

<!-- module: showcase -->
### Showcase

## <Brand/Model> AI <Video|Image> Examples: <concrete outcome>
<10–25 word H2 subtitle naming what the examples prove>

### <Visually Ambitious Commercial, Cinematic, or Stylized Title #1>
<!-- showcase-case: id="case-1" capabilities="C1" input="<exact starting material or prompt cue>" output="<high-impact observable finished transformation>" -->

<1–2 vivid, natural English sentences conveying strong visual/audio impact and creative desire while clearly showing what changed from starting material to finished output.>

### <Visually Ambitious Commercial, Cinematic, or Stylized Title #2>
<!-- showcase-case: id="case-2" capabilities="C2" input="<exact starting material or prompt cue>" output="<high-impact observable finished transformation>" -->

<1–2 vivid, natural English sentences...>

**CTA:** <Actionable showcase launch label> -> /#tool

<!-- module: input-modes -->
### Input Modes

## <Brand/Model> Input Modes: <Text, Image, Reference…>
<10–25 word H2 subtitle>

### <Mode 1 H3>

<Concise explanation of when to start from this material.>

**CTA:** <Start with Mode 1> -> /#tool?mode=<mode-1-kebab-id>

### <Mode 2 H3>

<Concise explanation of when to start from this material.>

**CTA:** <Start with Mode 2> -> /#tool?mode=<mode-2-kebab-id>

<!-- module: key-features -->
### Key Features

## <Brand/Model> Key Features
<10–25 word H2 subtitle carrying 1–2 secondary keywords>

### <Instant-Recognition Industry/Search Term + Headline Number H3 #1 — matching Plan §2.3>

<40–65 words front-loading the key quantitative spec or control advantage in sentence one, then illustrating how it improves the finished deliverable.>

### <Instant-Recognition Industry/Search Term + Headline Number H3 #2 — matching Plan §2.3>

<40–65 words from the outcome/value perspective...>

*(...Expand EVERY capability required by Plan §2.3, sharing ONE focused closing CTA below...)*

**CTA:** <Focused closing CTA for Key Features> -> /#tool

*(...Render any additional planned middle modules such as `what-is`, `whats-new`, `use-cases`, `comparison`, `prompt-starters`, `specs` in exact planned order. When `comparison` is planned, use a fair, buyer-helpful Markdown table + decision takeaway like below...)*

<!-- module: comparison -->
### Comparison

## <Brand/Model> vs <Top Rival(s) or Previous Version>: Which Fits Your Workflow?
<10–25 word H2 subtitle framing the practical trade-offs buyers compare>

| Capability / Workflow Axis | <Brand/Model> | <Compared Model A / Previous Version> |
| --- | --- | --- |
| Max single-pass output | <Verified spec> | <Verified public spec or Not publicly listed> |
| Starting inputs & references | <Verified modalities> | <Verified modalities> |
| Audio / editing controls | <Verified control> | <Verified control> |
| Best-fit production scenario | <Concrete buyer fit> | <Fair credit where rival/alternative fits> |

<2–3 grounded sentences summarizing when to pick <Brand/Model> versus when the compared option still makes sense, without exaggerated clean-sweep claims.>

<!-- module: how-to-use -->
### How to Use

## How to Use <Brand/Model> in 3 Steps
<10–25 word H2 subtitle>

### Step 1: <Short Clear Step Title (3–7 words)>

<1–2 concise, natural sentences (15–38 words) explaining what starting prompt or media to bring in.>

### Step 2: <Short Clear Step Title (3–7 words)>

<1–2 concise, natural sentences (15–38 words) explaining the key creative or output settings to choose.>

### Step 3: <Short Clear Step Title (3–7 words)>

<1–2 concise, natural sentences (15–38 words) explaining previewing and downloading the clean watermark-free file.>

[Explore five practical prompts and workflow tips in the <Brand Name> guide](/guide)

<!-- module: pricing-preview -->
### Pricing Preview

## <Brand/Model> Pricing: One-Time Credit Packs

<1–2 confident sentences highlighting one-time USD credit packs ($9.90 for 200 credits, $29.90 for 650 credits, or $49.90 for 1,200 credits) that never expire with no monthly subscription lock-in, linking to [compare credit packs and pricing](/pricing).>

<!-- module: faq -->
### FAQ

## <Brand/Model> FAQ

### <Product-specific workflow, capability, or quality question visitors genuinely want answered?>

<Warm, conversational answer (45–85 words for nuanced workflow/spec questions) speaking naturally as We / <Brand Name>, answering clearly in sentence one and adding practical creative guidance.>

### <Do exported files include a watermark?>

<Crisp, reassuring 1–3 sentence answer (20–45 words, zero unrelated padding) confirming that every download is 100% clean and watermark-free, ready for client delivery, social publishing, or editing timelines.>

*(...8–12 distinct, authentic user-perspective questions total — zero padded duplicates, elastic 20–85 words per answer [>= 18 words floor, >= 32 words average], covering real buyer concerns: specs/aspect ratios, inputs/editing, audio/controls, honest model comparison, watermark-free NLE exports, commercial usage rights, one-time credit billing, US browser access, and asset privacy; zero `Q1:` prefixes...)*

<!-- module: final-cta -->
### Final CTA

## <Product-anchored closing H2 naming <Brand Name> and core creative payoff>

<1 crisp sentence reinforcing key starting inputs and flagship watermark-free output value.>

**Primary CTA:** <Specific action + deliverable> -> /#tool

<!-- customer-copy:end -->

## 3. Structured Data (JSON-LD)

```json
{
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "WebPage",
      "@id": "<canonicalOrigin>/#webpage",
      "url": "<canonicalOrigin>/",
      "name": "<Exact TDK Title>",
      "description": "<Exact TDK Description>",
      "inLanguage": "en-US",
      "isPartOf": { "@id": "<canonicalOrigin>/#website" },
      "about": { "@id": "<canonicalOrigin>/#app" },
      "mainEntity": { "@id": "<canonicalOrigin>/#app" }
    },
    {
      "@type": ["SoftwareApplication", "WebApplication"],
      "@id": "<canonicalOrigin>/#app",
      "name": "<Brand Name>",
      "url": "<canonicalOrigin>/",
      "image": "<canonicalOrigin>/share-img.png",
      "applicationCategory": "<MultimediaApplication | DesignApplication | BusinessApplication>",
      "operatingSystem": "Web",
      "browserRequirements": "Requires a modern web browser with JavaScript enabled",
      "provider": { "@id": "<canonicalOrigin>/#organization" },
      "description": "<Distinct, objective product-entity description defining what this web application is, its core capabilities, supported inputs, and clean watermark-free exports — DO NOT copy-paste WebPage.description!>",
      "featureList": [
        "<Verified Core Capability 1>",
        "<Verified Core Capability 2>",
        "<Verified Core Capability 3>",
        "<Verified Core Capability 4>",
        "Clean, watermark-free exports"
      ],
      "offers": {
        "@type": "AggregateOffer",
        "priceCurrency": "USD",
        "lowPrice": "9.90",
        "highPrice": "49.90",
        "offerCount": 3,
        "url": "<canonicalOrigin>/pricing"
      }
    }
  ]
}
```
```

---

## 2. User Guide Document (`.site-workspace/copy/<slug>-guide.md`)

Structured as a **6-Chapter Product Manual** designed for a **Left Sticky Index Sidebar + Right Documentation Main Column** layout—zero repetitive landing-page fluff! Owns concise Quick Start, full Multimodal Input guidance, a **Markdown Resolution/Duration/Aspect-Ratio Reference Table**, a **Prompt Formula + Weak vs. Strong Prompt Table**, **5 copyable Prompt Examples** (covering every `/guide 必做案例` capability ID from Plan §2.3!), **Troubleshooting**, and **≥ 8 helpful FAQs**.

```markdown
---
page: "guide"
route: "/guide"
keyword: "<exact guide primary keyword>"
slug: "<slug>"
brand_name: "<Brand Name>"
product_type: "<video | image | audio | text | other>"
visible_word_count: 0
last_updated: "YYYY-MM-DD"
---

# <Brand Name> — User Guide English Copy (`/guide`)

## 1. SEO Metadata (TDK)

- **Title:** <Guide title containing guide keyword, ≤ 60 chars>
- **Description:** <Actionable summary of multimodal inputs, resolution/duration settings, 5 prompt examples, and troubleshooting, 130–160 chars>

## 2. Customer-Visible Copy

<!-- customer-copy:start -->

### Hero

# <Guide H1 anchoring the guide keyword>

**Subtitle:** <1–2 clear, practical documentation sentences outlining supported inputs, resolution/duration controls, and prompt syntax inside the [primary keyword anchor](/)—ending in clean, watermark-free exports.>

**Primary CTA:** Open the <Brand Name> Workspace -> /#tool

### Quick Start

## <Brand/Model> Quick Start in Five Steps

### 1. <Step 1 Title>
<1 crisp operational paragraph.>

### 2. <Step 2 Title>
<1 crisp operational paragraph.>

### 3. <Step 3 Title>
<1 crisp operational paragraph.>

### 4. <Step 4 Title>
<1 crisp operational paragraph.>

### 5. <Step 5 Title>
<1 crisp operational paragraph ending in a clean watermark-free download.>

### Input Modes and Multimodal References

## Working With Text, Image, Video, and Audio Inputs

### <Text Input H3>
<When to start from text alone and what scene beats to specify.>

### <Image & First/Last Keyframe Input H3>
<How to prepare clean product/character stills and dual opening/ending keyframes for subject continuity.>

### <Video Reference & Continuation Input H3>
<How to feed motion/camera reference clips or extend and edit an existing shot without re-rolling from scratch.>

### <Dialogue & Audio Direction H3>
<How to cue spoken lines in quotes, foley impacts, or audio references.>

### Resolution, Duration, and Aspect Ratio Settings

## Choosing Resolution, Clip Duration, and Aspect Ratio

| Setting | Supported Options | Best Use Case & Credit Tip |
| --- | --- | --- |
| Resolution | <e.g., 720p HD · 1080p Full HD · Native 4K> | <When to block motion in 720p/1080p vs. master final commercial takes in Native 4K> |
| Clip Duration | <e.g., 5s – 30s single-pass generation> | <How to pace 5–10s single-action hooks vs. 15–30s multi-beat narrative takes> |
| Aspect Ratio | <e.g., 16:9 · 9:16 · 1:1 · 21:9> | <Matching framing and subject distance to horizontal vs. vertical channels> |

<1–2 concise operational notes linking to the [online workspace](/#tool) and [credit pack pricing](/pricing).>

### Prompt Formula and Do vs. Don't Examples

## <Brand/Model> Prompt Structure: Weak vs. Strong Prompts

<Explain the ordered prompt syntax in 2–3 sentences, followed by a scannable comparison table:>

| Scenario | Weak Vague Prompt (Avoid) | Strong Ordered Prompt (Use This) |
| --- | --- | --- |
| <Fast Action / Physics> | <Vague adjective soup> | <Ordered framing + concrete contact verbs + settled hold> |
| <Spoken Dialogue & Foley> | <Overcrowded monologue> | <8–14 word quoted line + 1–2 concrete room/physical foley cues> |
| <Image / Video Reference> | <Prompt contradicting the reference light/outfit> | <Prompt locking existing wardrobe/light while directing new motion> |

### Prompt Examples

## Five <Brand/Model> Prompt Examples

*(Exactly **5** distinct, vivid real-world examples matching `product_type`, covering EVERY `/guide 必做案例` capability ID from Plan §2.3 via `<!-- capabilities: C1 -->`!)*

### Example 1: <Flagship Capability Deliverable Title>
<!-- capabilities: C1 -->

**Starting Material:** <Reference asset description, or `Text prompt only — no reference upload required.`>

**Prompt:** <Complete natural English prompt demonstrating flagship capability C1.>

### Example 2: <Flagship Capability Deliverable Title>
<!-- capabilities: C2 -->

**Starting Material:** <...>

**Prompt:** <...>

### Example 3: <Specific Deliverable Title>

**Starting Material:** <...>

**Prompt:** <...>

### Example 4: <Specific Deliverable Title>

**Starting Material:** <...>

**Prompt:** <...>

### Example 5: <Specific Deliverable Title>

**Starting Material:** <...>

**Prompt:** <...>

### Troubleshooting

## Troubleshooting Common Issues

*(At least **5** observable symptoms with cause + concrete input/setting adjustment.)*

### <Issue #1>
<Cause + concrete fix.>

### <Issue #2>
<Cause + concrete fix.>

### <Issue #3>
<Cause + concrete fix.>

### <Issue #4>
<Cause + concrete fix.>

### <Issue #5>
<Cause + concrete fix.>

### FAQ

## <Brand/Model> Guide FAQ

*(At least **8** natural, conversational `### <Question>?` items without `Q1:` prefixes; link billing questions to [credit pack pricing](/pricing).)*

### <Question #1?>
<Helpful 2–3 sentence answer.>

*(...at least 8 questions total...)*

### Final CTA

## Put These Workflows Into Action

<1 crisp closing sentence.>

**Primary CTA:** Create in <Brand Name> Now -> /#tool

<!-- customer-copy:end -->

## 3. Structured Data (JSON-LD)

```json
{
  "@context": "https://schema.org",
  "@type": ["WebPage", "TechArticle"],
  "@id": "<canonicalOrigin>/guide#webpage",
  "url": "<canonicalOrigin>/guide",
  "name": "<Exact Guide TDK Title>",
  "headline": "<Exact Guide H1>",
  "description": "<Exact Guide TDK Description>",
  "inLanguage": "en-US",
  "isPartOf": { "@id": "<canonicalOrigin>/#website" },
  "publisher": { "@id": "<canonicalOrigin>/#organization" },
  "about": {
    "@type": ["SoftwareApplication", "WebApplication"],
    "@id": "<canonicalOrigin>/#app",
    "name": "<Brand Name>",
    "applicationCategory": "<MultimediaApplication | DesignApplication | BusinessApplication>",
    "operatingSystem": "Web",
    "url": "<canonicalOrigin>/"
  },
  "hasPart": {
    "@type": "ItemList",
    "name": "Quick Start in Five Steps",
    "itemListOrder": "https://schema.org/ItemListOrderAscending",
    "numberOfItems": 5,
    "itemListElement": [
      { "@type": "ListItem", "position": 1, "name": "<Step 1 Title>" },
      { "@type": "ListItem", "position": 2, "name": "<Step 2 Title>" },
      { "@type": "ListItem", "position": 3, "name": "<Step 3 Title>" },
      { "@type": "ListItem", "position": 4, "name": "<Step 4 Title>" },
      { "@type": "ListItem", "position": 5, "name": "<Step 5 Title>" }
    ]
  }
}
```
```

---

## 3. Pricing Copy-Replacement Document (`.site-workspace/copy/<slug>-pricing.md`)

`PricingSection.tsx` cards (`200 Credits / $9.90`, `650 Credits / $29.90 Most Popular`, `1,200 Credits / $49.90`), `priceId`, and checkout flow remain 100% locked to `configs/generated-pricing.json`.

```markdown
---
page: "pricing"
route: "/pricing"
keyword: "<exact pricing primary keyword>"
slug: "<slug>"
brand_name: "<Brand Name>"
visible_word_count: 0
last_updated: "YYYY-MM-DD"
---

# <Brand Name> — Pricing Copy Replacement (`/pricing`)

## 1. SEO Metadata (TDK)

- **Title:** <Pricing title containing pricing keyword, ≤ 60 chars — omit "Free" on paid-only packs>
- **Description:** <Clear value summary of one-time USD credit packs that never expire with watermark-free downloads, 130–160 chars>

## 2. Customer-Visible Copy

<!-- customer-copy:start -->

### Visible Header Above Pricing Cards

# <Clear H1 anchoring pricing keyword>

**Subtitle:** <1 confident sentence inviting users to pick a one-time USD credit pack for the [online workspace](/) with non-expiring credits, watermark-free exports, and zero monthly subscription lock-in.>

### PricingFAQ Component Slot Map

| Component Slot | Replacement English Copy |
| --- | --- |
| `Eyebrow` | Billing & Credits |
| `H2` | <Natural FAQ heading> |
| `Intro` | <1 sentence framing one-time payments and non-expiring credits for <Brand Name>.> |
| `Support Prompt` | <1 sentence inviting billing questions before checkout.> |
| `Support Card Title` | <Short helpful title> |
| `Support Card Body` | <1 sentence offering direct email support.> |
| `Contact Link Label` | Contact Support |

### Visible Pricing FAQ Items

*(Exactly **5** warm, conversational `### <Question>?` items (`30–65` words per answer) grounded strictly in `configs/generated-pricing.json`; no `Q1:` prefixes.)*

### <One-time vs monthly question?>
<Warm 2–3 sentence answer confirming one-time purchases with zero recurring subscription charges.>

### <Credit expiration question?>
<Warm 2–3 sentence confirmation that purchased credits never expire and remain ready for future projects.>

### <Available packs & currency question?>
<Warm 2–3 sentence answer citing exact USD prices and matching credit amounts ($9.90 for 200 credits, $29.90 for 650 credits, and $49.90 for 1,200 credits) plus watermark-free exports.>

### <How credits apply across tasks question?>
<Warm 2–3 sentence explanation that packs provide a flexible credit balance across runs without locking buyers into a rigid clip quota.>

### <Refund policy & billing support question?>
<Warm 2–3 sentence answer linking to the [Refund Policy](/refund) and offering direct email help.>

<!-- customer-copy:end -->

## 3. Structured Data (JSON-LD)

```json
{
  "@context": "https://schema.org",
  "@type": "WebPage",
  "@id": "<canonicalOrigin>/pricing#webpage",
  "url": "<canonicalOrigin>/pricing",
  "name": "<Exact Pricing TDK Title>",
  "description": "<Exact Pricing TDK Description>",
  "inLanguage": "en-US",
  "isPartOf": { "@id": "<canonicalOrigin>/#website" },
  "about": { "@id": "<canonicalOrigin>/#app" }
}
```
```
