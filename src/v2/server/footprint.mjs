import {readdir,readFile} from "node:fs/promises";
import {resolve,relative} from "node:path";
import {gzip} from "node:zlib";
import {promisify} from "node:util";
const compress=promisify(gzip);
let saved;
export async function assetFootprint(publicDir){
  if(!publicDir)return {configured:false,note:"Set V1_PUBLIC_DIR to measure the actual host's static JS/CSS; this is not a provider SDK memory measurement."};
  const root=resolve(publicDir);
  if(saved?.root===root&&Date.now()-saved.at<300000)return saved.report;
  const files=[];let rawBytes=0,gzipBytes=0;
  async function walk(dir){
    for(const item of await readdir(dir,{withFileTypes:true})){
      const path=resolve(dir,item.name);
      if(item.isSymbolicLink())continue;
      if(item.isDirectory()){await walk(path);continue;}
      if(!/\.(?:m?js|css)$/.test(item.name))continue;
      if(files.length>=5000)throw new Error("Static asset inventory exceeds configured diagnostic limit.");
      const data=await readFile(path);rawBytes+=data.length;
      if(rawBytes>256*1024*1024)throw new Error("Static asset footprint exceeds diagnostic budget.");
      const packed=await compress(data);gzipBytes+=packed.length;files.push({path:relative(root,path),rawBytes:data.length,gzipBytes:packed.length});
    }
  }
  await walk(root);
  const report={configured:true,rawBytes,gzipBytes,files:files.sort((a,b)=>b.rawBytes-a.rawBytes),note:"Host static JS/CSS bytes, measured read-only. Gzip estimate is not actual cold-start transfer, runtime heap, provider model size or installed data size."};
  saved={root,at:Date.now(),report};return report;
}
