# Google Web OAuth Client Configurator

Configure Google Identity Services (`PUBLIC_GOOGLE_CLIENT_ID`) for the target Astro website without modifying its existing authentication UI (`POST /api/user/google/web-login` → `GET /api/user/info`), then pause at the mandatory human checkpoint before Phase B deployment.

Locate the directory containing this `instructions.md` (`<module-dir>`) and run scripts from `<module-dir>/scripts/`.

---

## Step 1: Inspect Resolved OAuth Target & Console URL

Run:
```bash
node "<module-dir>/scripts/save-client-id.mjs" --project "<target-project>" --inspect
```
This outputs exact JSON fields:
- `primaryKeyword` — exact **Name** to use for the Google Web OAuth Client (preserving original casing and spaces);
- `canonicalOrigin` — exact production HTTPS origin (preserving `www` or apex host, with no trailing slash or path);
- `gcpProjectId`, `gcpAccountEmail`, and direct `consoleUrl` (`https://console.cloud.google.com/auth/clients?project=<gcpProjectId>`);
- `authorizedJavaScriptOrigins` — fixed 3-item list:
  1. `http://localhost:3000`
  2. `http://localhost:3001`
  3. `<canonicalOrigin>`

---

## Step 2: Create or Reuse Web Application Client in Browser (Mandatory, Do Not Skip)

1. **Open `consoleUrl` directly in your browser tool** (Computer Use / Browser plugin in Codex, default built-in Browser subagent in Antigravity without external Chrome CDP setup, or Chrome DevTools MCP in Claude Code) and verify the active Google Cloud account (`gcpAccountEmail`) and project (`gcpProjectId`).
2. In **Google Auth Platform → Clients**:
   - First check existing clients against `existingClientId` or `primaryKeyword` + `canonicalOrigin`. If an existing **Web application** client already belongs uniquely to `<canonicalOrigin>`, reuse it, sync its **Name** to `primaryKeyword`, and ensure all 3 **Authorized JavaScript origins** exist. Never overwrite a client belonging to another domain.
   - If no matching client exists, click **Create client**:
     - **Application type**: `Web application`
     - **Name**: exact `primaryKeyword` (keep original casing and spaces)
     - **Authorized JavaScript origins**: add `http://localhost:3000`, `http://localhost:3001`, and `<canonicalOrigin>`
     - **Authorized redirect URIs**: leave empty (the Astro template uses Google Identity Services JS `callback` ID-token exchange and does not use OAuth redirect URIs).
3. **Submit directly, capture Client ID, and EXIT browser/Computer Use immediately**:
   - After verifying the account, project ID, client type, name, and 3 origins, click **Create** directly (if the browser harness itself pops a submit permission guard, request only that tool approval and immediately submit once granted).
   - Once Google displays the created confirmation / client detail view showing the public `*.apps.googleusercontent.com` Client ID and the 3 saved origins, **read the Client ID immediately and EXIT / release the Computer Use or browser session right away**—do **NOT** navigate back to the Clients list to re-open the client and do **NOT** linger in desktop/browser control mode while the operator waits.
   - Immediately return to the terminal to run Step 3 (`save-client-id.mjs` → `site-state.mjs checkpoint`).
   - Only hand off to the human user if Google explicitly blocks the browser with an interactive sign-in / 2FA security challenge that requires personal credentials. **Never leave `PUBLIC_GOOGLE_CLIENT_ID` empty silently.**

---

## Step 3: Save `PUBLIC_GOOGLE_CLIENT_ID` into Target `.env` & Trigger Checkpoint

1. Atomically write the verified Client ID into `<target-project>/.env`:
   ```bash
   node "<module-dir>/scripts/save-client-id.mjs" \
     --project "<target-project>" \
     --client-id "<verified-client-id>.apps.googleusercontent.com"
   ```
   - Confirms `<target-project>/.env` is untracked and git-ignored, preserves all other `.env` keys, and marks `stages.google_oauth` as `completed` in `.site-workspace/site-state.json`.

2. Trigger the mandatory Phase A human confirmation checkpoint (this gate rejects empty `PUBLIC_GOOGLE_CLIENT_ID`):
   ```bash
   node "<skill-dir>/scripts/site-state.mjs" checkpoint --project "<target-project>"
   ```
   Report local preview instructions, `PUBLIC_GOOGLE_CLIENT_ID`, and `api.appId` clearly to the user, and stop until they reply **`部署代码`**.
