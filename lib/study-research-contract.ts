import { checkStudyCalculations } from "./study-calculation.ts";
export interface StudyWebCitation { url: string; title: string; retrievedAt: string; }
export interface StudyResearchSnapshot { query: string; text: string; sources: StudyWebCitation[]; retrievedAt: string; }
export interface StudyLesson { intuition: string; steps: string; example: string; mistakes: string; check: string; }
export type StudyAnswerDepth = "quick" | "lesson";

/** Links only: the application never fetches arbitrary model-provided URLs. */
export function safeStudyWebUrl(value: unknown): string | null {
  if (typeof value !== "string" || value.length > 2048 || /[\u0000-\u0020\u007f]/.test(value)) return null;
  try {
    const url = new URL(value), host = url.hostname.toLowerCase();
    if (!["https:", "http:"].includes(url.protocol) || url.username || url.password || (url.port && !["80", "443"].includes(url.port)) || !host.includes(".") || /^[\d.]+$/.test(host) || host.includes(":") || /(?:^|\.)(?:localhost|local|internal|test|invalid)$/.test(host)) return null;
    for (const key of [...url.searchParams.keys()]) {
      if (/^(?:token|access_token|api_key|key|signature|authorization|password|credential|sig|session|verifier|x-amz-.+|x-vercel-protection-bypass)$/i.test(key)) return null;
      if (/^(?:utm_.+|gclid|fbclid)$/i.test(key)) url.searchParams.delete(key);
    }
    return url.toString();
  } catch { return null; }
}

/** Fail closed on identifiers in the planner's public-topic projection. This
 * does not claim arbitrary text can be completely anonymized by a regex. */
export function safeStudySearchTopic(value: unknown, privateLabels: string[] = []): string | null {
  if (typeof value !== "string") return null;
  const query = value.trim().replace(/\s+/g, " ");
  if (query.length < 3 || query.length > 160 || query.split(" ").length > 20 || !/[\p{L}]/u.test(query) || /https?:|www\.|@|[<>={}\[\]\\]|\d{4,}|\b(?:sk-|Bearer\s|user_|asg-|doc-|canvas-|hw\d|quiz\d)/i.test(query) || !/^[\p{L}\p{N}\p{M}\s.,:;?!()'’‘+*/^%&–—-]+$/u.test(query)) return null;
  const lower = query.toLowerCase();
  if (privateLabels.some(label => label.trim().length >= 3 && lower.includes(label.trim().toLowerCase()))) return null;
  return query;
}

export const STUDY_RESEARCH_PLAN_SCHEMA = { name: "study_research_plan", schema: {
  type: "object", additionalProperties: false, required: ["intent", "searchQuery"], properties: {
    intent: { type: "string", enum: ["learning", "course_requirement"] }, searchQuery: { anyOf: [
      { type: "string", minLength: 3, maxLength: 160, pattern: "^[^@<>{}=\\[\\]\\\\\\s]+(?:\\s+[^@<>{}=\\[\\]\\\\\\s]+){0,11}$" },
      { type: "null" },
    ] },
  },
} };

export function parseStudyResearchPlan(raw: string, privateLabels: string[] = []) {
  const input = JSON.parse(raw);
  if (!input || Object.keys(input).sort().join() !== "intent,searchQuery" || !["learning", "course_requirement"].includes(input.intent) || !(input.searchQuery === null || typeof input.searchQuery === "string")) throw new Error("Invalid research plan");
  if (input.intent === "course_requirement") return { intent: "course_requirement" as const, query: null };
  return { intent: "learning" as const, query: safeStudySearchTopic(input.searchQuery, privateLabels) };
}

/** Convert provider-issued search annotations, not generated bibliography URLs,
 * into bounded research notes. Notes are AI summaries, not verbatim web quotes. */
export function parseStudyWebResearch(data: unknown, query: string, now = new Date()): StudyResearchSnapshot {
  const result = data as { status?: unknown; error?: unknown; output?: { type?: string; status?: string; action?: { type?: string; sources?: { url?: string }[] }; content?: { type?: string; text?: string; annotations?: { type?: string; url?: string; title?: string; start_index?: number; end_index?: number }[] }[] }[] };
  if (!result || result.status !== "completed" || result.error || !Array.isArray(result.output)) throw new Error("Web research incomplete");
  const searches = result.output.filter(item => item.type === "web_search_call");
  if (searches.length !== 1 || searches[0].status !== "completed" || searches[0].action?.type !== "search") throw new Error("Web research needs one completed search");
  const consulted = new Set((searches[0].action.sources || []).map(source => safeStudyWebUrl(source.url)).filter(Boolean));
  const sources: StudyWebCitation[] = [], parts: string[] = [], retrievedAt = now.toISOString();
  for (const item of result.output.filter(item => item.type === "message")) for (const block of item.content || []) {
    if (block.type !== "output_text" || typeof block.text !== "string") continue;
    let text = block.text;
    const insertions: { offset: number; number: number }[] = [];
    for (const annotation of block.annotations || []) {
      if (annotation.type !== "url_citation") continue;
      const url = safeStudyWebUrl(annotation.url);
      if (!url || !consulted.has(url) || !Number.isInteger(annotation.start_index) || !Number.isInteger(annotation.end_index) || annotation.start_index! < 0 || annotation.end_index! <= annotation.start_index! || annotation.end_index! > text.length) throw new Error("Invalid web citation");
      let index = sources.findIndex(source => source.url === url);
      if (index < 0) {
        if (sources.length >= 12) throw new Error("Too many web citations");
        sources.push({ url, title: typeof annotation.title === "string" && annotation.title.trim() ? annotation.title.replace(/[\u0000-\u001f\u007f]/g, " ").slice(0, 250) : new URL(url).hostname, retrievedAt });
        index = sources.length - 1;
      }
      insertions.push({ offset: annotation.end_index!, number: index + 1 });
    }
    for (const insertion of insertions.sort((a, b) => b.offset - a.offset)) text = text.slice(0, insertion.offset) + ` [Web ${insertion.number}]` + text.slice(insertion.offset);
    parts.push(text.replace(/[^]{0,500}/g, ""));
  }
  const text = parts.join("\n\n").trim();
  if (!sources.length || text.length < 30 || text.length > 8000) throw new Error("Web research lacks bounded cited notes");
  return { query, text, sources, retrievedAt };
}

const textProperty = { type: "string" };
export const STUDY_RESEARCH_ANSWER_SCHEMA = { name: "study_research_answer", schema: {
  type: "object", additionalProperties: false, required: ["status", "answer", "courseConnection", "lesson", "evidence", "calculations"], properties: {
    status: { type: "string", enum: ["supported", "insufficient", "conflicting"] }, answer: textProperty, courseConnection: textProperty,
    lesson: { anyOf: [{ type: "null" }, { type: "object", additionalProperties: false, required: ["intuition", "steps", "example", "mistakes", "check"], properties: { intuition: textProperty, steps: textProperty, example: textProperty, mistakes: textProperty, check: textProperty } }] },
    calculations: { type: "array", maxItems: 6, items: { type: "object", additionalProperties: false, required: ["expression", "result", "units", "meaning"], properties: { expression: {type:"string",maxLength:160,pattern:"^[0-9\\s.+*/^()-]+$"}, result: {type:"string",maxLength:60,pattern:"^-?[0-9]+(?:\\.[0-9]+)?(?:/[0-9]+)?$"}, units: {type:"string",maxLength:40}, meaning: {type:"string",minLength:1,maxLength:200} } } },
    evidence: { type: "array", items: { anyOf: [
      { type: "object", additionalProperties: false, required: ["kind", "source", "quote"], properties: { kind: { type: "string", enum: ["web"] }, source: { type: "integer" }, quote: { type: "string", enum: [""] } } },
      { type: "object", additionalProperties: false, required: ["kind", "source", "quote"], properties: { kind: { type: "string", enum: ["class", "assignment"] }, source: { type: "integer" }, quote: textProperty } },
    ] } },
  },
} };

/** Depth is a structural requirement, not just a suggestion in the prompt. */
export function studyResearchAnswerSchema(depth: StudyAnswerDepth) {
  return { ...STUDY_RESEARCH_ANSWER_SCHEMA, schema: { ...STUDY_RESEARCH_ANSWER_SCHEMA.schema, properties: {
    ...STUDY_RESEARCH_ANSWER_SCHEMA.schema.properties,
    lesson: depth === "lesson" ? { ...STUDY_RESEARCH_ANSWER_SCHEMA.schema.properties.lesson.anyOf[1], properties: {
      ...STUDY_RESEARCH_ANSWER_SCHEMA.schema.properties.lesson.anyOf[1].properties,
      ...Object.fromEntries(["intuition", "steps", "example", "mistakes"].map(key => [key, { type: "string", pattern: "\\[(?:Web [1-9][0-9]*|Class [1-9][0-9]*|Assignment)\\]" }])),
    } } : { type: "null" },
  } } };
}

export function parseStudyResearchAnswer(raw: string, input: { web: StudyWebCitation[]; passages: string[]; assignment: string; depth: StudyAnswerDepth }) {
  const parsed = JSON.parse(raw);
  if (!parsed || !["answer,courseConnection,evidence,lesson,status", "answer,calculations,courseConnection,evidence,lesson,status"].includes(Object.keys(parsed).sort().join()) || !["supported", "insufficient", "conflicting"].includes(parsed.status) || typeof parsed.answer !== "string" || !parsed.answer.trim() || parsed.answer.length > 2500 || typeof parsed.courseConnection !== "string" || parsed.courseConnection.length > 1800 || !Array.isArray(parsed.evidence) || parsed.evidence.length > 10) throw new Error("Invalid research answer");
  if (parsed.status === "insufficient") return { status: "insufficient" as const, content: "I couldn't verify an answer from the available research and class context. Try naming the general topic more specifically, checking the assignment instructions, or choosing another source.", sourceNumbers: [] as number[], webNumbers: [] as number[], assignmentQuotes: [] as string[], lesson: undefined as StudyLesson | undefined };
  const calculations = checkStudyCalculations(parsed.calculations || []);
  const normalize = (text: string) => text.replace(/\s+/g, " ").trim();
  const sourceNumbers: number[] = [], webNumbers: number[] = [], assignmentQuotes: string[] = [];
  // Web identities already come from completed provider searches. Resolve cited
  // numbers directly rather than relying on a duplicate model-written list.
  const sections = [parsed.answer, parsed.courseConnection, ...Object.values(parsed.lesson || {}).filter(value => typeof value === "string")];
  for (const text of sections) for (const marker of String(text).matchAll(/\[Web\s+(\d+)\]/g)) {
    const number = Number(marker[1]);
    if (!input.web[number - 1]) throw new Error("Invalid web reference");
    if (!webNumbers.includes(number)) webNumbers.push(number);
  }
  for (const item of parsed.evidence) {
    if (!item || Object.keys(item).sort().join() !== "kind,quote,source" || !Number.isInteger(item.source) || item.source < 1 || typeof item.quote !== "string") throw new Error("Invalid research evidence");
    if (item.kind === "web") {
      if (!input.web[item.source - 1] || item.quote !== "") throw new Error("Invalid web reference");

    } else if (item.kind === "class" || item.kind === "assignment") {
      const passage = item.kind === "class" ? input.passages[item.source - 1] : item.source === 1 ? input.assignment : undefined;
      if (!passage || normalize(item.quote).length < 12 || item.quote.length > 500 || !normalize(passage).includes(normalize(item.quote))) throw new Error("Unsupported course quotation");
      if (item.kind === "class" && !sourceNumbers.includes(item.source)) sourceNumbers.push(item.source);
      if (item.kind === "assignment" && !assignmentQuotes.includes(normalize(item.quote))) assignmentQuotes.push(normalize(item.quote));
    } else throw new Error("Unknown evidence kind");
  }
  if (!sourceNumbers.length && !webNumbers.length && !assignmentQuotes.length) throw new Error("Evidence required");
  if (input.web.length && !webNumbers.length) throw new Error("Available web research must be used");
  if (parsed.status === "conflicting" && sourceNumbers.length + webNumbers.length + Number(assignmentQuotes.length > 0) < 2) throw new Error("Conflict needs distinct evidence");
  if (parsed.courseConnection.trim() && !sourceNumbers.length && !assignmentQuotes.length) throw new Error("Course connection requires course evidence");
  if (parsed.courseConnection.trim() && !/\[(?:Class\s+\d+|Assignment)\]/.test(parsed.courseConnection)) throw new Error("Course connection needs an explicit class reference");
  const rewrite = (text: string, needsCitation = true) => {
    if (/\[Source\b|https?:\/\//i.test(text)) throw new Error("Unverified reference text");
    if ((text.match(/\[(?:Web|Class|Assignment)\b[^\]]*\]/g) || []).some(marker => !/^\[(?:(?:Web|Class)\s+\d+|Assignment)\]$/.test(marker))) throw new Error("Malformed reference marker");
    let cited = false;
    const rewritten = text.replace(/\[(Web|Class)\s+(\d+)\]|\[Assignment\]/g, (match, kind: string, number: string) => {
      cited = true;
      if (match === "[Assignment]") { if (!assignmentQuotes.length) throw new Error("Unverified assignment reference"); return match; }
      const ids = kind === "Web" ? webNumbers : sourceNumbers, index = ids.indexOf(Number(number));
      if (index < 0) throw new Error("Unverified source reference");
      return `[${kind === "Web" ? "Web" : "Source"} ${index + 1}]`;
    });
    if (needsCitation && !cited) throw new Error("A factual section needs a citation");
    return rewritten.trim();
  };
  let lesson: StudyLesson | undefined;
  if (input.depth === "lesson") {
    if (!parsed.lesson || Object.keys(parsed.lesson).sort().join() !== "check,example,intuition,mistakes,steps") throw new Error("Detailed lesson sections required");
    const limits = { intuition: 2500, steps: 3500, example: 3000, mistakes: 2000, check: 1500 };
    const result = {} as StudyLesson;
    for (const key of Object.keys(limits) as (keyof StudyLesson)[]) {
      const value = parsed.lesson[key];
      if (typeof value !== "string" || !value.trim() || value.length > limits[key]) throw new Error("Invalid lesson section");
      result[key] = rewrite(value, key !== "check");
    }
    if (!/hypothetical/i.test(result.example)) throw new Error("Worked examples must be hypothetical");
    lesson = result;
  } else if (parsed.lesson !== null) throw new Error("Lesson must be requested");
  return { status: parsed.status as "supported" | "conflicting", content: rewrite(parsed.answer) + (parsed.courseConnection.trim() ? `\n\nConnection to your class:\n${rewrite(parsed.courseConnection)}` : ""), sourceNumbers, webNumbers, assignmentQuotes, lesson, calculations };
}
