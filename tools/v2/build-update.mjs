import {readdir,readFile,writeFile} from "node:fs/promises";
import {resolve,relative} from "node:path";
import {fileURLToPath,pathToFileURL} from "node:url";
import {createHash} from "node:crypto";
const root=resolve(fileURLToPath(new URL("../../",import.meta.url)));
const module=process.env.V1_TARBALL_MODULE||resolve(root,"src/tarball.js");
const {writeTarball}=await import(pathToFileURL(module));
const allowed=/^(public|src|tools|vendor|tests)\/[^\0\\]+$|^(CHANGELOG\.md|MONETIZATION\.md|README\.md|PLAN\.md|package\.json|server\.js|\.env\.example)$/;
const files=[];
async function walk(dir){for(const e of await readdir(dir,{withFileTypes:true})){const file=resolve(dir,e.name);if(e.isSymbolicLink())throw new Error("Links are not allowed in updates.");if(e.isDirectory()){if(["update230","incoming3dlab"].includes(e.name)||(e.name==="data"&&dir===root))continue;await walk(file);}else{const path=relative(root,file).replaceAll("\\","/");if(!allowed.test(path))throw new Error(`Not allowed by existing updater: ${path}`);if(path!=="tools/v2/FILES.sha256")files.push({path,data:await readFile(file)});}}}
await walk(root);
const manifest=files.map(f=>`${createHash("sha256").update(f.data).digest("hex")}  ${f.path}`).sort().join("\n")+"\n";
await writeFile(resolve(root,"tools/v2/FILES.sha256"),manifest);files.push({path:"tools/v2/FILES.sha256",data:Buffer.from(manifest)});
const output=resolve(process.env.V2_ARCHIVE_OUT||resolve(root,"..","learn-with-simrah-2.2.1-in-app-update.tar.gz"));
await writeFile(output,writeTarball(files));console.log(JSON.stringify({output,files:files.length}));
