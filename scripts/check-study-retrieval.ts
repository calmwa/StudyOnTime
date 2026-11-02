import { retrieveStudyPassages } from "../lib/study-retrieval";
import { retrievalEvalChunks, retrievalEvalQuestions } from "../tests/fixtures/study-retrieval-eval";
let hits=0,answerable=0,abstentions=0,missing=0;
for (const item of retrievalEvalQuestions) {
  const found=retrieveStudyPassages(retrievalEvalChunks,item.question,3);
  if (item.expected) {
    answerable++;
    if (found.some(chunk=>chunk.id===item.expected)) hits++;
    else console.log(`Retrieval miss: ${item.question} (expected ${item.expected})`);
  } else { missing++; if (!found.length) abstentions++; }
}
console.log(`Synthetic lexical retrieval: ${hits}/${answerable} answerable questions include the expected passage in the first three results.`);
console.log(`Unrelated questions: ${abstentions}/${missing} return no passages. Total questions: ${retrievalEvalQuestions.length}.`);
console.log("No provider calls. This measures retrieval on short synthetic passages, not generated-answer accuracy or production readiness. Use the same fixture to benchmark semantic/hybrid retrieval.");
