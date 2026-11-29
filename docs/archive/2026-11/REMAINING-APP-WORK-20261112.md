# App completion work — November 12, 2026

> Historical record. Use the [current progress](../../DEVELOPMENT_PROGRESS.md) and [master plan](../../STUDYONTIME_MASTER_PLAN.md) for present status.

This follows the original platform roadmap, not the semester assignment. Implementation, staging evidence, human educational review and production release are separate gates.

## Implemented in this batch

- Saved course-only study sessions at `/study?course=…`, reached from the dashboard Study Buddy panel. Reuses canonical owned course/PDF context, citations, source viewer, shared research and costs; saves source choices, conversation and notes. Assignment conversations remain independent. Follow-ups reuse private server snapshots. Current preview bounds remain explicit.
- Editable assignment checklists with exact assignment-excerpt provenance or student review labels. Changed instructions flag source-derived steps. Checklists and task completion remain separate from Canvas submission and mastery.
- Reviewed checklist-to-planner handoff: explicit dates and minutes, current workload/capacity preview, after-deadline warning, explicit confirmation, transactional task creation, stable retry receipts and cross-tab conflict handling. Existing tasks persist when a checklist step is removed. No model-generated requirement becomes an approved instructor requirement automatically.
- An exact offline path for pure arithmetic quick questions, plus bounded rational arithmetic checks for model-declared calculations. Numeric literals, parentheses and basic arithmetic only; no execution of code/functions, symbolic solver or physical-unit inference. Incorrect or unsafe declared calculations reject the generated response. The optional arithmetic disclosure does not certify formula selection or overall reasoning.
- Fresh public research reuse for an exact matching planned public topic within the same saved context. No cross-user cache and no bypass of private topic planning. Existing 30-minute expiry, source access and daily cost limits remain.
- Bounded Canvas module/page mapping: at most 30 modules, 200 items per module, fifty linked pages in modules with known assignments and 300 associations per course. Explicit assignment links win. Shared-module context is visibly unconfirmed; external page URLs are never followed. Incomplete listings preserve the prior snapshot; known permission denial retracts module-only associations. Optional background preparation uses a separate durable step and shared Canvas attempt budget; file preparation remains usable if optional mapping fails. Module suggestions expire after a day without refresh.
- MySQL source-access parity fix: exact current imported material/document pairs are required even when an obsolete document's availability flag remains set.
- Private operator-account status at `/ops/study`: aggregate sync/import/extraction states, daily usage outcomes, known/unknown expense and stage duration. No prompts, source text, tokens or raw provider errors. This is account-scoped observation, not a fleet capacity claim or proof of worker execution.
- Two additive migrations, account export coverage and cascading deletion for the new session/checklist records. A disposable MySQL backup/restore drill verifies synthetic account/session records and complete migration history in a separate database. This does not verify provider backup retention or restore a working account.
- Private two-course review packet: 50 unreviewed candidate cases, source versions/excerpts, hypothetical arithmetic references, missing-evidence cases and placeholders for reviewer-selected conflicting passages. No provider calls, gold-answer approval, fabricated practice attempt or graph approval. A current graph review packet records the nine concepts and one unreviewed relationship for owner decisions.

## Evidence and remaining gates

See the dated [check log](STUDY-BUDDY-LOCAL-CHECKS.md) for exact commands and hosted results. The source/UI paths above are implemented; stage-specific execution must be recorded before calling them staging verified.

Independent human review is still required for the two-course tutoring dataset, scientific worked examples, citation support, meaningful concept/alias merge/split decisions and relationship approval. The prepared review packet is not itself a human-reviewed quality pass. Existing student correction proposals do not mutate the canonical graph; authoritative graph correction application remains a separate unfinished implementation and acceptance gate after source/identity decisions are reviewed.

Production-domain/live authentication, provider backup policy, deletion-webhook delivery and reconciliation, agreed pilot invite/concurrency limits, real-school source lifecycle and manual accessibility review still require the relevant account/environment evidence. The operator page and synthetic restore do not close these gates. No production switch or production deployment is authorized by this document.

Payments, paid entitlements, broad format/OCR support, validated mastery and learning-outcome personalization remain deferred under the original plan. No price or unlimited usage promise is introduced.
