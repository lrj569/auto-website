# Google Web OAuth Client Configurator

Configure Google Identity Services (`PUBLIC_GOOGLE_CLIENT_ID`) for the target Astro website without modifying its existing authentication UI (`POST /api/user/google/web-login` → `GET /api/user/info`), then pause at the mandatory human checkpoint before Phase B deployment.

Locate the directory containing this `instructions.md` (`<module-dir>`) and run scripts from `<module-dir>/scripts/`.

---

## Step 1: Run Automated Persistent-Chrome OAuth Configuration (Default & Preferred)

Run the bundled Playwright script directly — it launches the user's installed Google Chrome (`channel: 'chrome'`) with a persistent profile at `~/.web-skills/chrome-oauth-profile` (avoiding client browser-tool auto-approval blocks and avoiding Chromium downloads):

> **Important (Desktop GUI & Network Required)**: This script needs live network access, read/write access to `~/.web-skills/`, and a **visible desktop Chrome window** for Google Sign-In / 2FA. Always run it **outside any restricted/sandboxed shell** (with full host desktop & network permissions). Running it inside a sandboxed shell on Windows causes Chrome to launch without a visible desktop window (`MainWindowHandle = 0`) and hang silently waiting for login.

```bash
node "<module-dir>/scripts/create-oauth-client.mjs" --project "<target-project>"
```

What this script does automatically:
1. Inspects `.site-workspace/site-state.json`, `configs/generated-site.json`, and `<skill-dir>/.env` (falling back to `~/.web-skills/.env` only if unset) for `GCP_OAUTH_PROJECT_ID` and `GCP_OAUTH_ACCOUNT_EMAIL`.
2. If `<target-project>/.env` already contains a valid `PUBLIC_GOOGLE_CLIENT_ID` (and `--replace` was not passed), reuses it without opening Chrome.
3. Ensures lightweight `playwright-core` is installed in `~/.web-skills/tools/` (with `PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1`) on first run.
4. Opens real Google Chrome directly to `https://console.cloud.google.com/auth/clients?project=<gcpProjectId>&authuser=<gcpAccountEmail>&hl=en` (forcing English UI via `hl=en` and targeting `GCP_OAUTH_ACCOUNT_EMAIL` when configured):
   - **First run or expired session**: Chrome opens on Google Sign-In / 2FA. Tell the user clearly in Chinese: *「请在弹出的 Chrome 窗口中登录 Google 账号并完成两步验证，完成后不要关闭窗口，脚本会自动继续创建客户端。」* The script waits up to 5 minutes (`--login-timeout-ms` configurable) and automatically takes over as soon as Google Cloud Console loads.
   - **Google Cloud MFA/2SV enforcement screen**: If the account has not enabled 2-Step Verification yet and Google Cloud displays the MFA blocker page, the script does **not** abort — it prompts the user to click **Enable MFA / 启用 MFA**, configure 2SV, and refresh the page (without closing Chrome), then automatically resumes once Console access is unlocked.
   - **Subsequent runs**: The saved Chrome profile signs in automatically with zero user clicks.
5. Checks whether an existing **Web application** client uniquely matches `<canonicalOrigin>` (never overwrites a client belonging to another domain); otherwise creates a new **Web application** client with:
   - **Name**: exact `primaryKeyword` (preserving original casing and spaces)
   - **Authorized JavaScript origins**:
     1. `http://localhost:3000`
     2. `http://localhost:3001`
     3. `<canonicalOrigin>`
   - **Authorized redirect URIs**: empty
6. Extracts the generated `*.apps.googleusercontent.com` Client ID, closes Chrome automatically, atomically writes `PUBLIC_GOOGLE_CLIENT_ID` into `<target-project>/.env` (verifying `.env` is untracked and git-ignored), and marks `stages.google_oauth` as `completed`.

---

## Step 2: Trigger Mandatory Phase A Human Checkpoint

After Step 1 succeeds, immediately trigger the Phase A human confirmation checkpoint (this gate rejects empty or invalid `PUBLIC_GOOGLE_CLIENT_ID`):

```bash
node "<skill-dir>/scripts/site-state.mjs" checkpoint --project "<target-project>"
```

Report the local preview instructions, generated `PUBLIC_GOOGLE_CLIENT_ID`, and `api.appId` clearly to the user, and **stop** until they explicitly reply **`部署代码`**.

---

## Fallback (Only If Chrome Is Missing or Google Cloud Console UI Changed)

If `create-oauth-client.mjs` fails because Google Chrome is not installed or Google Cloud Console's DOM layout changed:
1. Run `node "<module-dir>/scripts/save-client-id.mjs" --project "<target-project>" --inspect` to print the exact `consoleUrl`, `primaryKeyword`, and 3 `authorizedJavaScriptOrigins`.
2. Give those exact values and the direct `consoleUrl` to the user (or use a browser tool if permitted) so they can copy-paste the Client ID back.
3. Once the `*.apps.googleusercontent.com` Client ID is obtained, save it atomically and run the checkpoint:
   ```bash
   node "<module-dir>/scripts/save-client-id.mjs" \
     --project "<target-project>" \
     --client-id "<verified-client-id>.apps.googleusercontent.com"
   node "<skill-dir>/scripts/site-state.mjs" checkpoint --project "<target-project>"
   ```
   **Never leave `PUBLIC_GOOGLE_CLIENT_ID` empty silently.**
