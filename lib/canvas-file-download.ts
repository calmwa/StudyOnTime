import { readBoundedResponse } from "./bounded-response.ts";
export class CanvasFileDownloadError extends Error {
 readonly status:number;
 constructor(status:number){super("Canvas file download unavailable");this.status=status;this.name="CanvasFileDownloadError";}
}
const REDIRECT_STATUSES=new Set([301,302,303,307,308]);
/** Supported Canvas file delivery chain. Never forward the school bearer token
 * to a CDN, persist signed locations, or follow arbitrary external redirects. */
export async function downloadCanvasFile(start:string,token:string,domain:string,maxBytes:number):Promise<Buffer> {
 const school=new URL(domain);
 if(school.protocol!=="https:"||school.origin!==domain||school.username||school.password||!Number.isSafeInteger(maxBytes)||maxBytes<1||maxBytes>4*1024*1024)throw new Error("Unsupported Canvas download configuration");
 let url=new URL(start);
 if(url.origin!==domain)throw new Error("Canvas download must start at the school origin");
 for(let hop=0;hop<5;hop++) {
  const sameOrigin=url.origin===domain;
  const contentHost=url.hostname.endsWith(".canvas-user-content.com")||["inst-fs-iad-prod.inscloudgate.net","cdn.inst-fs-iad-prod.inscloudgate.net"].includes(url.hostname);
  if(url.protocol!=="https:"||url.username||url.password||(url.port&&url.port!=="443")||(!sameOrigin&&!contentHost))throw new Error("Unsupported Canvas file redirect");
  const response=await fetch(url,{headers:sameOrigin?{Authorization:`Bearer ${token}`}:{},redirect:"manual",signal:AbortSignal.timeout(20000)});
  if(REDIRECT_STATUSES.has(response.status)) {
   const next=response.headers.get("location");await response.body?.cancel();
   if(!next)throw new Error("Canvas file redirect has no destination");
   url=new URL(next,url);continue;
  }
  if(!response.ok){await response.body?.cancel();throw new CanvasFileDownloadError(response.status);}
  return readBoundedResponse(response,maxBytes);
 }
 throw new Error("Canvas file redirect limit exceeded");
}
