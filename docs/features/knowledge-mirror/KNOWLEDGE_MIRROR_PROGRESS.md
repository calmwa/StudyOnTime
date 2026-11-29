# Knowledge Mirror progress against the original goals

Updated November 17, 2026. This is an implementation and evidence assessment, not release approval. Original request: StudyOnTime Knowledge Mirror integration, phases 0–6. Later numbered slices are owner-requested extensions; their numbering does not mean earlier acceptance gates are complete. The semester showcase requirements do not replace this roadmap.

| Original goal | Working local behavior | Remaining acceptance/work |
| --- | --- | --- |
| A: Extract concepts from course material | Strict quoted evidence, aliases, candidate relationships, opted-in background extraction, finite retry/recovery, explicit bounded text windows | Human-labeled real-course precision/recall, relationship direction/type quality, measured coverage/cost; broad/full-document coverage and image-heavy formats |
| B: Personal source-grounded graph | Owned course graph, version/access filtering, source links, deterministic identities, current-source export and deletion | Concept/alias merge/split corrections and authoritative relationship approval; graph quality on actual courses |
| C: Knowledge evolution | Immutable material/question/explanation/self-report events and explainable progress projection; questions never imply mastery | Deterministic assessment contract/offline fixtures now exist; authenticated attempt persistence now exists; private rubric preparation and practice UI now exist; owner-only review/provisioning code now exists but awaits real owner/environment configuration; human assessment validation and verified producer, evaluated scoring standard, notes/explicit-view integration, temporal and knowledge-tracing research |
| D: Dashboard | Course-filtered bounded graph/list, evidence/history inspector, mobile/keyboard fixtures, relationship reports and specific correction proposals; provisional practice strengths/review/limited-evidence summary | Human evaluation of profile labels, manual screen-reader testing, richer temporal status views, large real-course usability; current renderer is native SVG rather than the originally requested maintained library |
| E: Study Buddy integration | Assignment-first concept handoff, visible saved source scope, source-grounded conversations and server-authored tracking | Evaluated graph-assisted tutoring, diagnostic/practice loop and approved prerequisite context |
| F: Intelligent recommendations | Explainable assignment-linked review from explicit difficulty/current evidence; conservative boundaries on unreviewed edges | Verified incorrect-answer signals, human-approved prerequisites, evaluated learning benefit and scheduling |
| Security/reliability | Owner/origin checks, source revocation/version fences, shared costs/usage caps, finite workers, dual-database fixtures and local Inngest chain evidence | Hosted sign-in/storage/signature/cron proof and authorized real-school source lifecycle checks |
| Evaluation/release | Offline bounded scorer, synthetic regression fixtures and documented gates | Fixed human-reviewed dataset from at least two authorized courses, real model quality/cost checks, restricted staging and invited pilot |

The goal is still a trustworthy learning intelligence layer inside the existing application. The technical foundation is substantially implemented locally. It is not yet a validated mastery model or production-ready personalized learning service. Student feedback and correction proposals remain unreviewed and never manufacture correctness.

## Phase 11 scope

Students can preview a reversed direction or alternate supported relation type, compare it with the existing quoted source, and explicitly save a source-scoped correction proposal. Shared client/server structural checks reject unsupported actions, unchanged/symmetric reversals, self-links, duplicate edges and visible prerequisite cycles (including inverse `depends_on`). Partial graphs cannot submit proposals because structural checks would be incomplete. Ordinary issue reports remain available. Proposals reuse append-only feedback records, retry IDs, ownership/current-source checks, bounded export, clearing and deletion. They do not modify canonical edges or approve prerequisites. No schema migration or provider call is added.

## Phase 12 first slice

[Reviewed practice evidence contract](KNOWLEDGE_MIRROR_ASSESSMENT.md): deterministic weighted scoring and per-outcome evidence for reviewed choice/numeric rubrics, strict provisional results, current-scope checks, and retry fingerprints. This backend/offline primitive does not yet deliver a student practice interface, stored attempts or verified learning events.

## Phase 13 backend slice

Practice submission now persists provisional scored attempts behind authentication, ownership/source/review checks and transactional retry handling. Current-source history and account export are bounded and omit private rubric keys. Trusted rubric provisioning and the assignment practice UI remain open; there is still no verified mastery producer.

## Phase 14 student practice slice

Assignment practice now has an explicit open/edit/submit/history flow with cited sources and safe retries. An offline authoring tool prepares protected rubric/presentation packages, and a read-only catalog strips grading keys. This does not provision real accounts or establish a reviewed assessment authority/quality standard.

## Owner review and evaluation tools

Owner-only preview, explicit approval/provisioning and withdrawal are implemented with a gated reviewer screen, immutable IDs and server review metadata. The local authenticated owner and two courses within saved login selections have been identified. The owner accepted four source-cited question/key pairs; 16 generated answer vectors matched those keys. These are small deterministic checks, not real student trials or the full assessment quality gate. Canonical imported-source/assignment/evidence bindings remain absent. See [runbook](KNOWLEDGE_MIRROR_OWNER_REVIEW.md).

Phase 16 hosted foundation is now exercised: the owner authenticated and synced five visible courses/138 assignments; owner configuration and study/import/Knowledge Mirror switches are enabled only in the separate protected staging project. Inngest is synced with nine functions including failure handlers, and two real-course imports completed with 55 ready PDFs/691 readable pages. Both previously reviewed source PDFs match their original hashes through the private viewer. Semantic indexing and course extraction automation remain off. The owner authorized two bounded live extraction tests on October 30. Both failed at the provider-authentication boundary (OpenAI 401 invalid_api_key), reaching their three-attempt caps without publishing a graph. A working staging API key and explicit capped-run recovery are the next prerequisites; no verified mastery or full educational-quality pass is claimed.

## November 17 showcase profile slice

The local course view now connects current reviewed practice with the existing graph and explicit difficulty reports. It highlights provisional strengths from three distinct fully answered successes, latest mistakes and self-reported review needs, limited evidence and unassessed concepts. Repeated/skipped items cannot inflate strengths or manufacture mistakes. Source/review withdrawal and course ownership apply before projection; stored scores are recomputed from the current rubric. See [profile policy and boundaries](KNOWLEDGE_MIRROR_PROFILE.md). This does not add verified mastery, Canvas quiz/feedback ingestion or automatic teaching adaptation. Fresh validation is recorded in the check log; hosted rollout and human review remain separate.

## Next priorities toward the goals

November 2 refresh: the explicit private staging key now passes read-only metadata validation. Two later explicit-window extraction runs are already succeeded at two attempts, with nine concepts, one unreviewed relationship and ten evidence records. All ten quotations match the original hashes/pages and their authenticated viewer requests pass. These fresh hosted reads supersede the earlier blocked snapshot without erasing the failed runs. No new generation, recovery, hosted configuration or deployment was performed. Authentication pause and one explicit owner-only manual recovery are implemented and locally verified with both databases; the patch is not deployed. See the latest check-log entry and [recovery runbook](../../operations/KNOWLEDGE-EXTRACTION-RECOVERY.md).

1. Exercise the two installed Visualization/Communication practice items under **Hw2** in staging. The owner explicitly approved both exact packages; fresh source/owner previews, approvals, idempotent replays and catalog question/key-hiding/citation checks pass. No practice attempts were fabricated. Eight offline answer-option vectors preserve the accepted keys, but real practice and two-course evaluation remain open. Two wrangling questions lack exact concept evidence and stay blocked. Continue broader nine-concept/one-relationship human review and independent labels. Do not repeat extraction merely because an older log said authentication was blocked, or request completed staging setup/package approval again.
2. Build authoritative correction review, including concept/alias merge/split handling, without treating a student proposal as verified truth.
3. Label a fixed dataset from two authorized courses; measure concept/edge/source accuracy, abstention, latency and total failed/successful-call cost.
4. Complete manual accessibility checks and restricted hosted preparation/worker/source validation, then an explicitly authorized pilot.

Evidence and test outcomes: [local check log](../../archive/2026-11/STUDY-BUDDY-LOCAL-CHECKS.md). Detailed slices and still-open phase gates: [implementation plan](KNOWLEDGE_MIRROR_IMPLEMENTATION_PLAN.md). Release switches remain off; no hosted deployment is authorized by this progress record.
