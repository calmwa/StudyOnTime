/** Stable diagnostics only; provider bodies and credentials never enter status. */
export const knowledgeAuthenticationBlocked = (code: string | null) => code === "provider_authentication_failed";
export const knowledgeFailureCode = (code: string | null) => code && [
  "provider_unavailable", "provider_authentication_failed", "provider_request_failed",
  "provider_timeout", "provider_output_limit", "provider_incomplete", "provider_failed", "provider_empty",
  "invalid_model_output", "extraction_failed", "source_unavailable_or_changed",
  "source_or_alias_conflict", "automation_stopped", "artifacts_withdrawn", "attempts_exhausted",
].includes(code) ? code : null;
