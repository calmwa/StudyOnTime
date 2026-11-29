# Knowledge extraction recovery

November 2, 2026. This is a bounded operational recovery path within the original Knowledge Mirror plan. The semester showcase assignment does not change the product roadmap.

## Authentication failures

An OpenAI authentication rejection records `provider_authentication_failed` and stops that run after the actual attempted call. Duplicate worker delivery, ordinary extraction requests, automated scans and explicit coverage-window requests cannot retry it. The attempt count is preserved rather than artificially increased to three. Student status shows that the provider connection needs repair; original PDFs remain available. Read APIs expose only allowlisted diagnostic codes.

Repair the explicit target environment's provider configuration and validate it with a read-only metadata request before considering another generation. A valid local staging key does not establish that the hosted deployment has received the same secret.

## One explicit owner recovery

The server-only `KNOWLEDGE_EXTRACTION_RECOVERY_OWNER_ID` setting grants recovery authority to one authenticated application user. It is separate from practice-review authority and grants nothing when unset. Both existing feature release gates apply. The owner may recover only their own current, accessible material.

After confirming the target environment, source and provider repair, send an authenticated same-origin request:

```http
POST /api/knowledge-mirror/extractions/recovery
Content-Type: application/json

{"runId":"<original 64-character extraction run ID>"}
```

The API accepts only the run ID. It does not accept attempt counts, budget overrides, source text, provider credentials, user IDs or model output. Recovery supports an original manual document extraction with an authentication failure, or an exhausted operational failure (`extraction_failed`, `provider_unavailable`, `provider_request_failed`, `provider_timeout`). Old generic failures require operator investigation before using this path; the code cannot retrospectively establish their cause. Invalid model output and source/publication conflicts are excluded. Automatic runs, explicit coverage windows, changed source manifests, changed provider/model configurations and recovery descendants are excluded.

The request creates a deterministic, separate recovery run with at most three attempts: at most six attempts across an original run and its single recovery, fewer when authentication stops a run early. Repeating or concurrently submitting the original request reuses the same recovery run. An exhausted recovery cannot create another recovery. Original attempts, timestamps, failure codes, source/pipeline versions and usage records remain intact. Ordinary document requests and status reads use the recovery when present. Recovery generation uses the existing worker, source checks, shared usage admission and monetary reservations; it does not reset an allowance or imply a refund. The request saves a durable queue; it does not prove worker delivery or extraction success.

Record both original and recovery IDs privately, source/version checks, event outcomes, actual attempt counts, retained reservations and human review results. Keep failed cases when later trials pass. A successful extraction still requires human quotation, concept and relationship review before practice packages can bind to that evidence. This path does not approve practice, establish mastery or enable production release.
