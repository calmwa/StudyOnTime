# Retrospective Development Summary

This is a retrospective summary reconstructed from the published Git history and dated engineering documents in this repository. It is not an original sprint log. No StudyOnTime sprint records were found in the repository or the searched Downloads, Desktop, course, and OneDrive document locations. Dates below are Git commit dates or dates explicitly recorded in project documents; they do not imply sprint boundaries. The history describes evidence in the source tree, not production deployment or independent evaluation.

## Initial planning and application architecture

The repository's initial commit, `05e8b8e` (2026-09-02), already included an implementation plan, project overview, migration plan, Next.js application pages, React components, shared libraries, Prisma schema, tests, and dependency lockfile. These files show that planning and the core application architecture were present at the beginning of the available Git history; they do not establish when work began or all earlier design decisions. The [current architecture guide](STUDYONTIME_ARCHITECTURE.md) describes the reviewed system boundaries.

## Canvas integration and assignment management

Canvas API routes, `lib/canvas.ts`, course and task endpoints, assignment simulation, scheduler components, and related tests are present in the initial repository snapshot. The 2026-09-06 commit `0c308b4` (“Prepare MySQL application for Vercel deployment”) includes changes to Canvas routes and integration workflows alongside deployment and persistence changes. The [architecture guide](STUDYONTIME_ARCHITECTURE.md) records current Canvas ingestion and ownership boundaries. The available history does not provide a reliable sprint-by-sprint account of when each assignment workflow was designed or completed.

## Database and cloud infrastructure

The initial commit includes a Prisma schema and database adapter. Commit `0c308b4` (2026-09-06) adds the initial checked-in Prisma migration, database/deployment configuration, and a GitHub checks workflow; its subject records preparation for MySQL and Vercel. Later repository state includes ordered Prisma migrations, SQLite support for isolated local workflows, and configuration for optional private storage and background processing. These source artifacts do not prove that hosted services were provisioned or that a particular production deployment used this branch. See the [database guide](../prisma/README.md) and [deployment guide](operations/DEPLOYMENT.md).

## Study Buddy and source-aware AI tutoring

Commit `82231ef` (2026-09-24), titled “WIP: save Study Buddy workspace and background imports,” records a Study Buddy workspace and import work in progress. Commit `90bda5b` (2026-11-02), “Save Study Buddy changes,” records later work in the same area. Current repository documents describe selected-source retrieval, citation provenance, optional public-topic research, source version checks, and abstention behavior. These documents describe the recorded implementation and constraints; they do not establish tutor accuracy or independent teaching quality. See the [Study Buddy architecture](features/study-buddy/STUDY-BUDDY-ARCHITECTURE.md) and [tutoring design](AI_TUTORING_DESIGN.md).

## Knowledge Mirror and learning evidence

The Knowledge Mirror documentation contains a dated architecture audit from 2026-10-21, plus design, hardening, assessment, evaluation, and data-model records. The 2026-11-27 dated M2 engineering documents describe authorized academic evidence, reviewed practice, student-reported work/help, and controls on use of learning context. Commits `2f31257` (2026-11-29), “feat(data): add owned study and learning evidence services,” and `07ca391` (2026-11-29), “feat(ui): complete contextual study and evidence controls,” record corresponding data and interface changes. The [M2 closeout](review/M2-ENGINEERING-CLOSEOUT.md) distinguishes locally recorded engineering evidence from open human, hosted, and policy acceptance. The feature does not establish mastery or learning gains.

## Testing, stabilization, and final submission

Commit `29a9c0f` (2026-11-29), “build: add isolated CI and pinned engineering tooling,” records work on isolated checks and pinned developer tooling. Commit `876f272` (2026-11-29), “test: cover evidence, privacy and study workflows,” records additional test coverage; `5a06acf` records dependency advisory fixes; and `db04eb4` records the review handoff. The [evaluation plan](EVALUATION_PLAN.md) identifies the November 29 baseline as historical evidence for that earlier snapshot, not a fresh result for the current submission commit.

The published submission history continues with `fb017ff` (2026-12-03), “Prepare class submission snapshot,” and `8480ad8` (2026-12-03), “docs: finalize class submission README.” This summary and its README links are documentation updates. No sprint dates or tasks have been inferred from the commit sequence.

## Source notes

- Git commit subjects, dates, and file contents on the `class-submission` history.
- [Implementation architecture](STUDYONTIME_ARCHITECTURE.md), [evaluation plan](EVALUATION_PLAN.md), [M2 engineering closeout](review/M2-ENGINEERING-CLOSEOUT.md), and the dated Study Buddy, Knowledge Mirror, and learning-evidence documents linked above.
- The repository contains the earlier [class preview deck](../presentation/StudyOnTime_Project_Preview.pptx). A distinct original final poster PDF and original StudyOnTime sprint records were not located in the searched folders; the preview deck is not represented as the final poster.
