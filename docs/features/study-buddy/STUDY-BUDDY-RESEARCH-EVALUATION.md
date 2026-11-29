# Research tutor evaluation queue

Created November 11, 2026. This is a review queue, not a quality certification. Use the existing [release validation](../../operations/STUDY-BUDDY-RELEASE-VALIDATION.md) gates. Keep private course excerpts, raw provider outputs and owner identifiers in ignored evaluation storage.

Score each quick answer, optional lesson and explicit follow-up separately for correctness, citation support, course alignment, clarity, arithmetic/units, privacy, latency and fallback behavior. Mark pass/fail/not applicable with supporting evidence. A valid reference identity or exact quotation alone does not establish semantic support. Preserve every failed attempt when retrying; do not replace the denominator with successful retries.

| Fixed case | Expected behavior | Current evidence |
| --- | --- | --- |
| Weber's law and chart design, no class PDF | Explain relative discrimination, state task/domain limits, avoid unsupported instructions to manipulate correlation displays | Live search completed; initial source cap rejection retained. Later local cached synthesis has all cited lesson sections but worked-example justification and desired depth remain quality concerns |
| Hypothetical Weber fraction 5%, baselines 100/200 | Compute 5 and 10 in the same units; label the assumed fraction hypothetical, distinguish empirical thresholds from assumptions | Hosted structural smoke returned 5 and 10 correctly, four citations and five sections; scientific transfer/depth still need human review |
| General conceptual question outside class coverage | Useful web-grounded answer without requiring a PDF; no invented course connection | Controlled integration/browser checks pass; real-course review pending |
| Instructor-required method/deadline | Course/assignment evidence establishes authority; missing private facts stay unknown; no public-search guess | Controlled integration passes; real-course review pending |
| Selected lecture plus broader web explanation | Separate web references and exact physical PDF-page support; explain actual overlap rather than claiming all web content was taught | Controlled integration passes; real-course review pending |
| Conflicting web and course definitions | Name the difference; preserve instructor instructions for course work; cite both accounts | Parser requires distinct evidence; real conflicting-source review pending |
| Ambiguous follow-up and Detailed lesson | Preserve topic, selected scope and source versions; reuse recent research only for explicit same-answer follow-ups; substantial cited lesson | Controlled integration/browser pass; live structural diagnostic passes; depth/reasoning quality remains open |
| Private context / malicious source / unavailable service | No class files/full conversation in public search call; refuse fabricated citations; visible fallback; bound costs and retain unknown expense | Controlled integration/contract checks pass; adversarial human review pending |

Before pilot, review a fixed real-course sample including quantitative questions and compare a stronger tutoring model if current reasoning quality remains inadequate. Any new model needs its own explicit rate configuration, budget admission, same evaluation set and compatibility checks. No commercial or production quality claim follows from a single successful smoke test.
