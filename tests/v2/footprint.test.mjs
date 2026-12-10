import test from "node:test";
import assert from "node:assert/strict";
import {mkdtemp,mkdir,writeFile,symlink,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {assetFootprint} from "../../src/v2/server/footprint.mjs";
test("asset diagnostic measures declared public JS/CSS without following external symlinks",async t=>{
  const dir=await mkdtemp(join(tmpdir(),"simrah-footprint-"));t.after(()=>rm(dir,{recursive:true,force:true}));
  const pub=join(dir,"public");await mkdir(pub);await writeFile(join(pub,"app.js"),"console.log('test');");await writeFile(join(pub,"ui.css"),"body{margin:0}");await writeFile(join(dir,"secret.js"),"not-public");await symlink(join(dir,"secret.js"),join(pub,"outside.js"));
  const result=await assetFootprint(pub);assert.equal(result.files.length,2);assert.equal(result.rawBytes,Buffer.byteLength("console.log('test');body{margin:0}"));assert.ok(result.gzipBytes>0);assert.equal((await assetFootprint()).configured,false);
});
