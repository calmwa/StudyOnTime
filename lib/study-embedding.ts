import { beginStudyUsage, recordStudyUsage, recordFailedStudyUsage, trySettleStudyUsage } from "./study-usage";
import { embedStudyText, EMBEDDING_MODEL } from "./study-vector-client";

/** Each actual batch/query attempt has its own record, including worker retries. */
export async function trackedStudyEmbedding(userId: string, feature: "index_embedding" | "query_embedding", input: string[]) {
  const id = await beginStudyUsage(userId, feature, "openai", EMBEDDING_MODEL, { texts: input, maxOutputTokens: 0 });
  try {
    const result = await embedStudyText(input);
    await recordStudyUsage(userId, id, { inputTokens: result.reportedInputTokens ?? undefined, outputTokens: 0 });
    await trySettleStudyUsage(userId, id, "succeeded");
    return result;
  } catch (error) {
    await recordFailedStudyUsage(userId, id, error);
    await trySettleStudyUsage(userId, id, "failed");
    throw error;
  }
}
