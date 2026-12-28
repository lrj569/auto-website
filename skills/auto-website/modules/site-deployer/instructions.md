# Site Deployer (Phase B Production Launch)

Automate end-to-end production deployment for Astro SaaS websites strictly **after** the user has reviewed the local preview, registered `PUBLIC_GOOGLE_CLIENT_ID`, and explicitly replied **`部署代码`**.

Locate the directory containing this `instructions.md` (`<module-dir>`) and run scripts from `<module-dir>/scripts/`.

---

## Mandatory Safety Gate

Never run `apply` until the user explicitly sends **`部署代码`** and you unlock deployment:
```bash
node "<skill-dir>/scripts/site-state.mjs" approve-deploy --project "<target-project>"
```

---

## Step 1: Read-Only Preflight Check (`plan`)

Run before touching external services to confirm credentials, Cloudflare Zone match, and target `.env`:
```bash
node "<module-dir>/scripts/deploy-site.mjs" plan --project "<target-project>"
```
Verify:
- `deploymentUnlocked: true`
- `checks.publicGoogleClientId: true`
- `checks.cloudflareZone` matched cleanly across configured `CLOUDFLARE_API_TOKEN*` keys
- `checks.github`, `checks.vercel`, `checks.googleOAuthAndGa4`, and `checks.sslApi` are all `true`.

---

## Step 2: Execute Production Launch (`apply`)

Run the full ordered pipeline:
```bash
node "<module-dir>/scripts/deploy-site.mjs" apply --project "<target-project>"
```

Pipeline order (idempotent and resume-safe):
1. **GA4 Analytics**: Creates or reuses the GA4 Property & Web Data Stream (`G-XXXXXXXXXX`) under `GA4_ACCOUNT_ID`, writes `PUBLIC_GA_MEASUREMENT_ID` into target `.env`, and idempotently wires non-blocking gtag into `src/layouts/BaseLayout.astro`.
2. **GitHub Push**: Enforces pre-push secret guard (blocks tracked `.env` or `.site-workspace/`), creates or reuses a private repository under `GITHUB_OWNER` (auto-detecting personal User vs Organization), commits release changes, and pushes non-interactively via `GITHUB_PAT`.
3. **Vercel + Cloudflare DNS**: Creates or reuses the GitHub-linked Astro project on Vercel (personal or `VERCEL_TEAM_ID`), syncs `PUBLIC_GOOGLE_CLIENT_ID` and `PUBLIC_GA_MEASUREMENT_ID` to **Production** *before* triggering the build, binds both canonical and companion domains (with 308 redirect), writes DNS-only (`proxied: false`) `A`/`CNAME` records in Cloudflare, waits for `READY`, and probes public HTTPS `200`/`308`.
4. **Backend SSL Certificate**: Calls `POST SITE_DEPLOYMENTS_API_URL` (`Authorization: Bearer <SITE_DEPLOYMENTS_API_TOKEN>`, `{ register_domain, applicant_feishu_id }`, 16-minute timeout) and records `serviceDomain` and `taskId`.
   - **Non-Idempotent Guard**: Never blindly auto-retry if SSL times out or returns an error. If resuming other steps after an SSL timeout, pass `--skip-ssl`.
5. **Google Search Console**: Verifies `sc-domain:<apexDomain>` via Cloudflare DNS TXT (with propagation backoff retries), registers the property in Search Console, optionally shares Delegated Owner access with `GCP_OAUTH_ACCOUNT_EMAIL` if distinct from existing owners, and submits the live sitemap.
   - **Post-deploy verification (mandatory reporting)**: After sharing, the script re-reads the owner list and reports `shareStatus` (`shared_verified` / `already_owner` / `skipped` / `failed` + `shareError`). After sitemap submission it reads the sitemap back from Search Console and reports `sitemapVerified` + `sitemapState`. Always surface any `failed` / unverified result to the user — never report success when `sharedWith` is `null` but a share email was configured.
   - To retry only the GSC step (e.g. after fixing permissions), run the `gsc` subcommand below.

---

## Optional Subcommands & Resume Flags

- Resume without re-calling SSL API:
  ```bash
  node "<module-dir>/scripts/deploy-site.mjs" apply --project "<target-project>" --skip-ssl
  ```
- Run standalone SSL certificate deployment only:
  ```bash
  node "<module-dir>/scripts/deploy-site.mjs" ssl --domain "<apex-domain>"
  ```
- Run standalone GSC verification & sitemap submission only:
  ```bash
  node "<module-dir>/scripts/deploy-site.mjs" gsc --project "<target-project>"
  ```

---

## Step 3: Deliver Final Chinese Operations Receipt

Present the structured delivery summary clearly to the user:
- Canonical production URL + 308 companion redirect URL
- GitHub repository URL & commit SHA
- Vercel deployment status & ID
- GA4 Measurement ID (`G-XXXXXXXXXX`)
- GSC verification, optional shared operator email, and sitemap submission status
- Backend SSL `serviceDomain` and `taskId`
- Saved report path (`.site-workspace/deploy-report.json`)
