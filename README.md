# FairConnect frontend

React/Vite frontend with Axios requests and a Redux Toolkit global store. The current login contract is in `CODEX_LOGIN_FRONTEND_GUIDE.txt`, which supersedes the original auth handoff's login and CORS limitations.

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
| Sign in | `POST /auth/login` with Axios `withCredentials: true` |
| Request password reset | `POST /auth/forgot-password` with credentials |
| Emailed `/reset-password?token=...` link | `POST /auth/reset-password` with credentials, on form submission only |

Registration sends only `name`, `email`, `rollNo`, `department`, `password`, and boolean `agree`. Registration and verification never create a session. Login sends only the normalized email and unchanged password, accepts syntactically valid emails for all roles, and authenticates only after validating the returned access token and user.

`src/lib/http.js` defines the shared Axios instance: 20-second timeout, JSON request body, content-type-aware response parsing, safe HTTP-status fallbacks for HTML errors, and no automatic retries. `src/lib/authApi.js` implements the route contract and coalesces in-flight submissions. Passwords and raw verification tokens stay out of Redux action payloads, Redux state, and browser storage in live mode. Processed verification tokens are removed from the visible URL.

Resends display the backend's generic message, which does not prove that an account exists or that mail was delivered. A successful resend starts a 60-second per-email countdown; registration does not start that countdown. Resend failures do not claim success. Registration failures offer recovery because the backend can commit a record before SMTP fails.

The backend currently has no recruiter registration, invitation, or dashboard data APIs. Login redirects to the existing `/student`, `/recruiter`, `/admin`, or `/super-admin` route with a personalized account overview. The original demo dashboards require profile/fair data, so live route guards show the account overview until those APIs exist, rather than crashing on missing data or fabricating records. The marketing page retains its illustrative dashboard previews.

Password recovery is public, including with an existing session, and uses the configured backend in both live and demo mode. Forgot-password responses always show the same eligibility message and a 60-second UI cooldown. Reset validates a single 64-character lowercase hexadecimal token, matching passwords, at least 8 JavaScript code units, and at most 72 UTF-8 bytes. Success clears local auth and password fields and replaces the query string. No automatic POST retry occurs. Only recognized reset error messages are displayed; HTML, malformed JSON, and unknown errors use neutral recovery copy. The document uses a no-referrer policy. No analytics/error-reporting integration is currently configured; any future integration must exclude reset query strings and form contents.

Production hosting must serve `index.html` for direct visits and refreshes of `/forgot-password` and `/reset-password`, while preserving `/auth/*` backend routing. Backend `FRONTEND_URL` must match the frontend origin and generate links to this deployment. Use HTTPS for Secure refresh cookies; cross-site browser restrictions can still prevent cookie clearing. Live email delivery, token consumption, old/new password behavior, and cookie clearing have not been verified. The password-reset test run was stopped at the user's request after reporting one failure; no passing full-suite or build result is claimed.

Login errors use documented JSON messages when present and safe status-based fallbacks for HTML errors. A generic 403 does not imply an unverified account. Verification recovery is user-triggered and retains only the submitted email. Backend JSON error middleware is still needed to reliably distinguish verification from suspended/disabled accounts.

`src/lib/session.js` handles safe role-specific return paths, access-token expiry, and a scoped `protectedRequest` helper for future documented protected APIs. No protected endpoint is called yet. The access token and returned user live only in Redux memory; reload requires signing in again. Expiry (from JWT `exp`, with the configured `expiresIn` as fallback) and protected-request 401s clear local auth. JWT decoding is only an expiry aid, not signature verification.

There are no refresh, logout, or current-user endpoints. Sign out only clears frontend auth in this tab; it cannot revoke tokens or delete the HttpOnly refresh cookie. The browser manages that cookie. Deployed environments must use HTTPS; the backend always sets `Secure=true` and `SameSite=None`. Actual cookie acceptance must be inspected in browser developer tools, including during local development. No cookie acceptance or blocking has been verified for this login implementation.

## Redux

`src/store/store.js` exports the configured store, provided through React Redux in `src/main.jsx`.

- `domain`: existing fair, profile, recruiter, and administrator data shape. Empty in live mode pending backend endpoints.
- `session`: per-tab demo user ID, used only in demo mode.
- `auth`: in-memory live user, access token, expiry, request statuses, pending verification email, and resend timestamps. Defined in `src/store/authSlice.js`; only email/cooldown preferences are persisted.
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

The login implementation has not been built or tested, per the user's request to test it themselves. No live login, CORS, cookie, expiry, or role-navigation checks were run. The results below are historical checks of registration/verification before login was added. The old login-unavailable test expectation was updated to the new form but has not been run.

Automated Vitest tests cover the Axios contract, HTML/JSON/network failures, schema validation, duplicate-submit prevention, React StrictMode verification, token URL removal, resend cooldown, no fabricated session, Redux subscriptions, demo cross-tab synchronization, and theme/print behavior. Tests mock the Axios transport; they do not send email.

Live checks on 2026-12-11:

- Backend `GET /`: HTTP 200, `Hello World!`.
- Empty-body requests through the Vite proxy to registration and verification: expected/actual HTTP 400, HTML responses.
- Empty-body resend through the proxy: expected/actual HTTP 400, JSON response.
- Chrome invalid verification link: safe error and resend input displayed; query token removed. This confirms the browser/proxy error path, not successful verification or email delivery.

The handoff's full database and SMTP checklist is still pending a confirmed isolated test database and a controlled UOL inbox. Successful registration, delivered email, token consumption/expiry/supersession, transaction records, and SMTP-failure recovery have not been validated against real records. Reliable controller-specific error messages also require backend JSON error middleware; the unchanged backend currently returns HTML for most failures.
