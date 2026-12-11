# Repository Guidelines

## Project Structure & Module Organization
FairConnect is a React frontend built with Vite, Redux Toolkit, and Tailwind CSS. `src/main.jsx` mounts the app and Redux provider; `src/app/router.jsx` defines navigation. Role-specific screens live in `src/pages/{public,student,recruiter,admin,super-admin}/`. Reuse components from `src/components/ui`, `shared`, and `domain`. Keep API clients, validation, and helpers in `src/lib/`, global state in `src/store/`, and demo seed data in `src/data/`. Global styles are in `src/index.css`; static assets belong in `public/`. `dist/` is generated output.

## Build, Test, and Development Commands
Use `npm.cmd` in PowerShell if execution policy blocks `npm`; other shells can use `npm`.

- `npm.cmd ci`: install dependencies from the lockfile.
- `Copy-Item .env.example .env.local`: create local configuration.
- `npm.cmd run dev`: start Vite, normally on port 5173.
- `npm.cmd run build`: generate the production bundle in `dist/`.
- `npm.cmd run preview`: serve the production bundle locally.
- `npm.cmd test`: run Vitest once.
- `npm.cmd run format`: format with oxfmt; review changes before committing.

The default API proxy expects a backend at `http://localhost:3000`.

## Coding Style & Naming Conventions
Follow existing JavaScript/JSX conventions: two-space indentation, single quotes, and omitted semicolons. Use PascalCase for component files (`ThemeToggle.jsx`), camelCase for functions and utilities, and `use` prefixes for hooks. The `@` alias resolves to `src/`. Keep shared HTTP behavior in `src/lib/http.js` and auth contracts in `src/lib/authApi.js`. No lint script is configured.

## Real API Integration
When integrating a real API into a module, remove that module's demo behavior in the same change. Remove its demo-mode branches, simulated responses, fake success states, and seed-data fallbacks, and delete demo data or helpers that are no longer used. The integrated module must use the real API even when `VITE_DEMO_MODE=true`; handle loading, empty results, and API errors explicitly instead of falling back to demo data. Preserve demo behavior only in modules that have not yet been integrated, and keep test mocks confined to tests.

## Testing Guidelines
Vitest uses jsdom; React Testing Library is installed. The configuration references `tests/setup.js`, but that file and test suites are currently absent. Restore setup before relying on test results. Add tests as `*.test.js` or `*.test.jsx`, covering changed behavior and mocked API failures. No coverage threshold is configured. Report build/test outcomes and distinguish mocked checks from live backend validation.

## Commit & Pull Request Guidelines
History mostly uses short action-oriented subjects, with occasional `docs:` prefixes; no strict convention is evident. Write focused subjects such as `Fix verification resend cooldown`. PRs should explain behavior changes, link relevant issues, list validation results or blockers, and include screenshots for UI changes.

## Security & Configuration
Never commit secrets or place credentials in `VITE_*` variables. Keep live access tokens in Redux memory and passwords out of persisted state. Enable simulated data only with `VITE_DEMO_MODE=true`. Restart Vite after environment changes.
