# Showcase stabilization — November 16, 2026

This development branch brings the current application work into the public
StudyOnTime repository. It is a review candidate, not production release approval.

## Student workflows

- Canvas selection persists across refreshes. Partial imports preserve existing
  records; selected courses omitted by Canvas are reported rather than silently
  certifying a complete sync.
- Assignment study retains source choices, conversations, follow-ups, source
  versions and physical PDF-page citations. Uploading another PDF preserves
  current eligible selections, and saved choices resume after reload.
- PDF metadata and chunks publish within one database transaction. Failed chunk
  writes preserve existing documents. Unsupported and unreadable uploads receive
  explicit safe errors. Object-storage cleanup after a failed database write is
  a separate concern; no cross-store atomicity is claimed.
- Declared arithmetic in document-only tutoring uses the existing bounded exact
  checker. Arithmetic checks do not certify formulas, physical units, omitted
  operations or overall teaching quality.
- Saved course-only study, optional research-backed explanations, editable
  checklists and explicitly confirmed planner tasks share the existing owned
  academic records. Module associations remain labelled unconfirmed context.
- Knowledge Mirror recovery and practice-binding tooling retain source ownership,
  version and review boundaries. Candidate relationships and provisional practice
  do not establish mastery. The independent educational evaluation remains open.

## Validation

Validated on this branch with Node 22.23.2 and the public repository's existing
lockfile/security overrides. Controlled fixtures are used; no paid AI calls or
working student database is required for these results.

- Clean npm install and Prisma client generation: passed.
- Unit tests: 146 passed.
- Integration inventory: 59 passed, four explicit opt-in skips.
- Disposable MySQL suite: 17 passed, migration replay/status and synthetic restore passed.
- Next.js webpack build in isolated Preview configuration: passed.
- ESLint: no errors, 18 existing warnings.
- Selected browser checks: 16 passed.
- TypeScript: passed.

Useful commands, using the documented fixture flags for integration tests:

```sh
npm ci
npm test
NEXT_PUBLIC_STUDY_BUDDY_ENABLED=true KNOWLEDGE_MIRROR_ENABLED=true AI_PROVIDER=ollama npm run test:integration
npm run check:canvas:mysql
npm run check:study:mysql
```

Both MySQL commands provision only disposable loopback Docker databases and remove
those containers/volumes afterward. Inspect scripts before using other diagnostics:
not all service checks are offline, and normal production builds include a
migration hook. Build success is not evidence of hosted authentication or model
quality.

## Publication and release boundaries

The branch targets `calmwa/StudyOnTime` for a draft pull request. It does not update
`calmwa/canvas-update`, its production branch, or any Vercel project setting.
Production feature gates remain unchanged. CI feature flags enable controlled
regression checks only; they do not configure a deployment.

The public repository's branding, fictional seed identity, dependency security
patches and lockfile are retained. Internal planning documents, account environment
files, uploaded material, private evaluation data and local artifacts are excluded.
The two additive migration files included here are source changes, not permission
to apply them to a working database.

Before a live showcase: choose a public-safe dataset and exact target, independently
review the answer/citations/concepts, verify hosted sign-in and source/worker access,
and rehearse a labelled saved-answer or local fallback. Deployment and merge require
separate approval.
