# Reviewer guide

This guide describes repository source and controlled local behavior. It is not a production release statement.

## Product tour

1. Follow the credential-free setup in the [README](../README.md#install-and-run-locally) and use fictional local data.
2. Open an assignment workspace to inspect instructions, due dates, selected sources, checklists, saved study work, and PDF references.
3. Review the optional Study Buddy controls and Knowledge Mirror evidence inspector. Local fixtures do not establish real-model quality or student learning.

## Source map

| Area | Read first |
| --- | --- |
| Academic records and sync | [`lib/canvas.ts`](../lib/canvas.ts), [`prisma/schema.prisma`](../prisma/schema.prisma) |
| Materials and retrieval | [`lib/study-imports.ts`](../lib/study-imports.ts), [`lib/study-retrieval.ts`](../lib/study-retrieval.ts) |
| AI and learner context | [`lib/study-research.ts`](../lib/study-research.ts), [`lib/student-learning-context.ts`](../lib/student-learning-context.ts) |
| Identity and ownership | [`proxy.ts`](../proxy.ts), [`lib/auth.ts`](../lib/auth.ts) |
| Reviewed practice | [`lib/knowledge-mirror-assessment.ts`](../lib/knowledge-mirror-assessment.ts), [`lib/knowledge-mirror-practice.ts`](../lib/knowledge-mirror-practice.ts) |

## Verification and limitations

The [CI workflow](../.github/workflows/checks.yml) separates code/SQLite checks, compilation, browser checks, and disposable MySQL modes. The README lists the commands. The November 29, 2026 counts in that document describe a historical M2 baseline and are not a fresh run for this branch.

Automated fixtures cover source provenance, ownership, consent, source/version changes, and lifecycle behavior. Human teaching/source review, real institution permissions, exact hosted authentication and worker delivery, manual accessibility, provider/backup erasure, and measured learning outcomes remain open. See [architecture](STUDYONTIME_ARCHITECTURE.md), [evaluation](EVALUATION_PLAN.md), and [review records](review/README.md).
