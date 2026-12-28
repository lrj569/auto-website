# Web Skills — Automated SaaS Site Builder

## Repository installation

When the user asks to install this repository, including “帮我安装这个 skill 仓库” with its GitHub URL, follow the repository root’s INSTALL.md (or [the team installation guide](https://github.com/lrj569/auto-website/blob/main/INSTALL.md) if this file was copied into a site) through setup and verification. Install only into the requesting client. In Codex use `--target codex` for setup and doctor unless the user explicitly asks for another scope. This applies only to an installation request. For an ordinary code change, review or site build, skip installation.

## Core Workflow & Guardrails

1. **Cross-Platform & 100% Self-Contained**:
   - Every skill under `skills/<skill-name>/` must remain 100% self-contained (`scripts/_lib/runtime.mjs` synced via `npm run sync`; bundled Astro template under `skills/auto-website/templates/nest-template-astro/` synced by maintainers via `npm run sync-template`), compatible with **Claude Code**, **Antigravity**, and **Codex** across Windows, macOS, and Linux.
   - Never include machine-local file paths, external machine-specific template directory dependencies, OS-specific `.ps1` scripts, Windows DPAPI, or client-specific tool names/variables in any skill.
2. **Two-Phase Execution with Human Checkpoint**:
   - **Phase A (Automated up to local preview)**: Copy bundled Astro template into `SITES_ROOT_DIR/<slug>` (`auto-website`) → Research & Chinese Site Plan (`modules/seo-research`) → 3-Page English SEO Copy → UI & Media Assets + Compression → Google Web OAuth Client ID written to `.env`.
   - **Mandatory Human Checkpoint**: Stop after Phase A, surface local preview + `PUBLIC_GOOGLE_CLIENT_ID` (for backend registration), and wait for the explicit user instruction **`部署代码`** before running Phase B deployment.
3. **Search Data Policy**:
   - **Default**: Serper live Google SERP (`SERPER_API_KEY`).
   - **Opt-In DataForSEO**: Run DataForSEO keyword volume & KD queries **only** when the user explicitly triggers `/seo-dataforseo` (or confirms DataForSEO execution).
4. **Target Isolation & Protected Surfaces**:
   - Generated websites live outside this repository (e.g., `~/web-skills-sites/<slug>` or `SITES_ROOT_DIR/<slug>`).
   - Keep research/planning process documents inside `<target>/.site-workspace/` (git-ignored from production deployment).
   - Preserve template Authentication, Pricing package cards / checkout flow, and Footer Legal routes (`/terms`, `/privacy`, `/refund`).
