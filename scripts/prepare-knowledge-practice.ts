import { constants } from "node:fs";
import { readFile,stat,mkdir,realpath,open } from "node:fs/promises";
import path from "node:path";
import { preparePracticePackage } from "../lib/knowledge-mirror-practice-package";
/** Offline authoring artifact only: no .env, database, accounts or provider. */
async function main() {
 const args=process.argv.slice(2);
 if(args.length!==4||args[0]!=="--input"||args[2]!=="--out")throw new Error("arguments");
 const source=path.resolve(args[1]),target=path.resolve(args[3]),root=path.resolve(".local-test");
 if((await stat(source)).size>64000||!target.startsWith(root+path.sep)||path.extname(target)!==".json")throw new Error("bounds");
 const raw=await readFile(source,"utf8");if(Buffer.byteLength(raw)>64000)throw new Error("bounds");
 const packet=preparePracticePackage(JSON.parse(raw));
 await mkdir(path.dirname(target),{recursive:true});
 const realRoot=await realpath(root),parent=await realpath(path.dirname(target));
 if(parent!==realRoot&&!parent.startsWith(realRoot+path.sep))throw new Error("path");
 const handle=await open(target,constants.O_WRONLY|constants.O_CREAT|constants.O_EXCL|constants.O_NOFOLLOW,0o600);
 try{await handle.writeFile(JSON.stringify(packet,null,2)+"\n");}finally{await handle.close();}
 process.stdout.write("Practice package validated and written privately. No account or database was changed.\n");
}
main().catch(()=>{process.stderr.write("Practice preparation failed. Check input format, bounds and a new .local-test JSON output path. No input contents were logged.\n");process.exitCode=1;});
