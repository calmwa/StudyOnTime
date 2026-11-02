import { configuredAIModel, configuredAIProvider, generateAIResponse, type AIMessage, type AIProvider } from "./ai";
import { studyCostEnabled } from "./study-cost";
import { beginStudyUsage, recordStudyUsage, recordFailedStudyUsage, trySettleStudyUsage } from "./study-usage";

/** Keep older Study Buddy query/quiz routes inside the same operating budget.
 * Their existing deterministic fallbacks handle a denied provider request. */
export async function generateLegacyStudyResponse(userId: string, messages: AIMessage[], requestedProvider?: AIProvider) {
  if (!studyCostEnabled()) return generateAIResponse(messages, requestedProvider);
  const provider = configuredAIProvider();
  if (requestedProvider && requestedProvider !== provider) throw new Error("The requested AI provider is not enabled");
  const id = await beginStudyUsage(userId, "answer", provider, configuredAIModel(provider), { texts: messages.map(message => message.content), maxOutputTokens: 4096 });
  try {
    const result = await generateAIResponse(messages, requestedProvider);
    await recordStudyUsage(userId, id, result.usage, result.model);
    await trySettleStudyUsage(userId, id, "succeeded");
    return result;
  } catch (error) {
    await recordFailedStudyUsage(userId, id, error);
    await trySettleStudyUsage(userId, id, "failed");
    throw error;
  }
}
