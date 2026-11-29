> Historical security review, September 14, 2026. Configuration statements below describe that date. Use [current release gates](../../EVALUATION_PLAN.md#release-gates) and the [November dependency review](../../review/DEPENDENCY-REVIEW-20261129.md) for present review scope.

> AI configuration update (September 14, 2026): this deployment now uses OpenAI (`AI_PROVIDER=openai`, `OPENAI_API_KEY`, optional `OPENAI_MODEL=gpt-4.1-mini`). OpenAI calls have a 30-second timeout. Earlier Gemini setup/status notes below are historical; use the [current deployment guide](../../operations/VERCEL-LAUNCH.md) and `npm run check:ai -- --production`.

# Canvas CoursePilot security review

Reviewed September 14, 2026. **Local review complete; public launch remains conditional on the hosted checks below.** This was a source/configuration review and controlled local security testing, not a penetration test of Vercel, Clerk, Canvas, Aiven, or Cloudflare. No live school service was attacked. The MySQL workflow used a disposable local Docker database and synthetic accounts.

## Findings fixed

Severity reflects potential impact before the changes, rather than proof that anyone exploited the issue.

| Severity | Finding | Change and evidence |
| --- | --- | --- |
| High | Authenticated Canvas requests accepted arbitrary public HTTPS hostnames. DNS names could bypass literal private-IP checks. | Canvas destinations now require an Instructure subdomain, a built-in university hostname, or an exact administrator-approved `CANVAS_ALLOWED_HOSTS` entry. Private IPs, misleading suffixes, credentials in URLs, custom ports, and HTTP are rejected. Redirects remain disabled and pagination remains origin-constrained. Regression tests verify that rejected destinations cause zero outbound requests. |
| High | A saved Canvas token could be combined with a different requested domain, including during background work. | Settings and foreground requests require a fresh token when changing schools. Background enqueue requires the saved connection; workers reject jobs whose domain no longer matches the token's saved school. Tests verify no outgoing request on a stored-token domain substitution or stale job. |
| High / precautionary replacement | `pdf-parse@1.1.1` embedded PDF.js 1.10.100, outside the npm dependency advisory inventory. Mozilla's advisory covers old PDF.js versions and JavaScript evaluation. Exploitability through this app's text-only extraction was **not demonstrated**. | Replaced the bundled engine with explicit, maintained `pdfjs-dist@6.3.289`; the old package is removed. PDF extraction uses local data, disables worker fetching/Wasm/font-face loading, and limits pages and extracted text. Valid, malformed, and oversized PDFs were tested, including a real upload through Next.js. The PDF worker is included in the deployment trace. |
| Medium | Authenticated mutation routes had no shared cross-origin rejection. | All 21 user mutation handlers reject hostile Origin/Fetch Metadata headers. Browser saves still work when Next reconstructs an internal localhost URL. The check uses the actual Host destination and does not trust X-Forwarded-Host. Requests without browser origin headers still require valid authentication. |
| Medium | Signed sessions accepted malformed/missing expiration values; production could accept known development secrets. | Production sessions require a future integer expiry. Invalid signatures, malformed cookies, forged identity headers, oversized tokens, and development signing secrets are rejected. Production configuration also rejects demo mode and known local secrets. Production decryption refuses legacy plaintext tokens. |
| Medium | Unexpected API/database/provider errors could disclose internal details. | Unexpected failures return fixed public messages. Known authentication/configuration errors retain safe guidance. Canvas upstream error bodies are not reflected. Regression tests inject an internal database error and verify that its details are absent from the response. |
| Medium | Canvas file downloads checked size only after buffering; compressed documents had no expansion cap. | Remote download streams stop above 15 MB, including without Content-Length. Uploads remain capped at 4 MB. DOCX streams are checked against a 20 MB expanded-size limit and 1,000 entries. Extracted text is capped at 1,000,000 characters; PDFs at 300 pages. Tests include a compressed 21 MB payload. |
| Medium | API callers could select a different AI backend, and the Gemini key was carried in a URL. | Calls are restricted to the configured provider. The key now uses the server-side `x-goog-api-key` header. AI input has an aggregate 100,000-character cap alongside the existing per-message and request budgets. Tests confirm that rejected requests never contact a provider. |
| Low / defense in depth | Sensitive API caching and framing protections were incomplete. | API responses receive `private, no-store`; CSP blocks objects, foreign base URLs, and framing. Existing nosniff/frame/referrer/permissions headers remain. The running-site tests verify effective response headers. This is **not** a strict script CSP. |

## Verification results

Tests ran with Node **22.23.2**, matching `.nvmrc`.

| Check | Result |
| --- | --- |
| Unit tests | **55 passed** |
| Full integration run, including local MySQL | **13 passed, 0 skipped** |
| Browser tests | **19 distinct tests passed** across the complete 18-test run and the targeted two-test security run; one test overlaps. Includes desktop/mobile workflows, cross-origin rejection, headers, and real PDF upload. |
| TypeScript | Passed |
| Production build | Passed; Vercel production credentials were not exercised by this local build |
| ESLint | 0 errors; 19 warnings remain, primarily existing React hook issues |
| npm audit after dependency changes | **0 known vulnerabilities** across 678 dependency entries; this does not cover every vendored implementation or unknown vulnerability |
| API inventory | All 34 exported API handlers deny anonymous access. Worker handlers return unavailable on SQLite and separately require their worker secret on the MySQL path. |
| Tenant isolation | Local SQLite and MySQL fixtures exercised account separation for courses, settings, tasks, grades, documents, export, and deletion. Client-supplied tenant IDs cannot select another account. |
| Secret scan | No matches for configured secret values in tracked files or the production browser bundle. All reachable Git history was scanned for selected credential formats and seven configured values. One private-key pattern was a placeholder in historical Next.js documentation, not a usable private key. |
| Deployment configuration | Currently fails on production Clerk keys and missing `GEMINI_API_KEY`; these are configuration tasks, not failed application tests. |

The secret scan was a targeted pattern/exact-value scan, not a comprehensive entropy scanner. It cannot rule out unknown historical credentials, unreachable Git objects, external CI logs, or provider exposure. Existing ignored environment files and personal local data were not published or deleted.

## Complete before opening public registration

1. **Clerk and Vercel:** finish production Clerk setup, configure the matching domain and production environment variables, and run `npm run check:deployment`. The last local check reports `Use production Clerk keys` and `GEMINI_API_KEY is required for Gemini`. Do not set `AUTH_DEV_USER_ID` or `LOCAL_DEV_MODE` on Vercel.
2. **Hosted account isolation:** use two separate Clerk accounts/browser profiles. A signed-out request must not receive student data. A new account must start without another user's data or demo records. Connect Canvas in account A; verify B cannot read A's courses, task IDs, document URLs, or exports, and that deleting A's data leaves B intact. Confirm sign-out and expired sessions stop access. Local signed-session tests do not replace this Clerk/proxy integration check.
3. **Hosted infrastructure:** confirm verified MySQL TLS, a restricted application DB user, working backups, and a private R2/S3 bucket with scoped credentials. Test an authenticated document download, an anonymous denial, and expiry of its short-lived signed link. Check HTTPS, security headers, and no-store responses on the final domain. These settings cannot be established from source code alone.
4. **Abuse and resource controls:** set provider spending/usage alerts and review Vercel request/firewall controls before unrestricted signups. Existing request budgets are per account; Canvas token verification and ordinary reads have no application-level shared/IP limit, and new accounts can obtain fresh budgets. Uploads and parsers have size limits, but parsing remains in the server process without a separate memory/CPU sandbox. A strict nonce-based script CSP and isolated document processing remain worthwhile hardening work, especially for public uploads at scale.
5. **AI and data handling:** set a current server-side Gemini key and verify a real provider request. Course text is sent to the configured AI provider for AI features; confirm the intended retention/privacy settings and explain that behavior to students. Retrieved course material remains untrusted model input; the model has no privileged tool execution path here, but prompt injection can still affect answer quality.

Do not interpret a successful local build or zero-advisory result as a guarantee of security. After the hosted checks pass, the reviewed code is ready for a controlled initial release with monitoring.

## Operational changes

- For a custom Canvas institution, add only its administrator-verified exact public hostname to `CANVAS_ALLOWED_HOSTS`. The built-in school list and Instructure subdomains require no new setting. This is a trusted administrator list, not a user-managed exception mechanism; verify ownership and DNS before adding entries.
- Changing schools now requires re-entering a Canvas token. Save a connection before queuing its background sync. A queued job is refused if the saved school subsequently changes.
- Production rejects plaintext legacy tokens and development secrets. Re-enter Canvas credentials when migrating from an old plaintext installation. Do not casually rotate the encryption secret for an existing encrypted database; preserve it securely or plan reauthorization.
- Use Node 22.23.2 locally and the Node 22 runtime on Vercel. The system Node found during this review was 22.12.0; final checks used the required newer version without changing the system installation.

## References

The destination controls follow [OWASP SSRF guidance](https://cheatsheetseries.owasp.org/cheatsheets/Server_Side_Request_Forgery_Prevention_Cheat_Sheet.html). Origin and Fetch Metadata checks follow [OWASP CSRF guidance](https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html). The PDF replacement addresses the obsolete embedded engine in light of [Mozilla's PDF.js advisory](https://github.com/mozilla/pdf.js/security/advisories/GHSA-wgrm-67xf-hhpq). Gemini authentication follows [Google's API-key documentation](https://ai.google.dev/gemini-api/docs/api-key).
