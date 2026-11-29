# Knowledge Mirror Phase 7 — local integration hardening

October 21, 2026. The original Knowledge Mirror plan defined phases 0–6. The owner's request to begin Phase 7 is being implemented as a local integration-hardening extension, starting with the previously open real Inngest event-chain gate. This is not authorization for hosted deployment, paid evaluation or release enablement.

## Real local worker diagnostic

```sh
STUDY_INNGEST_CLI=/absolute/path/to/installed/inngest \
  node --import tsx scripts/check-knowledge-worker.ts
```

Package entrypoint: `npm run check:knowledge-mirror:worker`. Use `/usr/local/bin/node` for the direct invocation on machines with the known Node launcher problem. The CLI must already be installed; the script does not download or update dependencies. It accepts no arguments and requires an absolute `STUDY_INNGEST_CLI` before creating resources.

The diagnostic:

1. Creates a temporary SQLite database, local document storage, SDK endpoint and actual Inngest Dev Server on loopback random ports.
2. Clears inherited environment credentials before dynamic application imports. The CLI child gets an isolated temporary HOME/TMPDIR and an allowlisted environment. No `.env` is loaded. A dependency symlink allows the existing PDF worker to resolve installed modules while keeping storage in the temporary directory.
3. Uses fictional Canvas list/metadata/download responses and a real synthetic two-page PDF. The AI adapter's request is intercepted with a controlled structured response, explicit fixture pricing and operating budgets. Unexpected non-loopback requests are blocked in the SDK process. This is not a live OpenAI or Canvas request.
4. Enables import and separate Knowledge Mirror automation consent through the authenticated API, then dispatches a real import event to Inngest. Existing import functions prepare page-bearing chunks, queue extraction, and the actual registered extraction function publishes the source-grounded graph. The authenticated source viewer returns the real fixture PDF.
5. Observes actual SDK `onRunComplete` hooks before asserting completion. It checks two concepts, one unreviewed relation, page-two evidence, no inferred student exposure/mastery, a succeeded automatic run and exactly one controlled provider call.
6. Sends a second real import event for the unchanged file and waits for the whole function. It verifies no download/new job/provider call. A fresh replay event for the same extraction run also completes without another provider call.
7. Changes only the disposable source version, queues a new real extraction event, holds the controlled provider response and disables/re-enables automation through the authenticated API. The late result must fail its consent-revision publication fence. Two usage attempts remain recorded, including the conflict; the changed source has no published graph.
8. Stops the local CLI and SDK server, releases held fixture calls, deletes stored fixture files and removes the temporary database/directory. No student's account or project release flags are changed.

The dependency symlink reads the project's installed `node_modules`; the diagnostic never modifies it. The SDK process uses only synthetic credentials and temporary data. Successful local Dev Server transport does not prove production signatures, hosted registration/cron/retries, school permissions, provider quality or complete-document coverage. Existing forged-signature tests cover a separate boundary.

## Remaining gates after this slice

| Area | Current evidence | Still required |
| --- | --- | --- |
| Canvas extraction | Real local event transport with synthetic Canvas/PDF/provider; bounded queues, version/revocation fixtures | Full-document windows, exhausted-run recovery UX, real authorized course permissions and coverage/cost evaluation |
| Tracking | Stable message IDs, explicit user attribution, replayable source-backed events | Explicit views, durable practice/assessment producers, correction/retraction UX and evaluated assessment standards |
| Explorer | Graph/list, evidence/history, explicit assignment handoff, keyboard/mobile browser checks | Manual assistive-technology and authorized real-course visual review |
| Review suggestions | Explicit self-report/clear, source/reason/deadline evidence; no question-to-weakness inference | Real-course usefulness, reviewed prerequisites, assessment evidence and spaced-review policy |
| Research | Offline fixed-label scorer, bounded manifests, synthetic failure detection | Independently reviewed authorized real-course dataset, complete measured costs/latency, temporal/retrieval/identity experiments and privacy review |
| Operations/release | Local diagnostic plus existing disposable MySQL/signature/release-off checks | Separately authorized isolated staging migration, sign-in/private-storage/worker recovery, hosted cron/signatures and an owner-reviewed pilot decision |

No phase-complete percentage or local test substitutes for these remaining checks. The next local hardening ticket is full-document bounded extraction/recovery, followed by correction/accessibility work. Hosted execution and real paid provider tests remain separate actions requiring their applicable authorization.

## Phase 8 follow-up: recovery controls

The assignment Sources panel now exposes bounded current-source extraction status, explicit extraction/eligible retry, remaining durable attempt allowance, artifact-withdrawal and expired-lease states. It reads ten sources per page without generating work on load/poll. Invalid operating-rate settings fail before manual job creation. Exhausted/terminal limits remain enforced; source or configuration changes create their own version key. This supplies the eligible-retry UX part of the first matrix row; full-document coverage and reviewed exhausted-run recovery policy remain open.

## Phase 9 follow-up: explicit text windows

Extended text processing now supports up to 32 explicitly requested windows of eight chunks/1,800 characters. Existing automatic extraction remains v1; no background full-document fan-out was enabled. Current-source coverage, limited text and failed windows are visible in Sources. Manifest tokens prevent stale or delayed retries from advancing to another window; publication protects later-prefix edits. The real local worker diagnostic includes a v2 window event and verifies its coverage completion. The additive nullable window column was tested on disposable MySQL migration replay; it has not been deployed. Real-course coverage/quality/cost evaluation and processing beyond the stated limits remain open.

### Phase 10 relationship feedback

Controlled SQLite and disposable MySQL fixtures cover concurrent duplicate reports, conflicting retry identity reuse, foreign actors, cross-origin rejection, invalid actions, source withdrawal, preserved clear history, unchanged progress/unreviewed status, no provider spend, and account-deletion cascades. Browser fixtures cover failed-save retries and clearing from the inspector. The 600-record course history cap is explicitly truncated; no authoritative semantic corrections or human-approved prerequisites are produced. Real-course review and assistive-technology validation remain open.

### Phase 11 correction proposals

Correction previews are local reads, and an explicit save revalidates current owned evidence and structural policy. No new provider or background call is added. Unit fixtures cover no-op/symmetric/self/duplicate/cycle/partial-graph rejection; both databases cover persisted proposal replay, conflicting retry action, append-only clearing and unchanged graph/progress. Approval, concept/alias editing, real-course semantic quality and manual accessibility gates remain open. Candidate edges remain unreviewed.
