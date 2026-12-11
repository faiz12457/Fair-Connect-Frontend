# FairConnect frontend

React/Vite frontend with Axios requests and a Redux Toolkit global store. The implemented backend contract is in `CLAUDE_AUTH_HANDOFF.txt`.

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

Registration sends only `name`, `email`, `rollNo`, `department`, `password`, and boolean `agree`. Registration and verification never create a session. No JWT or authentication-status endpoint is assumed.

`src/lib/http.js` defines the shared Axios instance: 20-second timeout, JSON request body, content-type-aware response parsing, safe HTTP-status fallbacks for HTML errors, and no automatic retries. `src/lib/authApi.js` implements the route contract and coalesces in-flight submissions. Passwords and raw verification tokens stay out of Redux action payloads, Redux state, and browser storage in live mode. Processed verification tokens are removed from the visible URL.

Resends display the backend's generic message, which does not prove that an account exists or that mail was delivered. A successful resend starts a 60-second per-email countdown; registration does not start that countdown. Resend failures do not claim success. Registration failures offer recovery because the backend can commit a record before SMTP fails.

The backend currently has no login, recruiter registration, password reset, invitation, or dashboard APIs. Those flows display an unavailable state or remain behind the sign-in guard in live mode. They do not silently mutate demo data. The marketing page retains its illustrative dashboard previews.

## Redux

`src/store/store.js` exports the configured store, provided through React Redux in `src/main.jsx`.

- `domain`: existing fair, profile, recruiter, and administrator data shape. Empty in live mode pending backend endpoints.
- `session`: per-tab demo user ID. Always unauthenticated in live mode until a real login contract exists.
- `auth`: request statuses, pending verification email, and resend timestamps. Defined in `src/store/authSlice.js`.
- `theme`: selected and resolved color theme.

Existing `useStore`, `useSession`, and `actions` imports remain compatible; hooks now subscribe through React Redux, and demo mutations dispatch Redux actions. Demo persistence, migrations, domain events, and cross-tab synchronization are preserved. Live mode ignores existing demo data and sessions. Non-secret auth preferences use separate live/demo session-storage keys. Redux DevTools are disabled because optional demo records contain simulated credentials.

## Deploy

```powershell
npm.cmd test
npm.cmd run build
npm.cmd run preview
```

The production host must serve `index.html` for frontend routes such as `/verify-email`. Forward `/auth/*` to the backend before applying the SPA fallback. The Vite proxy applies to development/preview only; it is not bundled into `dist`. Alternatively, set `VITE_API_BASE_URL` to a backend origin at build time and enable CORS for the frontend origin on that backend. Set the backend's `FRONTEND_URL` to the actual frontend origin used in verification emails.

## Validation and remaining backend checks

Automated Vitest tests cover the Axios contract, HTML/JSON/network failures, schema validation, duplicate-submit prevention, React StrictMode verification, token URL removal, resend cooldown, no fabricated session, Redux subscriptions, demo cross-tab synchronization, and theme/print behavior. Tests mock the Axios transport; they do not send email.

Live checks on 2026-12-11:

- Backend `GET /`: HTTP 200, `Hello World!`.
- Empty-body requests through the Vite proxy to registration and verification: expected/actual HTTP 400, HTML responses.
- Empty-body resend through the proxy: expected/actual HTTP 400, JSON response.
- Chrome invalid verification link: safe error and resend input displayed; query token removed. This confirms the browser/proxy error path, not successful verification or email delivery.

The handoff's full database and SMTP checklist is still pending a confirmed isolated test database and a controlled UOL inbox. Successful registration, delivered email, token consumption/expiry/supersession, transaction records, and SMTP-failure recovery have not been validated against real records. Reliable controller-specific error messages also require backend JSON error middleware; the unchanged backend currently returns HTML for most failures.
