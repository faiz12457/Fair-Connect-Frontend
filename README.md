# FairConnect frontend

React/Vite frontend with Axios requests and a Redux Toolkit global store. The current authentication contract is in `FRONTEND_AUTH_CODEX_GUIDE.md`.

## Run locally

```powershell
npm.cmd install
Copy-Item .env.example .env.local
npm.cmd run dev
```

The backend must already be running at `http://localhost:3000`. The default frontend port is 5173. `npm.cmd` avoids the PowerShell script-execution restriction on `npm.ps1`; other shells can use `npm`.

| Variable | Default | Purpose |
| --- | --- | --- |
| `VITE_API_BASE_URL` | Empty | Browser API origin or path prefix. Empty uses same-origin `/auth` requests. |
| `API_PROXY_TARGET` | `http://localhost:3000` | Vite development/preview proxy destination. Not exposed to the browser. |
| `VITE_DEMO_MODE` | `false` | Set to `true` explicitly to enable the old simulated dashboards and accounts. |

Restart Vite after changing environment variables. Never place database or SMTP credentials in frontend environment variables.

## Live routes

| Frontend flow | Axios request |
| --- | --- |
| Student sign-up | `POST /auth/register/student` |
| Emailed `/verify-email?token=...` link | `POST /auth/verify-email` |
| Request replacement verification email | `POST /auth/resend-verification-email` |
| Restore current user | `GET /auth/me` |
| Renew access token | `POST /auth/refresh-token` |
| Sign out / sign out on all devices | `POST /auth/logout` / `POST /auth/logout-all` |
| Sign in | `POST /auth/login` with Axios `withCredentials: true` |
| Request password reset | `POST /auth/forgot-password` with credentials |
| Emailed `/reset-password?token=...` link | `POST /auth/reset-password` with credentials, on form submission only |

Registration sends only `name`, `email`, `rollNo`, `department`, `password`, and boolean `agree`. Registration and verification never create a session. Login sends only the normalized email and unchanged password, accepts syntactically valid emails for all roles, and authenticates only after validating the returned access token and user.

`src/lib/http.js` defines separate public and protected Axios clients with a 20-second timeout, credentials, backend URL restrictions, and safe fallbacks for HTML errors. Public auth requests never refresh automatically. Protected requests check JWT expiry with a 30-second margin and share one in-flight refresh per tab; protected 401s replay once, while resource 403s and network errors never replay. `src/lib/authApi.js` implements the route contract and coalesces in-flight submissions. Passwords and raw verification tokens stay out of Redux action payloads, Redux state, and browser storage in live mode. Processed verification tokens are removed from the visible URL.

Resends display the backend's generic message, which does not prove that an account exists or that mail was delivered. A successful resend starts a 60-second per-email countdown; registration does not start that countdown. Resend failures do not claim success. Registration failures offer recovery because the backend can commit a record before SMTP fails.

The backend currently has no recruiter registration, invitation, or dashboard data APIs. Login redirects to the existing `/student`, `/recruiter`, `/admin`, or `/super-admin` route with a personalized account overview. The original demo dashboards require profile/fair data, so live route guards show the account overview until those APIs exist, rather than crashing on missing data or fabricating records. The marketing page retains its illustrative dashboard previews.

Password recovery is public, including with an existing session, and uses the configured backend in both live and demo mode. Forgot-password responses always show the same eligibility message and a 60-second UI cooldown. Reset validates a single 64-character lowercase hexadecimal token, matching passwords, at least 8 JavaScript code units, and at most 72 UTF-8 bytes. Success clears local auth and password fields and replaces the query string. No automatic POST retry occurs. Only recognized reset error messages are displayed; HTML, malformed JSON, and unknown errors use neutral recovery copy. The document uses a no-referrer policy. No analytics/error-reporting integration is currently configured; any future integration must exclude reset query strings and form contents.

Production hosting must serve `index.html` for direct visits and refreshes of `/forgot-password` and `/reset-password`, while preserving `/auth/*` backend routing. Backend `FRONTEND_URL` must match the frontend origin and generate links to this deployment. Use HTTPS for Secure refresh cookies; cross-site browser restrictions can still prevent cookie clearing. Live email delivery, token consumption, old/new password behavior, and cookie clearing have not been verified.

Login errors use documented JSON messages when present and safe status-based fallbacks for HTML errors. A generic 403 does not imply an unverified account. Verification recovery is user-triggered and retains only the submitted email. Backend JSON error middleware is still needed to reliably distinguish verification from suspended/disabled accounts.

`src/lib/session.js` handles startup through /auth/me, safe role-specific return paths, retryable connection errors, logout, logout-all, and cross-tab auth updates. Access JWTs use the localStorage key `accessToken` as required by the current guide; refresh JWTs remain exclusively in the backend HttpOnly cookie. Only finite numeric JWT `exp` claims determine client expiry. Decoding does not verify signatures or establish roles; UI allowlists use /auth/me identity.

Logout blocks silent restoration, clears local identity even on server failure, and reports cookie-clearing failures with retry UI on the login page. Logout-all obtains a usable Bearer token first and only reports success after backend confirmation; failed global logout requires signing in again to retry. Generation checks discard stale authentication results and queued protected requests. Cookie-changing login/refresh/logout calls are serialized within each tab. Tabs share token/logout changes via storage events, not a cross-tab refresh lock.

Current-device logout removes browser credentials; copied JWTs may remain valid until expiry or backend invalidation. Logout-all and password reset increment tokenVersion. Refresh tokens are not single-use. Verify actual cookie delivery over HTTPS with the real backend, exact FRONTEND_URL, credentialed CORS, and the deployed cookie attributes.

## Redux

`src/store/store.js` exports the configured store, provided through React Redux in `src/main.jsx`.

- `domain`: existing fair, profile, recruiter, and administrator data shape. Empty in live mode pending backend endpoints.
- `session`: per-tab demo user ID, used only in demo mode.
- `auth`: current user, bootstrap status, connection/logout errors, request statuses, pending verification email, and resend timestamps. Tokens and passwords are not copied into Redux. Email/cooldown preferences use sessionStorage; the access JWT uses localStorage.
- `theme`: selected and resolved color theme.

Existing `useStore`, `useSession`, and `actions` imports remain compatible; hooks now subscribe through React Redux, and demo mutations dispatch Redux actions. Demo persistence, migrations, domain events, and cross-tab synchronization are preserved. Live mode ignores existing demo data and sessions. Non-secret auth preferences use separate live/demo session-storage keys. Redux DevTools are disabled because optional demo records contain simulated credentials.

## Deploy

```powershell
npm.cmd test
npm.cmd run build
npm.cmd run preview
```

The production host must serve `index.html` for frontend routes such as `/verify-email`. Forward `/auth/*` to the backend before applying the SPA fallback. The Vite proxy applies to development/preview only; it is not bundled into `dist`. Alternatively, set `VITE_API_BASE_URL` to the backend origin at build time (without adding `/auth`, which is included in each request path). The backend now supports credentialed CORS: its `FRONTEND_URL` must exactly match the frontend origin, including scheme and port, and also controls verification links.

## Validation and remaining backend checks

Run `npm.cmd test` for mocked authentication and route-guard checks, and `npm.cmd run build` for the production build. Tests do not contact the backend or verify browser cookie policy.

Real-browser HTTPS verification remains required for login cookie delivery, refresh renewal, current-device cookie clearing, logout-all revocation, CORS, and account recovery email delivery. The repository does not provide a controlled backend account or HTTPS test environment.
