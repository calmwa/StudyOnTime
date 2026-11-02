import { constants } from "node:fs";
import { readFile,stat,mkdir,realpath,open } from "node:fs/promises";
import path from "node:path";
import { evaluatePracticeDataset } from "../lib/knowledge-mirror-practice-evaluation";
import { practiceEvaluationFixture } from "../tests/fixtures/knowledge-practice-evaluation";
async function main() {
 const args=process.argv.slice(2);
 if(args.length%2||args.some((arg,index)=>index%2===0&&!["--input","--out"].includes(arg))||new Set(args.filter((_,index)=>index%2===0)).size!==args.length/2)throw new Error("arguments");
 const options=Object.fromEntries(Array.from({length:args.length/2},(_,index)=>[args[index*2],args[index*2+1]]));
 let dataset:unknown=practiceEvaluationFixture;
 if(options["--input"]) {const source=path.resolve(options["--input"]);if((await stat(source)).size>2000000)throw new Error("bounds");const text=await readFile(source,"utf8");if(Buffer.byteLength(text)>2000000)throw new Error("bounds");dataset=JSON.parse(text);}
 const report=evaluatePracticeDataset(dataset);
 if(options["--out"]) {
  const target=path.resolve(options["--out"]),root=path.resolve(".local-test");if(!target.startsWith(root+path.sep)||path.extname(target)!==".json")throw new Error("path");
  await mkdir(path.dirname(target),{recursive:true});const realRoot=await realpath(root),parent=await realpath(path.dirname(target));if(parent!==realRoot&&!parent.startsWith(realRoot+path.sep))throw new Error("path");
  const handle=await open(target,constants.O_WRONLY|constants.O_CREAT|constants.O_EXCL|constants.O_NOFOLLOW,0o600);try{await handle.writeFile(JSON.stringify(report,null,2)+"\n");}finally{await handle.close();}
 }
 process.stdout.write(JSON.stringify(report,null,2)+"\n");if(report.failures.length)process.exitCode=1;
}
main().catch(()=>{process.stderr.write("Practice evaluation failed. Check dataset, bounds and a new .local-test output path. No source contents were logged.\n");process.exitCode=1;});
