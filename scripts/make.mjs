import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { basename, dirname, extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

const HELP=`Makes every Steam picture from a recipe, without opening the editor.

  npm run make -- <recipe.json> <output folder>
  npm run make -- <project.steamart> <output folder>

A recipe is described in README.md, under "Make everything from one command".`;
const TYPES={'.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.ttf':'font/ttf','.otf':'font/otf'};

const [source,folder]=process.argv.slice(2);
if(!source||!folder||source==='--help'){console.log(HELP);process.exit(source==='--help'?0:1);}

// Vite only loads the TypeScript here. Its port, watcher and package cache stay off, so
// two copies can run at once, or one beside the open editor.
const vite=await createServer({root:fileURLToPath(new URL('..',import.meta.url)),configFile:false,appType:'custom',logLevel:'error',
  optimizeDeps:{noDiscovery:true,include:[]},server:{middlewareMode:true,hmr:false,ws:false,watch:null}});
const load=name=>vite.ssrLoadModule(`/src/${name}.ts`);
try{
  (await load('headless')).startHeadless();
  const tools={...await load('files'),...await load('recipe'),...await load('review'),...await load('render'),...await load('model')};
  await make(tools,resolve(source),resolve(folder));
}catch(error){console.error(`Not made. ${error.message}`);process.exitCode=1;}
finally{await vite.close();}

async function make(tools,from,to){
  const project=extname(from)==='.steamart'?await tools.openProjectFile(new File([await readFile(from)],basename(from))):await cook(tools,from);
  const boards=project.boards.filter(b=>b.enabled&&b.layers.length);
  const files=await tools.exportFiles(boards,project.assets,()=>{});
  const pngs=new Map(await Promise.all(boards.map(async b=>[b.id,await tools.renderPNG(b,project.assets)])));
  files['sheet.png']=await bytes(await tools.contactSheet(boards,pngs));
  if(extname(from)!=='.steamart')files[`${tools.safeName(project.name)}.steamart`]=await bytes(await tools.makeProjectFile(tools.validateProject(project)));
  await mkdir(to,{recursive:true});
  await Promise.all(Object.entries(files).map(([name,data])=>writeFile(join(to,name),data)));
  for(const board of boards){
    console.log(`${board.id}  ${board.width} x ${board.height}`);
    for(const note of await tools.reviewBoard(board,project.assets,pngs.get(board.id)))console.log(`  look: ${note}`);
  }
  console.log(`\n${Object.keys(files).length} files in ${to}\nLook at sheet.png first.`);
}
async function cook(tools,path){
  const recipe=JSON.parse(await readFile(path,'utf8')),beside=dirname(path);
  const fonts=await gather(tools,recipe.fonts,beside),images=await gather(tools,recipe.images,beside);
  const {registerFont}=await import('canvas');
  for(const [name,asset] of Object.entries(fonts))registerFont(resolve(beside,recipe.fonts[name]),{family:asset.family});
  return tools.buildProject(recipe,images,fonts);
}
async function gather(tools,paths={},beside){
  const entries=await Promise.all(Object.entries(paths).map(async([name,path])=>{
    const type=TYPES[extname(path).toLowerCase()];
    if(!type)throw new Error(`${path}: use PNG, JPG, TTF or OTF.`);
    const file=new File([await readFile(resolve(beside,path))],basename(path),{type});
    const {assets,warnings}=await tools.importAssets([file]);
    if(warnings.length)throw new Error(warnings[0]);
    return [name,assets[0]];
  }));
  return Object.fromEntries(entries);
}
async function bytes(blob){return new Uint8Array(await blob.arrayBuffer());}
