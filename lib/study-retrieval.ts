/** Bounded lexical baseline. Keep this separate from legacy RAG and benchmark
 * semantic retrieval against it before enabling a managed index. */
export interface StudyRetrievalChunk { id: string; document_id: string; content: string; score: number; }
const stop = new Set("the a an and or but if then than for from with into onto in on at of to is are was were be been this that these those it its as by about how what when where why who which i me my you your can could should would do does did please tell explain more example give use using used says say lecture slides slide notes assignment homework section help start approach need".split(" "));
const symbols: Record<string,string> = { "σ":"sigma", "τ":"tau", "δ":"delta", "ω":"omega", "ρ":"rho", "ε":"epsilon", "θ":"theta" };
export function studyTerms(text: string) {
  return [...new Set((text.toLowerCase().replace(/[στδωρεθ]/g,s => ` ${symbols[s]} `).match(/[\p{L}\p{N}]+/gu) || []).filter(t => t.length > 1 && !stop.has(t)).map(t => t.length > 4 && t.endsWith("s") && !t.endsWith("ss") ? t.slice(0,-1) : t))];
}
export function studyRetrievalQuery(question: string, assignment: string, previousQuestion = "", explicitFollowUp = false) {
  const terms = studyTerms(question);
  const refersBack = explicitFollowUp || (/\b(it|that|those|this|them|more|example)\b/i.test(question) && terms.length <= 6);
  // A new topic must not retrieve old lectures merely because the last turn did.
  if (refersBack && previousQuestion) return `${question}\n${previousQuestion.slice(0, 2000)}`;
  return terms.length ? question : `${question}\n${assignment.slice(0, 2000)}`;
}
export function retrieveStudyPassages<T extends StudyRetrievalChunk>(chunks: T[], query: string, limit = 6): T[] {
  const terms = studyTerms(query);
  if (!terms.length || !chunks.length) return [];
  const prepared = chunks.map(chunk => ({chunk,words:studyTerms(chunk.content),length:Math.max(1,chunk.content.length)}));
  const average = prepared.reduce((n,c) => n+c.length,0)/prepared.length;
  const frequency = new Map(terms.map(term => [term,prepared.filter(c => c.words.includes(term)).length]));
  const ranked = prepared.map(({chunk,words,length}) => {
    let matched = 0;
    const score = terms.reduce((sum,term) => {
      if (!words.includes(term)) return sum;
      matched++;
      const idf = Math.log(1+(chunks.length-(frequency.get(term) || 0)+0.5)/((frequency.get(term) || 0)+0.5));
      return sum+idf/(0.25+0.75*length/average);
    },0);
    return {...chunk,score:score*(matched/terms.length)};
  }).filter(c => c.score > 0).sort((a,b) => b.score-a.score || a.id.localeCompare(b.id));
  const selected: T[] = [], seen = new Set<string>(), perDocument = new Map<string,number>();
  for (const chunk of ranked) {
    const key = chunk.content.replace(/\s+/g," ").trim();
    if (seen.has(key) || (perDocument.get(chunk.document_id) || 0) >= 3) continue;
    selected.push(chunk); seen.add(key); perDocument.set(chunk.document_id,(perDocument.get(chunk.document_id) || 0)+1);
    if (selected.length >= Math.max(1,Math.min(limit,6))) break;
  }
  return selected;
}
