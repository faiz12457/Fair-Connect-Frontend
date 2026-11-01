# FairConnect: useFormik + Yup validation and React Toastify

## What the audit found
- Stack: Vite 8, React 19, react-router 8, Tailwind v4 (`@theme` tokens in `src/index.css`), lucide-react, motion. The formatter is `pnpm format` (oxfmt). Formik, Yup, and React Toastify are not installed yet.
- Toasts: a homemade queue in `src/store/store.js` (`toast`, `dismissToast`, `useToasts` with `useSyncExternalStore` and `setTimeout`, default 5000 ms). The `Toaster` renderer is in `src/components/ui/index.jsx` (lines ~530–558). It is mounted once at `src/app/router.jsx:77`. 31 files call `toast(...)`. `useToasts` and `dismissToast` are used only by `Toaster`.
- Shared controls in `src/components/ui/index.jsx`:
  - `Field({label,hint,error,required,htmlFor})` is a visual wrapper.
  - `Input`, `Textarea`, and `Select` pass extra props through.
  - `Checkbox` and `Switch` call `onChange(boolean)`.
  - `SkillInput` calls `onChange(array)`.
- Manual validation found in: Login, RegisterStudent, RegisterRecruiter, ForgotPassword, Onboarding, Account, JobEditor, StallProfile, Team, FairWizard, UniversitySettings.
- Also to check: ProfileEdit, Companies (reject reason), ScheduleModal, Interviews, Settings, FairDetail, Stalls, Students, Users, Scan and CheckIn (code entry).

## 1. Dependencies
`pnpm add formik yup react-toastify`. No other libraries.

## 2. Shared form helpers: `src/lib/form.js`
- `fieldError(formik, name)` reads touched and error state with Formik's `getIn`, so nested paths work.
- `inputProps(formik, name, { id })` returns `{ id, name, value, onChange, onBlur, 'aria-invalid', 'aria-describedby' }`.
- `boolProps(formik, name)` is for `Checkbox` and `Switch`. Its `onChange(v)` calls `setFieldValue(name, v)` and then `setFieldTouched(name, true, false)`.
- `arrayProps(formik, name)` does the same for `SkillInput` and chip arrays.
- `validateStep(formik, stepFields)`:
  - Calls `formik.validateForm()`.
  - Marks only the active step's fields as touched, using `setTouched` with merged values.
  - Returns true when none of those fields has an error.
- `firstInvalidStep(errors, stepFieldMap)` returns the index of the first step that has an error.
- Small change to `Field`: when both `error` and `htmlFor` are set, the error text gets `id={htmlFor + '-error'}`, so `aria-describedby` can point to it. Nothing changes visually.

## 3. Reusable schemas: `src/lib/schemas.js`
Every rule is copied from the current code, so behavior does not change.

Shared pieces:
- `email`
- `password8`
- `cgpa(min)`: 0–4; Onboarding requires a value above 0
- `optionalUrl`: accepts `company.com`; empty is allowed
- `optionalPhone`
- `ROLL_RE`: the exact regex from RegisterStudent
- `PERSONAL_DOMAINS`: the list from RegisterRecruiter
- `DOMAIN_RE`: the regex from UniversitySettings

Factories for schemas that depend on dynamic values:
- `studentRegisterSchema(domains)`
- `recruiterRegisterSchema`
- `onboardingSchema` plus `ONBOARDING_STEP_FIELDS`
- `fairSchema()` plus `FAIR_STEP_FIELDS`
- `jobSchema`
- `stallSchema`
- `inviteSchema(users)`
- `universitySchema`
- `domainSchema(existing)`
- `rejectSchema`
- `passwordChangeSchema(currentPassword)`
- `profileSchema`

## 4. Form migrations
All forms use `useFormik` and `noValidate`. Formik's `<Formik>` and `<Field>` components are never used.

- **Login**
  - Email and password schema.
  - Credential, suspended, and unverified results from `actions.login` go into `helpers.setStatus` and show in the existing error banner.
  - Demo-account buttons keep their current direct login path.
  - Return-URL validation and redirects stay unchanged.
- **RegisterStudent**
  - Schema is built from `s.university.domains`, so the domain list stays dynamic.
  - The roll number is uppercased in `onSubmit`.
  - Duplicate-account errors from the action go to `setFieldError('email', r.message)`.
  - The agreement checkbox uses `boolProps`.
  - Navigation to the verify page is unchanged.
- **RegisterRecruiter**
  - Required fields, a corporate-email test, and a website test that accepts `company.com`.
  - Action errors go to `setFieldError('email', ...)`.
- **ForgotPassword**
  - Yup email validation with an inline error.
  - `sent` stays as plain UI state, not form state.
  - The privacy-conscious message stays the same.
- **Onboarding**
  - One form covers all six steps, including nested `fyp.*` and `links.*` paths.
  - Continue runs `validateStep`.
  - Final submit validates everything. On failure it calls `setStep(firstInvalidStep(...))`.
  - Skip for now moves forward only on optional steps.
  - `SkillInput` and `ResumeUploader` use `setFieldValue`.
- **ProfileEdit**
  - Initial values come from the student record.
  - `formik.dirty` drives the existing `useBlocker` and unsaved-changes warning.
  - Discard calls `resetForm`.
  - Submit keeps the rule that changing CGPA sets verification back to pending, and keeps the existing toast.
- **Account**
  - The demo check that the current password matches `user.password` becomes a Yup test.
  - The new password needs at least 8 characters.
  - On success: `resetForm`, then the existing toast.
- **JobEditor**
  - Title is required.
  - Skills need at least one.
  - Minimum CGPA is 0–4.
  - Departments need at least one; the chips use `setFieldValue`.
  - Description needs at least 30 characters.
  - Capacity is an integer, at least 1.
  - Numbers are converted in submit, so actions still receive numbers.
  - Status buttons call `setFieldValue('status', x)`, then `submitForm()`.
- **StallProfile**
  - Industry and city are required; About needs at least 40 characters.
  - Dirty state comes from `formik.dirty`.
- **Team** (invite modal)
  - Name is required; email must be valid.
  - The duplicate-user check is a Yup test.
  - The footer button submits through `form="invite-form"`.
  - Closing the modal calls `resetForm`.
- **FairWizard** (5 steps)
  - The step field map follows the current `validate(i)`.
  - Cross-field tests:
    - The date is in the future.
    - The end time is after the start time.
    - The opening date is on or before the closing date, and the closing date is on or before the fair date.
    - The stall count is 4–60.
    - The weights total 100.
  - Nested `policy.*` and the sliders use `setFieldValue`.
  - Create re-validates every step, jumps to the first invalid one, and then calls `actions.createFair()`.
- **UniversitySettings**
  - Main form: name, short name, contact email, and at least one domain.
  - Adding a domain uses a tiny second `useFormik` with a domain regex test and a not-already-added test. On submit it pushes the domain with `main.setFieldValue('domains', ...)`.
  - Removing a domain also uses `setFieldValue`.
- **Companies**: the reject-reason modal uses `useFormik`, requires at least 5 characters, and shows the error inline.
- **ScheduleModal, Interviews, Settings, FairDetail, Stalls, Students, Users, Scan, CheckIn**
  - Read each one first.
  - Migrate only submitted inputs that already have validation or a required value.
  - Search and filter inputs stay as `useState`.

## 5. Toast adapter (React Toastify)
- **`src/lib/toast.jsx`** exports `toast(input)`.
  - Normalizes a string or object to `{ title, description, tone = 'default', duration = 5000, action }`.
  - Calls Toastify's `toast(({ closeToast }) => <CustomToast {...t} closeToast={closeToast} />, { type, autoClose: duration, icon: false, closeButton: false, className: 'fc-toast fc-toast--' + tone })` and returns the id.
  - Tone mapping:
    - success → `success`
    - danger → `error`
    - warning → `warning`
    - info, ai, and default → `info` or `default`, each with its own class
  - Does not import the store.
- **`src/components/shared/CustomToast.jsx`** renders:
  - A Lucide icon per tone: CircleCheck, CircleX, TriangleAlert, Info, Sparkles, Bell
  - Title and an optional description
  - An optional action button that runs `action.onClick()`, then `closeToast()`
  - A close button with `aria-label="Dismiss"`
- **`src/store/store.js`**: remove the queue, the timers, `dismissToast`, and `useToasts`, then add `export { toast } from '@/lib/toast'`. All 31 call sites keep working unchanged.
- **`src/components/ui/index.jsx`**: remove `Toaster` and the store/icon imports it no longer needs.
- **`src/app/router.jsx`**:
  - Replace `<Toaster />` with one `<ToastContainer position="top-right" autoClose={5000} newestOnTop pauseOnHover pauseOnFocusLoss closeOnClick={false} draggable={false} limit={5} />`.
  - Import the Toastify CSS once here. Use `react-toastify/dist/ReactToastify.css`; if v11 rejects that path, fall back to `react-toastify/ReactToastify.css`.
- **`src/index.css`**: `.fc-toast*` styles.
  - White card, `border-line`, `rounded-xl`, `shadow-raised`, Inter font.
  - Progress bar in the tone colour; brand `#2563eb` by default.
  - Full width with small margins on mobile.
  - `prefers-reduced-motion` turns off the animations.

## 6. Verification
1. `pnpm build`.
2. `pnpm exec oxfmt <changed files>`.
3. Repository searches:
   - `rg "useToasts|dismissToast|Toaster|setErr\(|<Formik|<Field.*formik"` should return nothing outside the intended places.
   - `rg "ToastContainer"` should match only `router.jsx`.
4. `git diff` review for unintended changes.
5. Preview checks:
   - Login: empty fields, bad credentials, unverified account
   - Both registration forms
   - Onboarding step gating and Skip for now
   - JobEditor
   - FairWizard step jumping
   - Adding an invalid or duplicate domain
   - Every toast tone, including actions and the 2000/2500 ms durations

Only results that actually ran will be reported.

## Non-goals
- No backend, store, or data-shape changes.
- No visual redesign beyond toast styling.
- Password reset and password change stay demo-only.
