import { execFile } from 'node:child_process';
import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createCanvas } from 'canvas';

let folder='';
const run=(...args:string[])=>new Promise<{code:number;said:string}>(done=>execFile(process.execPath,['scripts/make.mjs',...args],(error,out,err)=>done({code:error?Number(error.code):0,said:out+err})));
async function recipe(name:string,value:object){const path=join(folder,name);await writeFile(path,JSON.stringify(value));return path;}
beforeAll(async()=>{
  folder=await mkdtemp(join(tmpdir(),'steam-art-'));
  const c=createCanvas(1000,1000),ctx=c.getContext('2d');ctx.fillStyle='#33aa66';ctx.fillRect(0,0,1000,1000);
  await writeFile(join(folder,'hills.png'),c.toBuffer('image/png'));
});
afterAll(()=>rm(folder,{recursive:true,force:true}));

describe('npm run make',()=>{
  it('makes the pictures at Steam’s sizes, and again from the project it saved',async()=>{
    const path=await recipe('tiny.json',{name:'Tiny Lighthouse',images:{hills:'hills.png'},targets:{header:[{image:'hills',fit:'fill'}],small:[{image:'hills',width:.4}]}});
    const first=await run(path,join(folder,'out'));
    expect(first).toMatchObject({code:0});
    expect(first.said).toMatch(/small {2}462 x 174\n(?: {2}look: .*\n)* {2}look: .*see-through/);
    expect((await readdir(join(folder,'out'))).sort()).toEqual(['Tiny-Lighthouse.steamart','header-capsule.png','sheet.png','small-capsule.png']);
    const made=await readFile(join(folder,'out','header-capsule.png'));
    expect([made.readUInt32BE(16),made.readUInt32BE(20)]).toEqual([920,430]);
    expect(await run(join(folder,'out','Tiny-Lighthouse.steamart'),join(folder,'again'))).toMatchObject({code:0});
    expect(await readFile(join(folder,'again','header-capsule.png'))).toEqual(made);
  },60000);
  it('stops with one plain line when the recipe is wrong, and makes nothing',async()=>{
    const path=await recipe('wrong.json',{name:'Tiny Lighthouse',images:{hills:'hills.png'},targets:{heading:[{image:'hills'}]}});
    // Three at once: they used to fight over Vite's port and its cache folder.
    for(const {code,said} of await Promise.all([1,2,3].map(()=>run(path,join(folder,'none'))))){
      expect(code).toBe(1);
      expect(said.trim()).toMatch(/^Not made\. targets: there is no target called "heading"\. There is: header, .*\.$/);
    }
    expect(await readdir(folder)).not.toContain('none');
  },60000);
});
