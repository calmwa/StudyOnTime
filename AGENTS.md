<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Study Buddy product direction

Before changing Study Buddy, course-material ingestion, contextual assignment/study workflows, or related monetization, read [the approved product direction](docs/product/STUDY-BUDDY-PRODUCT-DIRECTION.md). Preserve its assignment-first workflow, production release constraints, and original-content fallbacks for other AI features. Treat pricing and unimplemented features as proposals, not completed behavior.

## Durable StudyOnTime development context

- Before major work, read [the master plan](docs/STUDYONTIME_MASTER_PLAN.md), [current progress and unresolved issues](docs/DEVELOPMENT_PROGRESS.md), and [the prioritized backlog](docs/DEVELOPMENT_BACKLOG.md). Master milestones M1–M6, platform P0–P8 and older showcase/Knowledge Mirror phases use separate numbering.
- Inspect existing code and tests before adding replacements. Extend the owned academic records, AI planner, retrieval, practice, usage controls and worker infrastructure. Avoid unnecessary dependencies, services and model calls.
- Follow the current milestone and its dependencies. Prioritize security/data integrity, broken essential workflows and release blockers before adaptive features or optimization.
- Use [the architecture](docs/STUDYONTIME_ARCHITECTURE.md), [tutoring design](docs/AI_TUTORING_DESIGN.md), [evaluation plan](docs/EVALUATION_PLAN.md) and [technical decisions](docs/TECHNICAL_DECISIONS.md). Preserve ownership, course isolation, current source/version checks, explicit student choices and independent non-AI tracking.
- AI can propose teaching strategies and hypotheses; code enforces permissions, scoring rules, eligibility, budgets and persistence. Questions, study time and AI confidence never establish mastery. Current reviewed practice and strength indicators remain provisional.
- Write a bounded implementation plan with acceptance criteria, affected files, migration/security implications and tests. Run relevant checks; distinguish controlled fixtures, live model evaluation and hosted evidence. Never claim unverified behavior works.
- Prefer the isolated `check:ci` modes and separate disposable MySQL commands in [CI isolation and timing](docs/engineering/CI-ISOLATION-AND-TIMING.md). Do not combine all database opt-ins in one parallel suite or use deployment hooks for compilation-only checks.
- After meaningful work, update progress, failures, remaining issues, next priority and relevant design documents. Record consequential decisions. Keep private course content, answers, credentials and diagnostic artifacts outside Git.
- Preserve existing working changes. Production configuration, deployment, commits and pushes require applicable authorization in the current conversation; historical documentation grants none. Do not run build/database/provider hooks blindly; use isolated local checks described in the evaluation plan.


## Installed developer guidance

- Selected, revision-pinned skills and the project-local developer browser are recorded in [developer tooling and preferences](docs/engineering/DEVELOPER-TOOLS-AND-STUDY-PREFERENCES.md) and `.codex/developer-tools.json`. Read the relevant installed skill for UI, motion, mobile, React or frontend debugging work; do not invoke every skill for every task.
- Installed Next.js docs, this project's contracts and current user instructions take precedence over generic framework/style guidance. Preserve the existing minimal theme and source/permission/release boundaries.
- Keep routine acceptance on the isolated `check:ci` modes. Use the project browser MCP for bounded local exploration with synthetic data; it uses a fresh profile/private output and no app credential environment. Its origin filter is not a security boundary. Existing production/staging accounts are outside this default workflow.
- New tools do not authorize deployments, provider calls, data migrations, package approvals, git publication, extra agents or services. Do not replace MySQL/private storage or expand AI source scope to follow a generic app-builder recipe.

## Lean engineering workflow

- Use [the canonical workflow/validation record](docs/engineering/LEAN-ENGINEERING-WORKFLOW.md) for unfamiliar commands or audits; do not routinely reload setup/history. Read required current context once per major task, then revisit changed/relevant sections. `npm run engineering:context` reports hashes/section locations; a cached hash is not proof the current agent remembers the content. Read missing context and the relevant installed Next guide before edits.
- Filter `rg` (use `--max-columns 240 --max-columns-preview`), tool discovery and log reads before printing. Prefer line ranges and bounded failure excerpts; do not dump tool catalogs, whole historical logs or unrelated skills. Load only relevant skills/rules; keep installed upstream skill pins intact.
- Use `npm run engineering:focus -- TEST_FILES` while iterating. It is explicitly partial. After implementation settles, run `npm run engineering:checkpoint` once, plus relevant separate disposable MySQL/manual/hosted checks. New failures/material changes justify further checks. Preserve deadlines/retries, full private failure logs and all required checks; run heavy compiler/browser jobs serially.
- Keep detailed validation in one linked canonical record and its private JSON/logs. Update progress/backlog briefly; update architecture/decisions only when their contracts change. Avoid copying the same test narrative across many documents.
- User requested concise reports: default to outcome, checks/evidence link and material remaining work. This project preference overrides verbose report/gallery templates in generic skills; retain their actual verification requirements. Include screenshots when requested or needed to explain a visual finding.
- Prefer existing Playwright Test for regressions, pinned CLI for routine exploration and MCP when persistent inspection helps. Offline evaluation and output-volume pilots do not establish live tutor quality or actual agent-token savings. Keep unavailable token telemetry null and distinguish it from the app's AI usage.

## Documentation layout

The public review repository organizes detailed guidance by topic; use [the documentation index](docs/README.md) to resolve paths mentioned by older installed guidance. Current engineering commands are in [the lean workflow](docs/engineering/LEAN-ENGINEERING-WORKFLOW.md). Stable core context paths above remain unchanged; historical documents are explicitly archived.
