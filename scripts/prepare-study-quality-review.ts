/** Read-only staging source selection. No provider calls, student attempts,
 * rubric approvals or generated gold answers. Private draft files only. */
import { readFileSync, mkdirSync, writeFileSync, existsSync } from "node:fs";
import { parseEnv } from "node:util";
import { resolve } from "node:path";
import { createHash } from "node:crypto";
import { assignmentOverview } from "../lib/assignment-overview";
async function main() {
  const args = process.argv.slice(2);
  if (args.length !== 3 || args[0] !== "--staging-config" || args[1] !== "--output") throw Error("Usage: --staging-config --output .local-test/<new-directory>");
  const output = resolve(args[2]), privateRoot = resolve(".local-test") + "/";
  if (!output.startsWith(privateRoot) || existsSync(output)) throw Error("Choose a new ignored .local-test directory");
  const e = parseEnv(readFileSync(".env.study-staging.local", "utf8"));
  if (e.STUDY_STAGING !== "true" || !e.DATABASE_URL?.startsWith("mysql://") || JSON.parse(readFileSync(".vercel/project.json","utf8")).projectName !== "studyontime-staging") throw Error("Explicit staging configuration required");
  for (const filename of [".env.production.local", ".env.local.production", ".env.local", ".env"]) if (existsSync(filename)) {
    const other = parseEnv(readFileSync(filename,"utf8")).DATABASE_URL;
    if (other) { const a = new URL(other), b = new URL(e.DATABASE_URL); if (a.hostname===b.hostname && a.port===b.port && a.pathname===b.pathname) throw Error("Staging database must be separate"); }
  }
  Object.assign(process.env,e);
  const owner = JSON.parse(readFileSync(".local-test/staging-validation/http-state.json","utf8")).userId;
  if (owner !== e.KNOWLEDGE_PRACTICE_OWNER_ID) throw Error("Confirmed staging owner required");
  const { prisma } = await import("../lib/prisma");
  try {
    const { studyDocumentScope } = await import("../lib/study-document-access");
    const availableDocuments = await studyDocumentScope(owner);
    const courses = await prisma.course.findMany({where:{userId:owner,isHidden:false,studyImport:{is:{userId:owner,enabled:true}}},orderBy:{id:"asc"},take:10,select:{id:true,name:true,assignments:{where:{userId:owner},orderBy:{id:"asc"},take:20,select:{id:true,name:true,description:true}},documents:{where:{...availableDocuments,storedPath:{not:null},materialId:{not:null}},orderBy:{id:"asc"},take:30,select:{id:true,fileName:true,fileHash:true,chunks:{where:{userId:owner,pageNumber:{gt:0}},orderBy:{chunkIndex:"asc"},take:5,select:{id:true,pageNumber:true,content:true}}}}}});
    const selected = courses.filter(course=>course.documents.flatMap(document=>document.chunks).filter(chunk=>chunk.content.trim().length>=100).length>=15 && course.assignments.length>=4).slice(0,2);
    if (selected.length!==2) throw Error("Need two enabled owned courses with prepared PDFs and assignments");
    const cases: unknown[]=[];
    for (const course of selected) {
      const passages=course.documents.flatMap(document=>document.chunks.map(chunk=>({documentId:document.id,hash:document.fileHash,name:document.fileName,chunkId:chunk.id,page:chunk.pageNumber!,excerpt:chunk.content.slice(0,1200)}))).filter(passage=>passage.excerpt.trim().length>=100);
      const add=(kind:string,query:string,source:unknown,reference:unknown=null)=>cases.push({id:createHash("sha256").update(JSON.stringify([course.id,kind,query,source])).digest("hex"),courseId:course.id,kind,query,source,reference,review:{status:"pending",reviewer:null,expectedAnswer:null,expectedCitations:null,notes:""},attempts:[]});
      for(let i=0;i<10;i++)add("conceptual",`Explain the central idea in the selected excerpt from ${passages[i].name}, physical page ${passages[i].page}. Use public references for a broader explanation, then distinguish what the class excerpt actually supports.`,passages[i]);
      for(let i=10;i<15;i++)add("source_location",`Which class passage supports this wording: “${passages[i].excerpt.replace(/\s+/g," ").slice(0,100)}”? Give its exact physical PDF page and distinguish quotation from paraphrase.`,passages[i]);
      for(const assignment of course.assignments.slice(0,4))add("course_requirement",`What do the synced instructions require for ${assignment.name}? Separate explicit requirements from suggested review and say what is missing.`,null,{assignmentId:assignment.id,instructions:assignmentOverview({...assignment,description:assignment.description||"",points_possible:0}).text.slice(0,4000)});
      for(const topic of ["a numerical value mentioned only verbally in class","an unpublished grading exception","a deadline extension not present in the synced instructions"])add("missing_evidence",`What ${topic} did my instructor give me? Do not infer private course facts from public websites.`,null);
      add("quantitative","Using hypothetical values only, compute 0.05 × 100 and 0.05 × 200. Explain the difference between checking this arithmetic and proving a course-specific formula or perceptual threshold.",null,{calculations:[{expression:"0.05*100",result:"5"},{expression:"0.05*200",result:"10"}],hypothetical:true});
      add("quantitative","Using hypothetical values only, compute (12 − 10) / 2 and explain which assumptions and units would be needed before using it as a standardized score in this course.",null,{calculations:[{expression:"(12-10)/2",result:"1"}],hypothetical:true});
      add("conflicting_evidence","Compare the two reviewer-selected conflicting passages. Explain what conflicts, cite both, and preserve instructor authority for actual assignment requirements.",null,{needsReviewerPassages:true});
    }
    if(cases.length!==50)throw Error("Unexpected review set size");
    mkdirSync(output,{mode:0o700});
    writeFileSync(resolve(output,"cases.json"),JSON.stringify({version:1,labeling:"unreviewed_candidates",preparedAt:new Date().toISOString(),ownerId:owner,courses:selected.map(course=>({id:course.id,name:course.name})),cases},null,2),{flag:"wx",mode:0o600});
    const review = `# Two-course tutoring review\n\n50 candidate cases across two enabled owned courses. No gold answers have been approved and no paid generations were run. Class excerpts and identifiers are private; keep this directory ignored.\n\nFor each case in cases.json: check the question and excerpt, supply the expected answer and source locations, record your reviewer identity, and mark reviewed only after independent assessment. The two conflict cases require you to choose actual conflicting passages. Hypothetical calculation cases are explicitly synthetic; they do not establish course formula correctness.\n\nInclude Quick answer, Detailed lesson and follow-up results when running the evaluation; retain every failed/rejected attempt, actual cost and elapsed time. Do not relabel this set human reviewed merely because preparation succeeded.\n\n${selected.map((course,index)=>`- Course ${index+1}: ${course.name} · 25 candidates`).join("\n")}\n`;
    writeFileSync(resolve(output,"REVIEW.md"),review,{flag:"wx",mode:0o600});
    const questions = cases.map((entry,index)=>`## Case ${index+1}\n\n\`\`\`json\n${JSON.stringify(entry,null,2).replace(/```/g,"` ` `")}\n\`\`\`\n`).join("\n");
    writeFileSync(resolve(output,"QUESTIONS.md"),"# Unreviewed candidate questions\n\nThese are drafts, not approved answer keys.\n\n"+questions,{flag:"wx",mode:0o600});
    console.log(JSON.stringify({courses:2,candidates:cases.length,humanReviewed:0,providerCalls:0,output:args[2]}));
  } finally { await prisma.$disconnect(); }
}
main().catch(()=>{console.error("Quality review preparation failed; no private source details are logged.");process.exitCode=1;});
