# Preparing source-bound practice drafts

November 2, 2026. This continues the original Knowledge Mirror practice-review plan. It prepares exact reviewable packages without provisioning a rubric, submitting a practice attempt or updating learning evidence.

## Contract

`lib/knowledge-mirror-practice-binding.ts` accepts a reviewed choice-question template and an explicit target snapshot. The template preserves the question, option labels, accepted key, source hash, physical page, supporting quotation and prior question-review reference/time. The snapshot projects a current authenticated owned assignment workspace and course graph: target user/course/assignment/document, source hash, concept nodes and evidence records. Neither a snapshot nor a supplied review reference authenticates the caller; the live owner preview must still resolve canonical scope.

Binding requires exactly one concept evidence record on the selected document/hash/page containing the complete reviewed quotation after whitespace normalization. A shared topic, nearby page, relationship record or broad concept definition is insufficient. Missing, wrong-version, incomplete/truncated and ambiguous evidence stays blocked with a specific reason. V1 supports reviewed choice questions only; it does not generate questions, label new gold data, correct the graph or infer an assignment-to-material relationship.

A ready draft preserves authored wording/options/key and uses immutable IDs derived from both reviewed content and the exact canonical binding. Changed content, evidence or target scope gets a new rubric ID. JSON field ordering alone does not change identity. The draft contains no approver ID or approval ID. Its existing `reviewStatus: reviewed` field describes the previously accepted scoring key required by the package format; it is not an authenticated approval of the new binding. The result and manifest explicitly retain `approval: pending`.

## Offline command

Prepare a private JSON input with `format: practice-binding-batch-v1` and `entries: [{question, snapshot}]`. The exact fictional shapes are in [the fixture](../../../tests/fixtures/knowledge-practice-binding.ts). Strip transport fields to those projections; never put tokens, signed links or credentials in an input.

```sh
/usr/local/bin/node --import tsx scripts/prepare-bound-knowledge-practice.ts \
  --input .local-test/private-binding-input.json \
  --out-dir .local-test/new-review-bundle
```

Package command: `prepare:knowledge-mirror:practice-bindings`. Inputs are limited to 2 MB/20 entries, with at most 200 nodes and 600 evidence rows per snapshot. The output parent must already exist beneath `.local-test`; output must be a new directory. The tool rejects physical symlink escapes and existing bundles, creates the directory mode 0700 and files mode 0600, and prints counts only. Ready entries become individual uploadable `package-N.json` files; `manifest.json` retains exact bindings and blocked reasons. Files contain private answer keys and must stay outside Git. There is no environment loader, database, provider or hosted action.

## Owner review and continuation

Recheck the target assignment and source through the existing owner-only live preview. Inspect the exact question/key, source quotation/page and proposed assignment context; quotation matching does not establish semantic correctness or instructor-required relevance. Select **Approve this exact package** only after that review. Server approval records the authenticated owner/time and revalidates canonical access transactionally. Preparation and preview do not provision the package. Source withdrawal, stale previews, immutable-ID conflicts and provisional scoring retain their existing behavior.

Use prior independently reviewed keys for controlled option-vector regression, preserving their expected points rather than deriving labels from the scorer. Mark generated answer vectors as mechanical tests, not real student attempts. Source bindings and a perfect key regression do not establish full two-course quality, concept mastery, tutoring reliability or release readiness.

Review practice provenance alongside the [evaluation plan](../../EVALUATION_PLAN.md) and [evidence contract](../learning-evidence/STUDENT_LEARNING_EVIDENCE_CONTRACT.md). Mappings and profiles remain provisional until independently reviewed.
