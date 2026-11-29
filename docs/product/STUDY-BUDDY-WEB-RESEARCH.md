# Research-backed Study Buddy

Approved November 11, 2026 in [product direction](STUDY-BUDDY-PRODUCT-DIRECTION.md). This extends the original project roadmap, independently of the semester assignment.

Students receive a quick answer by default. Detailed lesson is an explicit option in both the assignment workspace and dashboard panel, and a follow-up action on supported workspace answers. Lessons contain intuition, steps, a hypothetical example, common mistakes and an optional understanding check. Sections and references use native dropdowns. The existing thinking animation and reduced-motion behavior remain shared.

General explanations use public web research, with available selected class PDFs as supplementary evidence. Instructor requirements come from assignment instructions and class evidence; the web cannot supply missing private facts. Students can choose class-only help. Web-supported questions do not require a PDF. Dashboard research is ephemeral and uses either one explicitly selected owned course or general study with no course context; it does not create a synthetic assignment or persistent course workspace.

## Request flow

1. Authenticate, check ownership, source access, request limits and daily cost admission.
2. Plan a bounded generic public academic topic with search tools disabled. Course requirements bypass public search. Obvious identifiers and private labels are rejected; this is a guard, not a proof of complete anonymization.
3. Send only the generic topic to a separate OpenAI Responses web-search request. Require one completed search, consulted-source URLs and provider citation annotations. Class files and full conversations do not accompany this request. Treat retrieved text as untrusted evidence.
4. Synthesize with search tools disabled, using research notes, canonical assignment context and bounded class passages. Require structured output and validate citations. Web notes are summaries, not verbatim page quotations; class/assignment quotations must exactly match supplied evidence. Reject fabricated reference numbers and incomplete lessons.
5. Recheck current source versions and assignment revision, then save through the existing optimistic concurrency boundary. Hide stale answers after source withdrawal or assignment changes. Server-only research snapshots expire for reuse after 30 minutes and never reach the browser. Dashboard responses remain ephemeral.

## Operations and expense

`STUDY_WEB_RESEARCH_ENABLED` defaults false; overall Study Buddy release controls still apply. Planning and public search use the configured OpenAI model/key. Final synthesis optionally uses the server-only `STUDY_TUTOR_MODEL`; each model requires explicit rates and passes the same monetary admission checks. Preview uses `gpt-5.4-mini` for synthesis after unreliable nano lesson trials; this remains subject to independent educational review. `STUDY_WEB_SEARCH_USD` defaults to 0.01 per search, checked against [OpenAI pricing](https://developers.openai.com/api/docs/pricing) on November 11. See the [official web-search guide](https://developers.openai.com/api/docs/guides/tools-web-search) for annotations, consulted sources and tool controls.

Planning, research and final synthesis share existing per-user daily text admission and monetary controls. Reserve model input/output, a conservative 128,000-token search context and one tool fee before dispatch. Record actual token usage and tool calls in the existing usage ledger. Unknown expense retains its reservation. No schema migration, cap increase or automatic provider retry. Research failure is visible; class context may still support a response. Budget/configuration errors remain explicit.

A diagnostic `preview:true` on the assignment endpoint runs the same authenticated, rate-limited, cost-accounted generation and source checks without saving chat or learning events. It is used for controlled staging evaluation, not exposed as a student setting and does not bypass usage accounting.

## Remaining quality and release gates

Contract checks establish source identity, quotation matching and output structure. They do not independently verify reasoning, arithmetic, units, source reliability or learning outcomes. Worked examples are labeled hypothetical; understanding checks do not establish mastery. A fixed human-reviewed real-course evaluation must cover conceptual, quantitative, ambiguous and conflicting-source questions, citation support, privacy, follow-up quality, latency and failure behavior. Retain failures alongside retries. Existing Knowledge Mirror evidence gaps and pilot/production gates remain open. Research implementation does not mark the persistent course-only workspace milestone complete.

The [fixed evaluation queue](../features/study-buddy/STUDY-BUDDY-RESEARCH-EVALUATION.md) retains the first real provider failures and identifies the next human review cases. Provider schemas now require the requested lesson shape and factual-section citation markers. Research accepts up to twelve distinct provider-verified references. These constraints improve output structure without proving the cited claims or worked examples correct.
