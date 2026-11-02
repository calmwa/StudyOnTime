export interface StagingCheck {name:string;ok:boolean}
type Values=Record<string,string|undefined>;
const databaseIdentity=(raw:string|undefined)=>{try{const u=new URL(raw||"");return u.protocol==="mysql:"?[u.hostname.toLowerCase(),u.port||"3306",decodeURIComponent(u.pathname)].join("|"):null;}catch{return null;}};
export async function inspectStagingTopology(values:Values,otherEnvironments:Values[],resolveHost:(host:string)=>Promise<boolean>):Promise<StagingCheck[]> {
 const checks:StagingCheck[]=[{name:"Explicit staging marker",ok:values.STUDY_STAGING==="true"}];
 let database:URL|undefined;try{database=new URL(values.DATABASE_URL||"");}catch{}
 const identity=databaseIdentity(values.DATABASE_URL),known=otherEnvironments.map(e=>databaseIdentity(e.DATABASE_URL)).filter(Boolean);
 checks.push({name:"Distinct explicitly configured MySQL database",ok:!!identity&&known.length>0&&!known.includes(identity)});
 checks.push({name:"Verified staging database TLS",ok:database?.protocol==="mysql:"&&database.searchParams.get("sslaccept")==="strict"});
 let resolved=false;if(database?.protocol==="mysql:"){try{resolved=await resolveHost(database.hostname);}catch{}}
 checks.push({name:"Staging database DNS",ok:resolved});
 let target:URL|undefined;try{target=new URL(values.STUDY_STAGING_URL||"");}catch{}
 const valid=!!target&&target.protocol==="https:"&&!target.username&&!target.password&&!target.search&&!target.hash&&target.pathname==="/";
 checks.push({name:"Explicit HTTPS staging app URL",ok:valid});
 checks.push({name:"Staging URL differs from known production app",ok:valid&&!otherEnvironments.some(e=>{try{return new URL(e.NEXT_PUBLIC_APP_URL||e.STUDY_STAGING_URL||"").origin===target!.origin;}catch{return false;}})});
 checks.push({name:"Explicit owner review identity",ok:!!values.KNOWLEDGE_PRACTICE_OWNER_ID?.trim()});
 return checks;
}
