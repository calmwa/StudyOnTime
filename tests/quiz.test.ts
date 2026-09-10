import assert from "node:assert/strict";
import test from "node:test";
import { parseGroundedQuiz } from "../lib/quiz.ts";

const questions = [1, 2, 3].map(source => ({ question: "Explain this concept", answer: "A source-backed answer", explanation: "Supporting detail", source }));

test("accepts fenced quizzes with valid citations", () => {
  assert.deepEqual(parseGroundedQuiz("```json\n" + JSON.stringify({ questions }) + "\n```", 3), { questions });
});

test("rejects fabricated citations and malformed model output", () => {
  assert.throws(() => parseGroundedQuiz(JSON.stringify({ questions }), 2));
  for (const value of [null, {}, { questions: [] }, { questions: [null, null, null] }, { questions: questions.map(q => ({ ...q, answer: 42 })) }]) {
    assert.throws(() => parseGroundedQuiz(JSON.stringify(value), 3));
  }
});
