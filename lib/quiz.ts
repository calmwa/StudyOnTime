export interface GroundedQuiz {
  questions: { question: string; answer: string; explanation: string; source: number }[];
}

/** Reject malformed model output and references to material not supplied to it. */
export function parseGroundedQuiz(text: string, sourceCount: number): GroundedQuiz {
  const parsed = JSON.parse(text.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, ""));
  if (!parsed || !Array.isArray(parsed.questions) || parsed.questions.length < 3 || parsed.questions.length > 5) {
    throw new Error("Expected 3–5 quiz questions");
  }
  for (const question of parsed.questions) {
    if (!question || ["question", "answer", "explanation"].some((key) => typeof question[key] !== "string" || !question[key].trim() || question[key].length > 10000)
      || !Number.isInteger(question.source) || question.source < 1 || question.source > sourceCount) {
      throw new Error("Invalid quiz question or source reference");
    }
  }
  return parsed;
}
