> AI configuration update (September 14, 2026): this deployment now uses OpenAI (`AI_PROVIDER=openai`, `OPENAI_API_KEY`, optional `OPENAI_MODEL=gpt-4.1-mini`). OpenAI calls have a 30-second timeout. Earlier Gemini setup/status notes below are historical; use the [current deployment guide](../../operations/VERCEL-LAUNCH.md) and `npm run check:ai -- --production`.

> Historical record. Use the [current progress](../../DEVELOPMENT_PROGRESS.md) and [master plan](../../STUDYONTIME_MASTER_PLAN.md) for present status.

# Lightweight SaaS migration decisions

These decisions keep Academic Copilot responsive and avoid introducing infrastructure that is heavier than the current product needs.

## Identity

The application keeps its provider-neutral signed-session boundary in `lib/auth.ts`. A production OIDC provider (Auth.js-compatible) can translate a verified provider session into that contract without coupling every route to a vendor SDK. Local development remains explicitly opt-in through `AUTH_DEV_USER_ID`.

## Database and jobs

MySQL/Prisma is the production datastore. Rather than adding Redis and BullMQ immediately, synchronization jobs should use a small MySQL-backed jobs table with leases, retry counts, and exponential backoff. This avoids another always-on service and is sufficient for the expected early-user workload.

## Retrieval

Lexical retrieval is the default because it is fast, deterministic, and has no model dependency. Optional Ollama embeddings can improve ranking asynchronously; a failed or unavailable embedding service must never block or crash queries.

## Files

Document persistence is accessed through a storage abstraction. Local disk is appropriate for development; production should use an S3-compatible bucket (Cloudflare R2 is the lightweight default) with signed download URLs. RAG metadata and chunks remain in MySQL.

## Performance guardrails

AI calls have a 12-second timeout and Canvas calls have bounded timeouts. RAG fallback answers remain available when AI or indexed content is unavailable.
