# Web Skills — Claude Code Instructions

Follow [AGENTS.md](./AGENTS.md) as the single project authority.

- For requests to install this repository, follow the repository root’s INSTALL.md (or [the team installation guide](https://github.com/lrj569/auto-website/blob/main/INSTALL.md) if this file was copied into a site) through environment setup, installation of `skills/auto-website/` and verification. In Claude Code use `--target claude` for setup and doctor unless the user explicitly asks for another scope.
- Run `node scripts/doctor.mjs` to inspect environment tools, the single entry, bundled modules, optional companions, and `.env` credentials without printing secrets.
- Always stop at the Phase A human confirmation checkpoint until the user sends **`部署代码`**.
