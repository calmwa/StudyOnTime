import { assessKnowledgePractice } from "./knowledge-mirror-assessment.ts";
interface Prompt { criterionId:string; prompt:string; options?:{id:string;label:string}[] }
interface PackageInput { format:"practice-package-v1"; review:{reference:string;reviewedAt:string;reviewerId?:string;approvalId?:string;withdrawnAt?:string;withdrawnBy?:string}; rubric:Record<string,unknown>; presentation:{title:string;prompts:Prompt[]} }
const object=(value:unknown):value is Record<string,unknown>=>!!value&&typeof value==="object"&&!Array.isArray(value);
const keys=(value:Record<string,unknown>,expected:string[])=>Object.keys(value).sort().join()===[...expected].sort().join();
const text=(value:unknown,max:number):value is string=>typeof value==="string"&&!!value.trim()&&value.length<=max&&!/[\u0000-\u001f\u007f]/.test(value);
/** Offline/trusted tooling validation only. A review reference is provenance,
 * not a signed credential, an authorization grant or proof of rubric quality. */
export function preparePracticePackage(input:unknown):PackageInput {
 if(!object(input)||!keys(input,["format","review","rubric","presentation"])||input.format!=="practice-package-v1"||!object(input.review)||(!("reference" in input.review && "reviewedAt" in input.review)||Object.keys(input.review).some(key=>!["reference","reviewedAt","reviewerId","approvalId","withdrawnAt","withdrawnBy"].includes(key)))||!text(input.review.reference,191)||typeof input.review.reviewedAt!=="string"||!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(input.review.reviewedAt)||!Number.isFinite(Date.parse(input.review.reviewedAt))||new Date(input.review.reviewedAt).toISOString()!==input.review.reviewedAt||!object(input.rubric)||!object(input.presentation)||!keys(input.presentation,["title","prompts"])||!text(input.presentation.title,160)||!Array.isArray(input.presentation.prompts))throw new Error("Invalid practice package");
 for(const field of ["reviewerId","approvalId","withdrawnBy"] as const)if(input.review[field]!==undefined&&!text(input.review[field],191))throw new Error("Invalid reviewer");
 if((input.review.withdrawnAt===undefined)!==(input.review.withdrawnBy===undefined))throw new Error("Incomplete withdrawal");
 if(input.review.withdrawnAt!==undefined&&(typeof input.review.withdrawnAt!=="string"||!Number.isFinite(Date.parse(input.review.withdrawnAt))))throw new Error("Invalid withdrawal");
 const rubric=input.rubric;
 if(typeof rubric.id!=="string"||!/^[a-f0-9]{64}$/.test(rubric.id)||!Array.isArray(rubric.criteria))throw new Error("Invalid practice rubric");
 const check=assessKnowledgePractice(rubric,null,{userId:String(rubric.userId),courseId:String(rubric.courseId),assignmentId:String(rubric.assignmentId),itemId:String(rubric.itemId),itemVersion:String(rubric.itemVersion),evidence:rubric.criteria.map(item=>({id:item?.evidenceId,conceptId:item?.conceptId}))});
 if(check.status!=="deferred"||check.reason!=="invalid_response")throw new Error("Practice requires a valid reviewed rubric");
 const seen=new Set<string>();
 for(const prompt of input.presentation.prompts) {
  if(!object(prompt)||typeof prompt.criterionId!=="string"||seen.has(prompt.criterionId)||!text(prompt.prompt,2000))throw new Error("Invalid practice prompt");
  seen.add(prompt.criterionId);
  const criterion=rubric.criteria.find(item=>item.id===prompt.criterionId);
  if(!criterion)throw new Error("Unknown practice criterion");
  if(criterion.rule.kind==="choice") {
   if(!keys(prompt,["criterionId","prompt","options"])||!Array.isArray(prompt.options)||prompt.options.length!==criterion.rule.options.length)throw new Error("Choice labels required");
   const ids=new Set<string>();
   for(const option of prompt.options) {
    if(!object(option)||!keys(option,["id","label"])||typeof option.id!=="string"||ids.has(option.id)||!criterion.rule.options.includes(option.id)||!text(option.label,400))throw new Error("Invalid choice label");
    ids.add(option.id);
   }
  }else if(!keys(prompt,["criterionId","prompt"]))throw new Error("Invalid numeric prompt");
 }
 if(seen.size!==rubric.criteria.length)throw new Error("Every criterion needs a prompt");
 if(new Set(rubric.criteria.map(item=>item.evidenceId)).size!==1||new Set(rubric.criteria.map(item=>item.conceptId)).size!==1)throw new Error("V1 practice requires one concept evidence binding");
 return structuredClone(input) as unknown as PackageInput;
}
export function publicPracticePresentation(input:unknown) {
 const packet=preparePracticePackage(input);
 return {rubricId:packet.rubric.id as string,rubricVersion:packet.rubric.version as string,itemVersion:packet.rubric.itemVersion as string,title:packet.presentation.title,
  questions:packet.presentation.prompts.map(prompt=>({criterionId:prompt.criterionId,prompt:prompt.prompt,kind:(packet.rubric.criteria as {id:string;rule:{kind:"choice"|"numeric"}}[]).find(item=>item.id===prompt.criterionId)!.rule.kind,...(prompt.options?{options:prompt.options}: {})}))};
}
