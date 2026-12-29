import { cropImage, layerBase, newProject, type Asset, type Board, type Layer, type Project } from './model';

type Pair=[number,number];
export type Piece={
  image?:string;crop?:[number,number,number,number];fit?:'fill'|'fit';focus?:Pair;
  text?:string;font?:string;size?:number;fill?:string;stroke?:string;strokeWidth?:number;align?:'left'|'center'|'right';
  width?:number;height?:number;at?:string|Pair;margin?:number;
  turn?:number;flip?:boolean;opacity?:number;tiltX?:number;tiltY?:number;cameraDistance?:number;
};
export type Target=Piece[]|{layers:Piece[];background?:string;hug?:boolean};
export type Recipe={name:string;images?:Record<string,string>;fonts?:Record<string,string>;targets:Record<string,Target>};
export type Assets=Record<string,Asset>;

const RECIPE_KEYS=['name','images','fonts','targets'];
const TARGET_KEYS=['layers','background','hug'];
const SHARED_KEYS=['width','at','margin','turn','flip','opacity','tiltX','tiltY','cameraDistance'];
const IMAGE_KEYS=['image','crop','fit','focus','height',...SHARED_KEYS];
const TEXT_KEYS=['text','font','size','fill','stroke','strokeWidth','align',...SHARED_KEYS];
const SIDES:Record<string,Pair>={left:[0,.5],right:[1,.5],top:[.5,0],bottom:[.5,1],center:[.5,.5]};
// Resizing blends a picture's outermost pixels with nothing, so a fill runs past the edge.
const BLEED=2;
// Fabric's own line metrics, so a text layer is placed by the height it is drawn at.
const FIRST_LINE=1.13,NEXT_LINE=1.13*1.16;

function onlyKeys(value:object,allowed:string[],where:string){
  const odd=Object.keys(value).filter(k=>!allowed.includes(k));
  if(odd.length)throw new Error(`${where}: "${odd[0]}" isn't something a recipe knows. Use: ${allowed.join(', ')}.`);
}
function pick<T>(from:Record<string,T>|undefined,name:string,where:string,what:string):T{
  if(from&&Object.hasOwn(from,name))return from[name];
  throw new Error(`${where}: there is no ${what} called "${name}". There is: ${Object.keys(from??{}).join(', ')||'none'}.`);
}
/** Where a piece is held: 'top left' or a pair of fractions, as fractions of the free space round it. */
function anchor(at:string,where:string):Pair{
  const words=at.split(' ').map(w=>pick(SIDES,w,where,'side'));
  return [words.find(w=>w[0]!==.5)?.[0]??.5,words.find(w=>w[1]!==.5)?.[1]??.5];
}
function place(piece:Piece,size:{width:number;height:number},board:Board,where:string):{x:number;y:number}{
  const at=piece.at??'center';
  if(typeof at!=='string')return {x:at[0]*board.width-size.width/2,y:at[1]*board.height-size.height/2};
  const margin=(piece.margin??0)*Math.min(board.width,board.height),[u,v]=anchor(at,where);
  return {x:margin+u*(board.width-size.width-2*margin),y:margin+v*(board.height-size.height-2*margin)};
}
function imageSize(piece:Piece,source:{width:number;height:number},board:Board){
  const margin=2*(piece.margin??0)*Math.min(board.width,board.height);
  const across=board.width-margin,down=board.height-margin;
  const wide=(piece.width??Infinity)*board.width/source.width,tall=(piece.height??Infinity)*board.height/source.height;
  const asked=Math.min(wide,tall),fits=Math.min(across/source.width,down/source.height);
  const fills=Math.max((board.width+2*BLEED)/source.width,(board.height+2*BLEED)/source.height);
  const scale=piece.fit==='fill'?fills:Number.isFinite(asked)?asked:fits;
  return {width:source.width*scale,height:source.height*scale};
}
function imagePiece(piece:Piece,board:Board,images:Assets,where:string):Layer{
  onlyKeys(piece,IMAGE_KEYS,where);
  const asset=pick(images,piece.image!,where,'image'),full={width:asset.width!,height:asset.height!};
  let layer:Layer={...layerBase(),...full,name:piece.image!,type:'image',assetId:asset.id};
  if(piece.crop){const [x,y,w,h]=piece.crop;layer=cropImage(layer,asset,{cropX:x*full.width,cropY:y*full.height,cropWidth:w*full.width,cropHeight:h*full.height});}
  const size=imageSize(piece,layer,board);
  if(piece.fit!=='fill')return {...layer,...size,...place(piece,size,board,where)};
  const [u,v]=piece.focus??[.5,.5];
  const slide=(space:number,length:number,focus:number)=>Math.min(-BLEED,Math.max(space-length+BLEED,space/2-focus*length));
  return {...layer,...size,x:slide(board.width,size.width,u),y:slide(board.height,size.height,v)};
}
function textPiece(piece:Piece,board:Board,fonts:Assets,where:string):Layer{
  onlyKeys(piece,TEXT_KEYS,where);
  const fontSize=(piece.size??.2)*board.height,lines=piece.text!.split('\n').length;
  const size={width:(piece.width??.9)*board.width,height:fontSize*(FIRST_LINE+NEXT_LINE*(lines-1))};
  const fontFamily=piece.font?pick(fonts,piece.font,where,'font').family!:'sans-serif';
  return {...layerBase(),...size,...place(piece,size,board,where),name:piece.text!.replace(/\n/g,' '),type:'text',text:piece.text,fontFamily,fontSize,
    fill:piece.fill??'#ffffff',align:piece.align??'center',stroke:piece.stroke??'#000000',strokeWidth:(piece.strokeWidth??0)*fontSize};
}
function look(piece:Piece):Partial<Layer>{
  const tilt=Object.fromEntries((['tiltX','tiltY','cameraDistance'] as const).filter(k=>piece[k]!==undefined).map(k=>[k,piece[k]]));
  return {flipX:piece.flip??false,opacity:piece.opacity??1,...tilt};
}
/** A layer turns about its corner in the project; a recipe turns it about its middle. */
function turned(layer:Layer,angle:number):Layer{
  const r=angle*Math.PI/180,w=layer.width/2,h=layer.height/2;
  return {...layer,angle,x:layer.x+w-(w*Math.cos(r)-h*Math.sin(r)),y:layer.y+h-(w*Math.sin(r)+h*Math.cos(r))};
}
function hugged(board:Board,piece:Piece,images:Assets,where:string):Board{
  const asset=pick(images,piece.image??'',where,'image'),[,,w,h]=piece.crop??[0,0,1,1];
  const shape={width:asset.width!*w,height:asset.height!*h},scale=Math.min(board.width/shape.width,board.height/shape.height);
  return {...board,width:Math.round(shape.width*scale),height:Math.round(shape.height*scale)};
}
function fillBoard(preset:Board,target:Target,images:Assets,fonts:Assets):Board{
  const plan=Array.isArray(target)?{layers:target}:target;
  onlyKeys(plan,TARGET_KEYS,preset.id);
  if(!Array.isArray(plan.layers)||!plan.layers.length)throw new Error(`${preset.id}: list at least one layer.`);
  const board=plan.hug?hugged(preset,plan.layers[0],images,preset.id):preset;
  const layers=plan.layers.map((piece,i)=>{
    const where=`${preset.id}, layer ${i+1}`;
    if((piece.image===undefined)===(piece.text===undefined))throw new Error(`${where}: give it either "image" or "text".`);
    const layer=piece.image===undefined?textPiece(piece,board,fonts,where):imagePiece(piece,board,images,where);
    return {...turned(layer,piece.turn??0),...look(piece)};
  });
  return {...board,layers,background:plan.background??null,enabled:true};
}
/** Turns a recipe into the same project the editor opens. Targets the recipe leaves out are switched off. */
export function buildProject(recipe:Recipe,images:Assets,fonts:Assets):Project{
  onlyKeys(recipe,RECIPE_KEYS,'recipe');
  if(!recipe.name||!recipe.targets)throw new Error('recipe: it needs a "name" and "targets".');
  const project=newProject(),presets=Object.fromEntries(project.boards.map(b=>[b.id,b]));
  for(const id of Object.keys(recipe.targets))pick(presets,id,'targets','target');
  const boards=project.boards.map(b=>recipe.targets[b.id]?fillBoard(b,recipe.targets[b.id],images,fonts):{...b,enabled:false});
  return {...project,name:recipe.name,assets:[...Object.values(images),...Object.values(fonts)],boards};
}
