# Concise AI briefs

Assignment details now request a short summary and submission checklist; late-work guidance requests a one-sentence policy interpretation for the same assignment. Expanded announcements request a short action-oriented brief. Original instructions, announcements, policy excerpts and supporting quotes remain available. Public preview components do not generate paid summaries.

## Setup and deployment

Use the existing AI_PROVIDER configuration and credentials. No additional service is needed. The existing OpenAI default is gpt-4.1-mini; OPENAI_MODEL overrides it. Apply the additive `20260916000000_ai_summaries` migration in the deployment environment and regenerate Prisma before running the new server. The production build already deploys committed migrations. Local SQLite creates the new table automatically. Do not point local tests at a production database.

## Generation and costs

POST /api/ai/summary accepts only a kind (assignment, policy, announcement) and a record id. Sources are loaded server-side under the authenticated user. Policy ids are assignment ids, allowing explicit assignment exceptions to accompany syllabus and policy documents.

Generation happens on the first view, not during every Canvas sync. Results persist in ai_summaries, keyed by user, source id, full source content, feature, provider, model configuration and prompt version. Changed source material generates a new version on the next request. Database leases prevent duplicate calls across instances; failed calls have a five-minute cooldown. Cache hits do not consume the AI request allowance.

Each call accepts at most 48,000 characters of serialized source content, split into messages compatible with existing provider bounds. Oversized sources use the original view, never a silently truncated policy. Output limits are 1,600 tokens for assignments and 900 for announcements/policies, including JSON and evidence quotes. The existing per-user AI budget (six requests/minute, 60/day, shared with chat/quizzes) applies to uncached generation. There is no autonomous agent loop or external search.

The cache records provider/model and accumulates reported input/output token usage across retries for that version, including completed but rejected responses. Failed provider calls without usage reports cannot be measured here. This is token telemetry plus request limits, not a dollar-denominated spending cap or complete provider billing ledger. Other AI endpoints are not yet recorded in this table. Rows are included in account exports and cascade on user/course deletion. Source versions remain until that deletion; time-based retention can be added later.

## Accuracy boundaries

Generated JSON is validated; supporting quotes must exist verbatim (allowing whitespace normalization) in the supplied sources. This checks source attribution, not whether every generated claim logically follows. Summaries are labeled AI summaries and offer supporting sources. Test real policies before treating this as a production accuracy evaluation.

Late guidance reports the stated acceptance conditions and penalty. It does not claim permission to submit today, predict an earned grade, or calculate a date-sensitive penalty. Canvas submission locks, personal extensions and detailed late-penalty rules are not yet represented sufficiently for that calculation. Missing or conflicting rules should remain unconfirmed. Linked rubrics and attachments are not automatically fetched by this feature; summaries use synced instructions and indexed syllabus/policy documents.

## Verification

- Unit tests: malformed output, fabricated evidence, invalid source numbers and checklist constraints.
- SQLite integration: authentication, tenant isolation, content/policy invalidation, cache reuse, concurrent requests, token telemetry, rate limits, source limits, provider failures and deletion.
- Browser tests: assignment checklist, late-policy sentence, supporting quotes, expandable originals, mobile layout and unavailable AI fallback.
- Model calls in automated tests are mocked; these tests do not establish live model accuracy or hosted MySQL migration success.

Live smoke check on September 16: the configured OpenAI provider returned HTTP 429 for synthetic material. Live output quality remains unverified until that provider limit is resolved; automated mocked-provider checks passed. No hosted migration or deployment was performed.

## Study Buddy production pause (September 16)

Only Study Buddy is paused: the floating button, dashboard launcher, question endpoint and quiz endpoint. Its code and documents remain available for local development. Shared document ingestion, general AI chat, syllabus extraction and concise briefs remain enabled.

`NEXT_PUBLIC_STUDY_BUDDY_ENABLED` controls the Study Buddy interface and its query/quiz routes:
- Unset: enabled in development/test, disabled in production (including hosted previews).
- `false`: disabled everywhere for local release testing.
- `true`: explicitly re-enabled after local acceptance tests, followed by a rebuild/deploy.

Other AI features keep their original UI while loading or when generation fails: assignment excerpts, full policy excerpts, and full announcement text. They show AI briefs only after successful generation, without an AI error banner. Provider configuration remains required for the other AI features.

This change takes effect on the next deployment; it does not change an already-running deployment by itself. Test the release with `NEXT_PUBLIC_STUDY_BUDDY_ENABLED=false npm run test:browser:local -- tests/browser/ai-release.spec.ts`. For Study Buddy local development use `npm run dev` or `npm run dev:local` without that override. Re-release requires real-material Q&A/quiz and citation checks, tenant isolation, failure handling and passing local unit/integration/browser tests; mocked tests alone do not establish live AI quality.
