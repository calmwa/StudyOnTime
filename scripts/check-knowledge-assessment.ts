import { assessKnowledgePractice, ASSESSMENT_POLICY } from "../lib/knowledge-mirror-assessment";
import { assessmentCases } from "../tests/fixtures/knowledge-assessment";
/** Fixed synthetic evaluation only. No environment, DB, network or file loader. */
if (process.argv.length > 2) { process.stderr.write("Usage: check-knowledge-assessment.ts (fixed synthetic cases only)\n"); process.exitCode=1; }
else {
  const cases=assessmentCases();let passed=0,scored=0,deferred=0;
  for(const fixture of cases) {
    const result=assessKnowledgePractice(fixture.rubric,fixture.response,fixture.scope);
    if(result.status==="scored") scored++;else deferred++;
    if(!result.verified && (fixture.reason ? result.status==="deferred" && result.reason===fixture.reason : result.status==="scored" && result.score===fixture.score)) passed++;
  }
  process.stdout.write(JSON.stringify({policy:ASSESSMENT_POLICY,synthetic:true,cases:cases.length,passed,scored,deferred,providerCalls:0,masteryUpdates:0,releaseEvaluated:false},null,2)+"\n");
  if(passed!==cases.length) process.exitCode=1;
}
