import { layerBase, layerBounds, type Asset, type Board, type Layer } from './model';
import { makeObject, renderPNG } from './render';
import { readData } from './files';

const SEE_THROUGH=['library-logo','app-icon'];
const SLACK=1;
const percent=(n:number)=>n<.01?'Under 1%':`${Math.round(n*100)}%`;
export type Rendered=Map<string,Blob>;

async function clearShare(png:Blob):Promise<number>{
  const img=new Image();img.src=await readData(png);await img.decode();
  const canvas=document.createElement('canvas');canvas.width=img.naturalWidth;canvas.height=img.naturalHeight;
  const ctx=canvas.getContext('2d')!;ctx.drawImage(img,0,0);
  const {data}=ctx.getImageData(0,0,canvas.width,canvas.height);
  let clear=0;for(let i=3;i<data.length;i+=4)if(data[i]<255)clear++;
  return clear/(data.length/4);
}
function outside(layer:Layer,board:Board):boolean{
  const b=layerBounds([layer]),right=b.x+b.width,bottom=b.y+b.height;
  const covers=b.x<=SLACK&&b.y<=SLACK&&right>=board.width-SLACK&&bottom>=board.height-SLACK;
  return !covers&&(b.x<-SLACK||b.y<-SLACK||right>board.width+SLACK||bottom>board.height+SLACK);
}
async function layerNotes(layer:Layer,board:Board,assets:Asset[]):Promise<string[]>{
  const notes:string[]=[],asset=assets.find(a=>a.id===layer.assetId);
  if(outside(layer,board))notes.push(`"${layer.name}" is cut off at the edge.`);
  const grown=asset?layer.width/(layer.cropWidth||asset.width!):1;
  if(grown>1.01)notes.push(`"${layer.name}" is drawn at ${percent(grown)} of its own size, so it will look soft.`);
  if(layer.type==='text'){
    const drawn=await makeObject({...layer,angle:0,tiltX:0,tiltY:0},assets);
    if(drawn.width>layer.width+SLACK||drawn.height>layer.height+SLACK)notes.push(`"${layer.name}" is too big for its box, so it wraps or sticks out.`);
    drawn.dispose();
  }
  return notes;
}
/** What a person would want to know before uploading a target, in plain words. */
export async function reviewBoard(board:Board,assets:Asset[],png:Blob):Promise<string[]>{
  const notes=(await Promise.all(board.layers.map(l=>layerNotes(l,board,assets)))).flat();
  const clear=await clearShare(png);
  if(board.id==='library-logo'&&clear===0)notes.push('Nothing is see-through, and Steam wants the logo on a transparent background.');
  if(!SEE_THROUGH.includes(board.id)&&clear>0)notes.push(`${percent(clear)} of it is see-through. Fill the whole picture.`);
  return notes;
}
const SHEET={width:1800,gap:30,label:34,column:560,background:'#1b2838'};
type Tile={board:Board;label:string;width:number;height:number};
function tiles(boards:Board[]):Tile[]{
  const sized=boards.map(board=>{const scale=Math.min(1,SHEET.column/board.width,SHEET.column/board.height);return {board,label:`${board.name}  ${board.width} x ${board.height}`,width:board.width*scale,height:board.height*scale};});
  const small=boards.find(b=>b.id==='small');
  const real=small?[184,120].map(width=>({board:small,label:`${width} wide`,width,height:width*small.height/small.width})):[];
  return [...sized,...real].sort((a,b)=>b.height-a.height);
}
function label(tile:Tile,x:number,y:number):Layer{
  return {...layerBase(),name:tile.label,type:'text',text:tile.label,fontFamily:'sans-serif',fontSize:20,fill:'#c7d5e0',align:'left',strokeWidth:0,x,y,width:SHEET.column,height:23};
}
/** Every target on one picture, with the small capsule again at the sizes Steam lists it. */
export async function contactSheet(boards:Board[],pngs:Rendered):Promise<Blob>{
  const pictures=new Map(await Promise.all(boards.map(async b=>[b.id,{id:b.id,name:b.name,kind:'image',mime:'image/png',data:await readData(pngs.get(b.id)!),width:b.width,height:b.height} as Asset] as const)));
  const layers:Layer[]=[];let x=SHEET.gap,y=SHEET.gap,row=0;
  for(const tile of tiles(boards)){
    const taken=Math.max(tile.width,250);
    if(x+taken>SHEET.width-SHEET.gap){x=SHEET.gap;y+=row+SHEET.label+SHEET.gap;row=0;}
    layers.push(label(tile,x,y),{...layerBase(),name:tile.label,type:'image',assetId:tile.board.id,x,y:y+SHEET.label,width:tile.width,height:tile.height});
    x+=taken+SHEET.gap;row=Math.max(row,tile.height);
  }
  const height=Math.ceil(y+row+SHEET.label+SHEET.gap);
  return renderPNG({id:'sheet',name:'Sheet',group:'Extras',width:SHEET.width,height,background:SHEET.background,layers,enabled:true},[...pictures.values()]);
}
