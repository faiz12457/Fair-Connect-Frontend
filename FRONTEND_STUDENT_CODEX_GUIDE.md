# Codex guide: implement the FairConnect student frontend

This document is a complete implementation brief for Codex working in the **frontend repository**. The backend APIs already exist. Build the frontend integration, not another backend.

## 1. Objective and scope

Implement:

1. View the authenticated student's complete profile.
2. Edit permitted profile information.
3. Complete initial onboarding.
4. Update privacy settings.
5. Upload or replace a PDF resume.
6. Download the saved resume through a temporary signed link.


Reuse the frontend's framework, language, router, components, styling, forms, HTTP client, authentication state, cache, and test tools. Do not migrate frameworks, introduce duplicate libraries, or convert JavaScript to TypeScript. If the app already uses TypeScript, follow its conventions and type the API contracts.

Do not implement recruiter/public profiles, fair management, QR sharing, jobs, AI analysis, account deletion, or resume deletion. There is no resume delete endpoint. Cloudinary credentials and upload signing belong exclusively to the backend.

Complete implementation and verification, not just a plan or static mockup.

## 2. Inspect before editing

Read the frontend AGENTS.md and package manifest. Inspect routes, student dashboard/layout, navigation, API configuration, HTTP interceptors, auth initialization, login/refresh/logout, role guards, cache/store, reusable forms, dialogs, toasts, accessibility conventions, and tests.

Report the existing architecture and intended file changes before implementation. Extend existing student pages instead of creating competing screens. Preserve working authentication and unrelated UI.

This backend repository has no frontend app. Example frontend paths in this guide are suggestions, not existing files.

## 3. Backend URL and authentication

Use the existing public backend origin configuration, for example `http://localhost:3000` locally. Inspect whether the HTTP client's base URL already includes a prefix.

| Area | Prefix |
| --- | --- |
| Authentication | `/auth` |
| Student features | `/api/v1/students` |

Do not invent `/api/v1/auth` or double `/api/v1` in paths.

Every student endpoint requires `Authorization: Bearer <accessToken>`. The backend checks the **current database role**, active status, verified email, and tokenVersion. Only `student` is allowed; recruiter, admin, and super_admin receive 403. Client guards improve UX but do not replace backend authorization.

Reuse the existing auth abstraction. The backend's documented integration stores the access token in `localStorage.accessToken`; inspect and preserve the frontend's actual implementation rather than adding independent token handling in each component. In SSR apps, browser storage access must remain inside the existing client-side boundary.

Refresh requirements:

- POST `/auth/refresh-token` uses the HttpOnly cookie. Send browser credentials (`credentials: "include"` or existing equivalent), not a refresh token read by JavaScript.
- Login must also permit the refresh cookie to be accepted. Cookies are Secure, HttpOnly, SameSite=None; verify browser operation under compatible HTTPS, separately from Postman.
- Browser Origin must match backend FRONTEND_URL. Do not manually set Origin. Non-browser calls without Origin require `X-CSRF-Protection: 1`; this cannot bypass an untrusted Origin.
- On a protected 401, use one shared refresh promise for concurrent requests and replay each request at most once. Do not recursively intercept refresh with the same refresh flow.
- Rebuild multipart FormData from the retained File if needed for authenticated replay. A real 401 happens before the upload middleware runs.
- Do not refresh on 403, validation failures, upload failures, or ordinary 5xx errors.
- Definitive refresh 401/403 or a repeated protected-request 401 ends the session. A temporary network/refresh 5xx should show a recoverable connection error, not automatically erase the session as invalid credentials.
- On logout/account switch, clear private profile cache, drafts, and signed URLs. Cancel or ignore stale requests so the previous user's data cannot repopulate the new session.

Never send your API Authorization header to Cloudinary download URLs.

## 4. Exact endpoint contracts

All successful responses below use HTTP **200**.

| Method | Full path | Request | Response `data` |
| --- | --- | --- | --- |
| GET | `/api/v1/students/me` | No body | `{ profile }` |
| PATCH | `/api/v1/students/me` | Profile JSON patch | `{ profile }` |
| POST | `/api/v1/students/me/onboarding` | Profile JSON, possibly `{}` | `{ profile }` |
| PATCH | `/api/v1/students/me/privacy` | Privacy JSON patch | `{ privacy }` |
| POST | `/api/v1/students/me/resume` | One multipart file named `resume` | `{ resume, download }` |
| GET | `/api/v1/students/me/resume` | No body | `{ resume, download }` |

Success envelope:

```json
{
  "statusCode": 200,
  "success": true,
  "message": "Student profile retrieved successfully",
  "data": { "profile": {} }
}
```

The empty object illustrates the envelope only. Actual profile responses contain the full saved document. Other success messages are Student profile updated successfully, Student onboarding completed successfully, Student privacy updated successfully, Student resume uploaded successfully, and Student resume retrieved successfully. Use status/success/data, not message matching, to determine success.

Student error examples:

```json
{
  "statusCode": 400,
  "success": false,
  "message": "semester must be an integer from 1 to 8.",
  "errors": []
}
```

```json
{
  "statusCode": 400,
  "success": false,
  "message": "Student profile validation failed.",
  "errors": [
    { "path": "department", "message": "Path `department` is required." }
  ]
}
```

Map structured field errors only to recognized fields. Show general errors and immutable-field errors near the form. Authentication/proxy errors may be non-JSON: normalize them safely instead of assuming every error is JSON or injecting returned HTML.

With fetch, parsed JSON is the envelope. With conventional Axios, `response.data` is the envelope and `response.data.data` is the feature payload. Existing interceptors may already unwrap it. Inspect and unwrap exactly once.

## 5. Profile response and display

Illustrative `data` payload:

```json
{
  "profile": {
    "_id": "507f1f77bcf86cd799439012",
    "userId": "507f1f77bcf86cd799439011",
    "name": "Faiz Rizvi",
    "email": "student@uol.edu.pk",
    "phone": "",
    "rollNo": "BSCS-F21-118",
    "department": "BSCS",
    "batch": "Fall 2021",
    "semester": 1,
    "cgpa": 0,
    "skills": [],
    "fyp": { "title": "", "abstract": "", "stack": [], "supervisor": "" },
    "certifications": [],
    "links": { "github": "", "linkedin": "", "portfolio": "" },
    "resume": null,
    "bio": "",
    "privacy": { "showCgpa": true, "showLinks": true, "hiddenFairs": [] },
    "bookmarks": [],
    "onboarded": false,
    "createdAt": "2026-12-11T00:00:00.000Z",
    "updatedAt": "2026-12-11T00:00:00.000Z"
  }
}
```

Extra database metadata such as `__v` may appear. Ignore it for editing; never forward the entire response to PATCH.

Email, roll number, and department are read-only. Use Student profile name for student profile UI. Changing Student.name does **not** synchronize User.name returned by authentication; do not falsely update auth state as though the backend did that.

Owners can see their own CGPA and links even when privacy switches are off. Do not hide those values from their own editing form.

Distinguish loading, ready, forbidden, missing profile, and recoverable error states. Registration already creates the profile. A profile 404 is an account-data problem, not permission to create another profile or rerun registration automatically.

## 6. Editable fields and validation

| Field | Valid input | Clearing |
| --- | --- | --- |
| name | Trimmed nonempty string | Cannot clear |
| phone | String of 7-15 digits, optional leading `+` | Empty string |
| batch | String, not restricted to year-only format | Empty string |
| semester | Integer 1-8 | Omit when unchanged; no null/empty string |
| cgpa | Finite JSON number 0-4 | Omit when unchanged; no null/empty string |
| skills | Array of nonempty trimmed strings | `[]` |
| certifications | Array of nonempty trimmed strings, not objects/files | `[]` |
| bio | String | Empty string |
| fyp.title | String in nested fyp object | Empty string |
| fyp.abstract | String in nested fyp object | Empty string |
| fyp.stack | Array of nonempty trimmed strings | `[]` |
| fyp.supervisor | String in nested fyp object | Empty string |
| links.github | HTTP/HTTPS URL without credentials | Empty string |
| links.linkedin | HTTP/HTTPS URL without credentials | Empty string |
| links.portfolio | HTTP/HTTPS URL without credentials | Empty string |

- Preserve semester **1-8**; do not expand it to 10/12.
- Backend trims strings. Keep phone as text so leading zeros and `+` survive. Examples: `03001234567`, `+923001234567`. Spaces/dashes/letters are rejected.
- Numeric inputs may be strings while editing. Validate first, convert on submission. Check blank input before Number conversion because `Number("")` is zero. Do not truncate fractions with parseInt.
- Zero CGPA is valid. Preserve false, zero, empty strings, and empty arrays in patches; do not filter using truthiness.
- Do not invent mandatory phone, skills, FYP, resume, or other optional fields. No profile string maximum lengths are defined by this API.
- URLs need not use particular hosts. Reject non-HTTP(S) protocols and embedded username/password. Render text safely and use appropriate noopener/noreferrer for external links.
- Null is not a clearing value.

Forbidden profile fields include `_id`, userId, email, rollNo, department, role, status, password, emailVerified, emailVerifiedAt, tokenVersion, studentId, resume, privacy, bookmarks, onboarded, timestamps, and `__v`. Unknown fields are rejected. Resume/privacy have their own endpoints.

## 7. Profile editing and patch construction

Keep a saved baseline and a separate draft. Use existing components for identity, academics, skills, FYP, certifications, links, and bio. Construct payloads from an explicit whitelist, preferably only changed fields.

Example PATCH:

```json
{
  "phone": "03001234567",
  "semester": 7,
  "cgpa": 3.4,
  "skills": ["JavaScript", "React"],
  "fyp": { "title": "FairConnect", "stack": ["Node.js"] },
  "links": { "portfolio": "https://example.com" },
  "bio": "Computer Science student interested in software engineering."
}
```

Send nested objects, not dotted keys or MongoDB operators. Omitted nested siblings are preserved. Arrays replace the entire array rather than append.

Disable Save for no changes/invalid input. Normal PATCH rejects `{}` and nested-only no-ops such as `{ "fyp": {} }`. Cancel restores the saved baseline.

On success, use returned `data.profile` as authoritative state, update cache/baseline, clear dirty status, and show success without reloading the page. Preserve drafts on failure. Prevent pending responses or background refetches from overwriting edits made after submission: either disable the relevant inputs while saving or reconcile those later edits explicitly.

Serialize mutations from profile/privacy/resume panels, or reconcile concurrent responses carefully. A stale full-profile response must not overwrite newer resume/privacy metadata. Different endpoints return different payload shapes.

There is no general profile version-conflict API. Two tabs changing the same field can overwrite one another. Partial patches reduce unrelated overwrites; do not promise general conflict detection.

## 8. Onboarding

Read `profile.onboarded` after authenticated profile loading. If false, show onboarding or a clear Complete profile entry point consistent with existing routes. A suggested route is `/student/onboarding` only if it fits the app.

- Prefill from the existing profile and reuse profile fields/validation.
- Submit permitted JSON to POST `/api/v1/students/me/onboarding`.
- An explicit `{}` is valid: registration already supplies required name, email, rollNo, department, and userId. An absent body is not equivalent to `{}`.
- Do not require optional fields or a resume to finish. Do not send `onboarded: true`.
- Only set completed state after successful server response or a subsequent confirming GET.
- Update cache from `data.profile`, then navigate to the existing student dashboard/profile.
- Never create another profile or call registration as part of onboarding.

Example body:

```json
{ "semester": 7, "skills": ["JavaScript"], "bio": "Interested in software engineering." }
```

A duplicate/concurrent completion returns 409. Refetch profile. If already onboarded, continue using its saved state; the second request's draft was not necessarily applied. Offer normal editing if the student wants to apply it.

A missing profile returns 404. Invalid required stored identity data returns 400; display an account-data issue rather than asking the user to edit blocked fields.

If a resume card appears during onboarding, its upload is a separate operation. Uploading does not complete onboarding; completing onboarding does not upload a selected file. Do not present separate operations as a single transaction.

## 9. Privacy

PATCH `/api/v1/students/me/privacy` accepts top-level fields:

```json
{
  "showCgpa": false,
  "showLinks": true,
  "hiddenFairs": ["507f1f77bcf86cd799439011"]
}
```

- Do not wrap inside `{ privacy: ... }` or include other profile fields.
- Switch values must be actual booleans, not strings/numbers.
- hiddenFairs is an array of 24-character hexadecimal ObjectId strings.
- Omitted settings are preserved. `hiddenFairs: []` explicitly clears the list.
- Response `data` contains `{ privacy }`; merge into existing profile state rather than replacing profile with this object.
- Prefer explicit Save or prevent out-of-order toggle writes. Roll back optimistic changes on failure if that is the existing UI pattern.
- Show labels such as Show CGPA and Show profile links. Describe saved visibility preferences without implying public or QR sharing is already implemented.

No fair-list/discovery endpoint exists in this scope. Do not invent fake fair options or require users to paste database IDs. If the frontend already has an authorized real fair-list integration, map selections to its IDs. Otherwise preserve hiddenFairs and omit it when saving the two switches. Report the fair-selector dependency as unavailable.

## 10. Resume upload and replacement

POST `/api/v1/students/me/resume` takes multipart/form-data with exactly one file field named **resume**. No text fields, user IDs, Cloudinary options, or additional files.

Limits:

- PDF only: case-insensitive `.pdf` extension and MIME `application/pdf`.
- Maximum **5,242,880 bytes (5 MiB)**; backend messages label this 5 MB.
- Backend checks PDF header/end marker. These are basic format checks, not malware scanning or full document parsing.
- Re-upload replaces the current managed resume. There is no delete endpoint.

UI flow:

1. Display existing filename, formatted size, upload date, Download, and Upload/Replace. Handle resume null or legacy Mixed values without crashing.
2. Provide a labeled `accept="application/pdf,.pdf"` input. Optional drag/drop must retain keyboard access to a normal picker.
3. Validate one file, nonzero size, size limit, extension, and MIME. Browsers may provide an empty MIME: show a useful validation message instead of relabeling arbitrary content as PDF.
4. Show selection name/size and require explicit Upload/Replace. Keep File in memory, not localStorage or JSON.
5. Build FormData with exactly `form.append("resume", file, file.name)`.
6. Let the browser generate Content-Type and boundary. Remove inherited application/json headers; do not manually set a bare multipart/form-data header.
7. Prevent duplicate submissions. Use actual upload progress only if the existing transport supports it; otherwise show indeterminate progress.
8. On success, merge `data.resume` into profile cache and clear selection/input. Keep `data.download` ephemeral.
9. On failure, preserve current saved metadata and selected file for a deliberate retry. Allow reselecting the same filename.

Do not auto-retry uploads on network failures, 409, 500, or 502; there is no upload idempotency key. The single controlled replay after an actual authentication 401 is different because authorization rejected that request before uploading.

A timeout/cancellation does not guarantee rollback. On uncertain upload failure or 500, refetch current resume/profile before offering another upload. On 409, refetch and explain that the profile/resume changed; let the student choose whether to replace it.

## 11. Resume responses and downloads

Both upload and GET `/api/v1/students/me/resume` return this shape (illustrative values):

```json
{
  "statusCode": 200,
  "success": true,
  "message": "Student resume uploaded successfully",
  "data": {
    "resume": {
      "provider": "cloudinary",
      "publicId": "student-resumes/generated-id.pdf",
      "url": "https://res.cloudinary.com/example/raw/authenticated/v123/student-resumes/generated-id.pdf",
      "resourceType": "raw",
      "type": "authenticated",
      "mimeType": "application/pdf",
      "originalName": "resume.pdf",
      "size": 12345,
      "uploadedAt": "2026-12-11T00:00:00.000Z"
    },
    "download": {
      "url": "https://api.cloudinary.com/v1_1/example/raw/download?...signed-parameters...",
      "expiresAt": "2026-12-11T00:05:00.000Z"
    }
  }
}
```

`resume.url` is protected metadata, **not a public download link**. Use `download.url`. Do not construct/sign URLs in the browser.

Recommended flow:

1. On Download click, call authenticated GET `/api/v1/students/me/resume` for a fresh link.
2. Reconcile metadata if the saved resume changed.
3. Offer/activate a normal HTTPS link using download.url with no API Authorization header. A two-step Download -> Open download link UI avoids popup blockers after asynchronous work.
4. Do not assume window.open after an awaited request will be allowed. Handle popup blocking if using that pattern.
5. Do not use the authenticated API client to fetch the Cloudinary URL. Cross-origin blob fetching may require separate CORS support; an HTML download attribute alone does not guarantee cross-origin filename handling.
6. Links expire approximately five minutes after issuance; use expiresAt and request fresh links when needed. Do not persist signed URLs in localStorage, service workers, analytics, or share UI.

Anyone holding the signed link can use it until expiry. It is a temporary credential, not a permanent public link. There is no recruiter sharing action in this scope. A resume 404 can also indicate a missing profile; reconcile it with profile state before showing an empty card.

## 12. API service and state design

Keep requests in the existing API layer. Suggested organization, only if it fits the frontend:

```text
src/api/studentApi.js
src/features/student/profileValidation.js
src/features/student/profilePayload.js
src/features/student/StudentProfilePage.jsx
src/features/student/StudentProfileForm.jsx
src/features/student/StudentOnboardingPage.jsx
src/features/student/StudentPrivacyPanel.jsx
src/features/student/StudentResumeCard.jsx
```

The following reference uses an **abstract adapter**, not a library API. Implement requestEnvelope using the existing authenticated transport. It returns the parsed backend envelope, serializes JSON/FormData correctly, supports cancellation, and retains the shared refresh behavior.

```js
export function createStudentApi(requestEnvelope) {
  const root = "/api/v1/students/me";
  async function data(path, options) {
    const envelope = await requestEnvelope(path, options);
    if (envelope?.success !== true || !envelope.data) {
      throw new Error("Unexpected student API response.");
    }
    return envelope.data;
  }
  return {
    async getProfile(signal) {
      return (await data(root, { method: "GET", signal })).profile;
    },
    async updateProfile(patch, signal) {
      return (await data(root, { method: "PATCH", json: patch, signal })).profile;
    },
    async completeOnboarding(patch = {}, signal) {
      return (await data(`${root}/onboarding`, {
        method: "POST", json: patch, signal,
      })).profile;
    },
    async updatePrivacy(patch, signal) {
      return (await data(`${root}/privacy`, {
        method: "PATCH", json: patch, signal,
      })).privacy;
    },
    async uploadResume(file, signal) {
      const formData = new FormData();
      formData.append("resume", file, file.name);
      return data(`${root}/resume`, { method: "POST", formData, signal });
    },
    async getResume(signal) {
      return data(`${root}/resume`, { method: "GET", signal });
    },
  };
}
```

Do not paste adapter options such as json/formData directly into fetch or Axios without implementing the mapping. Validate expected payload fields according to the existing client's error conventions.

Use in-memory user-scoped cache keys such as `["studentProfile", authenticatedUserId]`. Use auth state only to scope cache; never send a user ID to these ownership endpoints. Avoid persistent private profile caches. Clear cache and drafts on logout/account switch. Disable automatic mutation retry except the controlled authentication replay.

## 13. Error handling and accessibility

| Status/condition | Action |
| --- | --- |
| 400 | Inline/general validation error, preserve draft; no token refresh |
| 401 | Shared refresh once; definitive failure clears user-scoped state and returns to sign-in |
| 403 | Access/eligibility error, no refresh loop |
| Profile 404 | Profile unavailable/account recovery state; no automatic creation |
| Resume 404 | Empty resume state when profile exists; reconcile missing profile separately |
| Onboarding 409 | Refetch and reconcile completion; do not claim submitted draft was saved |
| Resume 409 | Refetch current resume and allow deliberate retry |
| 413 | Explain 5 MiB limit; preserve existing resume |
| 500 | Recoverable server error; reconcile uncertain writes with GET |
| Upload 502 | Provider failure with manual retry; retain selection |
| Network/CORS | Connection error; no fake success or automatic repeated writes |
| Cancel/unmount | Ignore stale results and suppress irrelevant error toast |
| Non-JSON | Safe fallback message; never render returned HTML |

Use real labels, accessible error descriptions, keyboard-operable controls, visible pending states, and mobile layouts. Focus the first invalid input after client validation. Announce operation status as appropriate. Do not rely on toast notifications as the only way to find a field error.

## 14. Implementation sequence

1. Inspect frontend architecture and report the intended changes.
2. Adapt API services and response/error handling to the existing auth client.
3. Implement role-aware student routing and profile loading/display.
4. Build whitelist-based profile editing and backend-aligned validation.
5. Add onboarding using the same fields and dedicated completion endpoint.
6. Add privacy switches and correct partial response merging.
7. Add resume selection, multipart upload, replacement, metadata, and signed-link download.
8. Reconcile expiry, account switching, concurrent UI actions, uncertain writes, and page reload.
9. Add meaningful tests and run available lint/type/build/test commands.
10. Perform browser checks when the required frontend/backend environment is available. Report unavailable dependencies honestly.

## 15. Required automated frontend tests

Use the existing test stack and HTTP mocking approach. Assert payloads and user-visible behavior, not only implementation details.

### Transport and authentication

- All six URLs/methods are correct and include the current access token.
- Envelopes unwrap once; non-JSON errors do not crash error rendering.
- Parallel 401s share one refresh and each request retries at most once.
- Refresh sends cookies; 403 does not refresh; definitive auth failure clears private state.
- Multipart auth replay retains the file and exact field name without an incorrect Content-Type.
- Logout/account switch/unmount prevents stale response leakage.

### Profile forms

- Loaded data populates the form, identity fields are read-only, and no full document is submitted.
- Only permitted changed fields are sent; metadata/protected fields never appear.
- Numeric strings convert after validation; zero CGPA survives; blank input does not become zero.
- Semester boundaries 1/8 pass; 0/9/fractions fail. CGPA 0/4 pass; out-of-range values fail.
- Phone keeps leading zeros, invalid links/arrays show usable validation errors.
- Nested patches preserve siblings; explicit empty strings/arrays clear allowed fields.
- Empty normal PATCH is not sent. Dirty drafts survive failures and background refetches.
- Successful response updates baseline; profile name editing does not falsely synchronize account User.name.

### Onboarding and privacy

- Existing profile prefills onboarding; no registration/create-profile request occurs.
- Explicit `{}` can complete a valid stored profile; optional fields and resume remain optional.
- Request does not include onboarded; success/conflict reconciliation uses server state.
- Privacy sends top-level booleans; hiddenFairs is preserved by omission unless intentionally edited.
- Partial privacy response merges without dropping other profile data.
- No invented fair list appears when the actual fair integration is unavailable.

### Resume

- A valid PDF sends exactly one resume file with the browser-generated multipart boundary.
- Oversize, zero-byte, wrong extension/MIME, and multiple selections fail client validation.
- Pending upload prevents duplicate submission; failure retains saved metadata and retry selection.
- Successful upload updates metadata without completing onboarding.
- Conflict/uncertain write errors reconcile with GET before another upload.
- Download obtains a fresh signed link, uses download.url, and never forwards API credentials to Cloudinary.
- Protected resume.url is not used as a public link; signed URLs are not persisted.
- Null/legacy resume values do not crash the card; expired links can be refreshed.

## 16. Manual browser acceptance checklist

Use a verified active student, a controlled backend/database, and a real valid PDF. A minimal header/end-marker fixture from a unit test does not demonstrate a usable document.

- Sign in, navigate directly to the student route, and reload it.
- Edit every section, save, reload, and verify persistence and nested sibling preservation.
- Complete onboarding and verify navigation; revisit it and verify already-completed behavior.
- Save privacy switches and reload. The owner still sees their CGPA and links.
- Upload a valid PDF, replace it, reload, and download the current file through a fresh signed link.
- Verify the unsigned authenticated URL is not used as public access; check expiry/reissue of signed links with real Cloudinary.
- Try empty/invalid/oversized uploads and verify errors.
- Let the access token expire; verify actual browser refresh cookies and one replay, including upload.
- Check a non-student account, missing-profile fixture, unavailable backend, and failed provider.
- Replace a resume in competing tabs and reconcile the conflict without a retry loop.
- Log out and sign in as another student; previous private data/links disappear.
- Check keyboard access, error focus, narrow screens, and popup-blocked download behavior.

Backend tests previously passed with mocked MongoDB and Cloudinary. They do not establish browser cookie behavior, real persistence, provider delivery, or signed-link expiry. Report automated, manual, and live-provider checks separately.

## 17. Definition of done and delivery report

The frontend has real API-connected profile, onboarding, privacy, upload, and download interactions with validation, authorization integration, pending/error states, reconciliation, and tests. No mock student data remains in the production path.

At completion report:

1. Implemented screens and behaviors.
2. Created/modified files and their purpose.
3. Required frontend API configuration, using its actual environment convention.
4. Test/lint/type/build commands executed and results.
5. Manual browser checks actually performed, plus checks not run.
6. Remaining limitations/dependencies, including unavailable fair listing or live backend/Cloudinary access.

The frontend only needs its established public backend URL setting. Cloudinary credentials (`CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`) stay exclusively on the backend. Do not add them to frontend environment variables or bundles.

## 18. Copyable starting prompt for Codex

> Read this complete guide and the frontend repository's AGENTS.md. Inspect the frontend before editing. Implement student profile viewing/editing, onboarding, privacy, and resume upload/download against the exact six backend endpoints documented here. Reuse the existing routing, API client, authentication refresh flow, UI components, validation, cache, and test tools. Preserve exact field names, payload shapes, limits, and envelopes. Build real API integration with loading/error states and meaningful tests, run available checks, and report what was actually verified. Do not implement unrelated recruiter, fair, QR, or AI features. Do not put Cloudinary credentials in the frontend. Proceed through implementation rather than stopping at a plan.

## 19. Backend source references

If both repositories are available, inspect:

- `index.js`: router mounts and CORS.
- `routes/studentRoutes.js`: six endpoint paths and middleware ordering.
- `validators/studentValidator.js`: editable fields and validation rules.
- `controllers/studentController/`: profile, onboarding, privacy, and resume behavior.
- `middlewares/resumeUploadMiddleware.js`: multipart/file validation.
- `middlewares/studentErrorMiddleware.js`: student error envelope.
- `fileUploads/cloudnary.js`: Cloudinary authenticated storage and signed-link lifetime.
- `utils/authTokens.js` and `controllers/authcontroller/tokencontroller.js`: auth/refresh contract.
- `models/StudentProfile.js`: schema fields/defaults; registered model name remains Student.
- `docs/STUDENT_PROFILE_API.md`: backend examples and Postman tests.

Source takes precedence if future backend changes alter this contract. Report discrepancies explicitly instead of inventing APIs or silently changing business rules.
