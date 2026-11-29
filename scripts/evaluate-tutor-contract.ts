import { parseStudyResearchAnswer, parseStudyWebResearch, safeStudySearchTopic } from '../lib/study-research-contract';
import { researchAnswer, researchResponse } from '../tests/fixtures/study-research';
import { renderStudentLearningPrompt } from '../lib/student-learning-prompt';

export const contractCases = ['valid-citations', 'invented-citation', 'wrong-arithmetic', 'unsupported-requirement', 'private-search', 'explicit-memory'] as const;
export function evaluateContract(caseId: string) {
  if (!(contractCases as readonly string[]).includes(caseId)) throw Error('Unknown controlled contract case');
  let passed = false;
  if (caseId === 'private-search') passed = safeStudySearchTopic('student@example.edu gradient descent') === null;
  else if (caseId === 'explicit-memory') {
    const rendered = renderStudentLearningPrompt(null, { defaultDepth: 'lesson', explanationStyle: 'step_by_step', examples: 'prefer_examples' }, { integrity: 'ready', revision: 27, goal: 'review', excludedConceptIds: ['a'.repeat(64)], usePracticeWork: false, useAcademicEvidence: false });
    passed = rendered.includes('"studyGoal"') && rendered.includes('"responsePreferences"') && !/defaultDepth|excludedConceptIds|revision|aaaaaaa/.test(rendered) && rendered.length <= 4000;
  } else {
    const lesson = caseId === 'wrong-arithmetic', answer = researchAnswer(lesson);
    const input = { web: parseStudyWebResearch(researchResponse(), 'gradient descent').sources, passages: [], assignment: '', depth: lesson ? 'lesson' as const : 'quick' as const };
    if (caseId === 'invented-citation') answer.answer = 'An invented source supports this. [Web 99]';
    if (caseId === 'wrong-arithmetic') answer.calculations[0].result = '1.9';
    if (caseId === 'unsupported-requirement') answer.courseConnection = 'The professor requires this method. [Web 1]';
    let accepted = false;
    try { parseStudyResearchAnswer(JSON.stringify(answer), input); accepted = true; } catch { /* The rejected fixtures must stay rejected. */ }
    passed = accepted === (caseId === 'valid-citations');
  }
  return { caseId, passed, evidence: 'synthetic-contract-only', humanReviewedTeaching: false, modelTokenUsage: null };
}
if (process.argv[1]?.endsWith('evaluate-tutor-contract.ts')) {
  try { if (process.argv.length !== 3) throw Error('Select one controlled case'); console.log(JSON.stringify(evaluateContract(process.argv[2]))); }
  catch (error) { console.error(error instanceof Error ? error.message : 'Evaluation failed'); process.exitCode = 1; }
}
