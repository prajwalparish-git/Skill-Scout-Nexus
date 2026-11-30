# Skill Scout Nexus — Opaque-Box E2E Test Suite (`e2e/`)

Zero-install end-to-end test suite powered by Node.js 24 native TypeScript execution (`node:test`, `fetch`, `FormData`, `erasableSyntaxOnly`) and TypeScript 5.9 (`frontend/node_modules/.bin/tsc`).

## Prerequisites

- **Node.js >= 24.x** (verified on `v24.14.1`)
- **Frontend dependencies installed** in `frontend/node_modules` (provides `tsc` and `@types/node` for `--typecheck`)
- For live Tier 1–4 execution: a single running Next.js server (default `http://127.0.0.1:3000`, which lazily starts the internal Python bridge as needed).

## Commands (from Repository Root)

```bash
# 1. Offline / structural verification (zero network or server required)
node e2e/run.ts --typecheck
node e2e/run.ts --list
node e2e/run.ts --unit

# 2. Live execution by tier
node e2e/run.ts --tier=1
node e2e/run.ts --tier=2
node e2e/run.ts --tier=3
node e2e/run.ts --tier=4
node e2e/run.ts --tier=all

# 3. Filter by feature or reporter
node e2e/run.ts --tier=1 --feature=F4
node e2e/run.ts --feature=F1,F2 --reporter=tap
```

You can also use `npm --prefix e2e run <script>` (`typecheck`, `unit`, `list`, `test`, `test:t1`..`test:t4`).

## Environment Variables

| Variable | Default | Purpose |
|---|---|---|
| `E2E_BASE_URL` | `http://127.0.0.1:3000` | Primary override for the Next.js server URL |
| `NEXT_BASE_URL` | `http://127.0.0.1:3000` | Secondary fallback override if `E2E_BASE_URL` is unset |
| `E2E_MAIL_OUTBOX` | `data/.mail_outbox.log` | Mail outbox file inspected for 9-digit verification codes |
| `E2E_REQUIRE_BROWSER` | unset (`"0"`) | Set to `"1"` to fail instead of skipping when Playwright is unavailable |

## Shared Harness (`e2e/lib/`)

- `config.ts`: `resolveBaseUrl()`, `resolveMailOutboxPath()`, `REPO_ROOT`, `DATA_DIR`, `E2E_DIR`, `DEFAULT_TIMEOUT_MS`
- `tiers.ts`: `tierIt(tier, feature, title, fn)` (`[T<tier>][<feature>] <title>`), `featureDescribe()`, `assertJsonDetail()`
- `http.ts`: `CookieJar` (multi-`Set-Cookie`, `HttpOnly`, `SameSite`, `Path`, deletion) & `E2EClient` (`getRaw` manual redirects, `getHtml`, `getJson`, `postJson`, `putJson`, `deleteJson`, `postForm`, `postSse`)
- `factories.ts`: `makeStudentIdentity()`, `makeOrgIdentity()`, `makeProjectPayload()`, `CleanupRegistry`, `readVerificationCodeFromOutbox()`, `signUpAndAuthenticateStudent()`
- `fixtures.ts`: Typed async loaders for `data/*.json`, `data/sample_resumes/*.txt`, and `data/templates/org_students_template.csv`
- `browser.ts`: Optional Playwright probe (`withBrowser(t, fn)`) with clean `t.skip()` fallback

## Disjoint Test File Layout (`e2e/tests/`)

- **E2E-1 (F1–F5, F15):** `core.t1-t2.test.ts`, `auth.t1-t2.test.ts`, `docs.t1-t2.test.ts`, `repo.t1-t2.test.ts`
- **E2E-2 (F6–F14):** `student-journey.t1-t2.test.ts`, `assessment-org.t1-t2.test.ts`
- **E2E-3 (Cross-Feature & Scenarios):** `tier3-pairwise.test.ts`, `tier4-scenarios.test.ts`

### Adding Tests (E2E-2 & E2E-3 Guide)

1. Import `tierIt` and `featureDescribe` from `../lib/tiers.ts`, `E2EClient` from `../lib/http.ts`, and factories/fixtures from `../lib/factories.ts` / `../lib/fixtures.ts`.
2. Register every test with static string literals in `tierIt(tier, "F...", "descriptive behavior title", async (t) => { ... })` so `node e2e/run.ts --list` discovers all tests statically without executing runtime code.
3. Keep tests self-contained using `CleanupRegistry` in `after()`/`afterEach()` hooks so repeated runs remain isolated.
4. Keep all code compliant with `erasableSyntaxOnly: true` (no `enum`, no constructor parameter properties).
