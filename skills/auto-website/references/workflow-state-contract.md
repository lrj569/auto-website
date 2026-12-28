# Workflow State & Template Protection Contract

## 1. Process Workspace Isolation

All intermediate planning and audit files live inside `<target-project>/.site-workspace/`:
- `site-state.json` — Canonical state machine for the target site.
- `research/` — Raw Serper / DataForSEO JSON snapshots, competitor Hero evidence, and `<slug>-serp-report.md`.
- `specs/` — `<slug>-website-plan.md` (homepage blueprint, 3-page boundaries, and site-wide long-tail keyword matrix).
- `copy/` — Approved English copy documents for `/`, `/guide`, and `/pricing`.
- `media/` — Media prompt manifest and pairing verification report.

`.site-workspace/` and `.env` are automatically added to `<target-project>/.gitignore` during `bootstrap-site.mjs` so internal research documents and local secrets never enter the deployed repository.

## 2. Protected Template Surfaces (`nest-template-astro`)

During bootstrap and all downstream UI stages, preserve:
1. **Authentication & User Center**: Google Identity Services token flow (`POST /api/user/google/web-login`, `GET /api/user/info`), session key behavior, and profile/works routes.
2. **Pricing & Checkout**: `configs/generated-pricing.json` is initialized from the locked 3-tier contract (`references/default-pricing.json`: `200 Credits / $9.90`, `650 Credits / $29.90 Most Popular`, `1,200 Credits / $49.90`, one-time payment, credits never expire) and must remain untouched across downstream copy and UI stages (`oneTimePlans`, `priceId`, and checkout `/api/pay/anyway` integration).
3. **Footer Legal Routes**: `/terms`, `/privacy`, and `/refund` routes remain valid and linked.

## 3. State Transitions (`site-state.json`)

Stages tracked under `stages`:
- `bootstrap`
- `research_plan`
- `copywriting`
- `media_assets`
- `ui_development`
- `google_oauth`
- `deployment`

`deploymentUnlocked` defaults to `false` and only switches to `true` via `site-state.mjs approve-deploy` after the user explicitly instructs **`部署代码`**.
