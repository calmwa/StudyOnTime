# Knowledge Mirror offline evaluation

Phase 6 first slice, October 21, 2026. This tool measures **supplied extraction outputs against supplied labels**. It never calls AI, loads account data or `.env` files, connects to a database, or changes release flags. It is not a production release gate or a claim of model quality.

## Run

From the repository root:

```sh
node --import tsx scripts/check-knowledge-mirror.ts --out .local-test/knowledge-mirror/evaluation.json
```

Equivalent package entrypoint: `npm run check:knowledge-mirror -- --out .local-test/knowledge-mirror/evaluation.json`. On machines with the known Node launcher issue, use `/usr/local/bin/node` for the direct command.

Default input is the versioned fictional fixture in `tests/fixtures/knowledge-mirror-evaluation.ts`: ten cases, eleven attempts, two fictional courses. It deliberately includes correct extraction, reversed direction, wrong type, wrong page, excessive/useful abstention, unsupported quotation, stale version, failed-then-retried output, and false alias merging. Latency/cost values in this fixture are fabricated test metadata. Its imperfect scores demonstrate detection of injected errors; they are not measurements of an AI model.

For independently reviewed, authorized private material and previously collected outputs:

```sh
node --import tsx scripts/check-knowledge-mirror.ts \
  --input .local-test/study-evaluation/knowledge-labels.json \
  --out .local-test/knowledge-mirror/private-evaluation.json
```

The tool performs no collection or paid generation. Collecting private course data, invoking paid providers or running hosted evaluations requires the relevant authorization separately. Keep input, labeling records and output private and out of Git. A `human_reviewed_claim` label is only the input author's declaration; the tool cannot authenticate reviewers or consent.

Successful exit means the measurement completed, even if every prediction was wrong. Inspect the report; it always says `releaseDecision: not_evaluated`. Invalid input, unsupported arguments, oversized files and unsafe output paths exit nonzero. Full JSON is printed to stdout; redirect it only to an appropriate private destination. Optional report files are restricted to `.local-test`, mode 0600, with directory/file symlink escapes rejected. Reports use hashed case/attempt references and a dataset fingerprint, and omit source text, model output, concept names, course names, versions and raw identifiers. Derived counts/fingerprints can still be sensitive and are not a promise of anonymization.

## Dataset contract

Strict JSON with these fields (no extra fields):

```json
{
  "version": 1,
  "labeling": "human_reviewed_claim",
  "cases": [{
    "id": "unique-private-case-id",
    "courseKey": "private-course-key",
    "sourceVersion": "version-hash",
    "passages": [{
      "id": "private-chunk-id",
      "page": 2,
      "content": "Force and Mass are distinct physical quantities."
    }],
    "expected": {
      "concepts": [{
        "name": "Force",
        "aliases": [],
        "evidence": [{"passage": 1, "quote": "Force and Mass are distinct physical quantities."}]
      }, {
        "name": "Mass",
        "aliases": [],
        "evidence": [{"passage": 1, "quote": "Force and Mass are distinct physical quantities."}]
      }],
      "relations": []
    },
    "attempts": [{
      "id": "attempt-1",
      "sourceVersion": "version-hash",
      "outcome": "completed",
      "output": "{\"concepts\":[],\"relations\":[]}",
      "latencyMs": null,
      "costMicros": null
    }]
  }]
}
```

The illustrative empty output above misses both labeled concepts; it is an **excessive abstention**, not a correct answer. Useful abstention requires empty gold concepts/relations and a valid empty extraction. Label real cases independently of the predictions. Include all failed/rejected/retried calls rather than selecting the best retry.

Bounds align to the current extraction window: up to 100 cases, 500 total attempts, 20 attempts per case, eight passages of 1,800 characters each (the Phase 9 explicit-window bound; legacy extraction still samples 1,200), ten gold concepts, fifteen gold relations and six approved aliases per concept. Input files are capped at 5 MB, outputs at 20,000 characters per attempt. Case IDs are unique across the dataset; attempt IDs are unique within each case. Duplicate/ambiguous labels and unsupported gold quotations are rejected. Gold evidence uses one-based passage indices; physical PDF page is the corresponding passage's `page`.

Completed attempts require an output string in the production extraction JSON contract. Failed attempts require `output: null`; never retain partial private model text just to benchmark a failure. Each attempt supplies nullable `latencyMs` (0–86,400,000) and `costMicros` (integer microdollars, 0–1,000,000,000). Unknown is null, never zero. A zero is an explicit recorded value. Cost is not inferred from model names or current pricing.

Gold relations use canonical gold concept names and one of `prerequisite_of`, `part_of`, `related_to`, `applied_in`, `depends_on`, with source evidence. `related_to` is symmetric. Other types and directions are scored exactly: no undocumented inverse-type equivalence. A quote containing both endpoints is not proof of a prerequisite; human labeling must decide that independently.

## Interpreting metrics

- Concept and relation TP/FP/FN, precision, recall and F1 are microaggregated over **every attempt**, including retry failures as missed gold items. Empty denominators are null, not a perfect score. A heavily retried case therefore contributes more than a one-attempt case; per-attempt results remain available.
- Identity matches through approved canonical names/aliases only. Merging multiple gold concepts into one prediction yields a merge error, false positive and missed gold concepts. Multiple predictions for one gold identity yield split errors and extra false positives. Unapproved predicted aliases are counted separately. This does not grade paraphrases or discover semantic equivalence.
- Relationship direction/type errors are counted separately from strict relation identity. A semantically wrong edge can still have valid source attribution; production parser acceptance is a separate `accepted` status, not semantic approval.
- Attribution checks each accepted claim's exact normalized quotation and physical PDF page against the case's approved evidence, independently of semantic correctness. Chunks on the same physical page share page attribution. Attempts with a stale source version are rejected before scoring. This assumes that the supplied passage manifest/version binding is trustworthy; it does not independently verify the original PDF or storage.
- Parser-invalid, stale-source and provider-failed attempt counts remain explicit. They do not count as useful abstention. An empty valid output on nonempty gold is excessive abstention.
- Known recorded cost includes invalid, stale and failed attempts where supplied. `totalMicros` is null if any attempt cost is unknown; known sums are not presented as the complete bill. Recorded latency p50/p95 use nearest-rank known values and disclose missing counts. These are supplied measurements, not measured provider calls.
- `offlineScoringMs` measures local validation/scoring wall time only. It is not extraction latency, worker throughput or serving performance. Dataset fingerprint uses the serialized validated input, so changed labels, case order or attempts produce a new fingerprint. Preserve prior reports when comparing experiments.

## Remaining research and release gates

Before quality sign-off, freeze an independently human-reviewed set across at least two authorized **real** courses, preserve all failure cases and review records, and measure actual provider latency and complete failed/retried-call cost. Evaluate citation accuracy, semantic relation validity, identity errors and abstention separately. Do not treat self-reported model confidence as truth.

Temporal replay/knowledge-tracing experiments, human identity-correction UX, graph-assisted retrieval A/B comparisons, calibrated assessment quality, real worker throughput/queue recovery and privacy/retention review remain open. This offline scorer does not complete Phase 6, earlier phase gaps or hosted release checks. No new worker service, Kubernetes or collaborative sharing is introduced.
