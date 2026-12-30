import { describe, expect, it } from 'vitest';
import { startHeadless } from './headless';
import { buildProject, type Piece, type Recipe, type Target } from './recipe';
import { contactSheet, reviewBoard } from './review';
import { renderPNG } from './render';
import { makeProjectFile, openProjectFile } from './files';
import { layerBounds, validateProject, type Asset, type Board } from './model';

const env=startHeadless();
function picture(id:string,width:number,height:number,paint=(ctx:CanvasRenderingContext2D)=>ctx.fillRect(0,0,width,height)):Asset{
  const c=env.document.createElement('canvas');c.width=width;c.height=height;
  const ctx=c.getContext('2d')! as unknown as CanvasRenderingContext2D;ctx.fillStyle='#ff0000';paint(ctx);
  return {id,name:`${id}.png`,kind:'image',mime:'image/png',data:c.toDataURL(),width,height};
}
const images={hills:picture('hills',1000,1000),badge:picture('badge',400,200),
  halves:picture('halves',1000,500,ctx=>{ctx.fillRect(0,0,500,500);ctx.fillStyle='#0000ff';ctx.fillRect(500,0,500,500);})};
const recipe=(targets:Record<string,Target>):Recipe=>({name:'Tiny Lighthouse',targets});
const board=(id:string,target:Target):Board=>buildProject(recipe({[id]:target}),images,{}).boards.find(b=>b.id===id)!;
const only=(id:string,piece:Piece)=>board(id,[piece]).layers[0];
const near=(got:number[],want:number[])=>got.forEach((n,i)=>expect(n).toBeCloseTo(want[i],6));
async function pixels(blob:Blob){
  const img=new Image();img.src='data:image/png;base64,'+Buffer.from(await blob.arrayBuffer()).toString('base64');await img.decode();
  const c=env.document.createElement('canvas');c.width=img.naturalWidth;c.height=img.naturalHeight;
  const ctx=c.getContext('2d')!;ctx.drawImage(img as any,0,0);
  return {width:c.width,height:c.height,at:(x:number,y:number)=>Array.from(ctx.getImageData(x,y,1,1).data)};
}
const notes=async(b:Board)=>reviewBoard(b,Object.values(images),await renderPNG(b,Object.values(images)));

describe('a recipe becomes a project',()=>{
  it('switches on the targets it lists and no others, and saves as a project the editor opens',async()=>{
    const project=buildProject(recipe({header:[{image:'hills',fit:'fill'}],small:[{image:'badge'}]}),images,{});
    expect(project.boards.filter(b=>b.enabled).map(b=>b.id)).toEqual(['header','small']);
    const file=new File([await (await makeProjectFile(validateProject(project))).arrayBuffer()],'tiny.steamart');
    expect(await openProjectFile(file)).toEqual(project);
  });
  it('fill covers the target and keeps the picture’s shape, and focus picks the part that shows',async()=>{
    for(const u of [0,.5,1]){
      const l=only('header',{image:'halves',fit:'fill',focus:[u,.5]});
      expect(l.width/l.height).toBeCloseTo(2,6);
      expect(l.x).toBeLessThan(0);expect(l.y).toBeLessThan(0);
      expect(l.x+l.width).toBeGreaterThan(920);expect(l.y+l.height).toBeGreaterThan(430);
    }
    const tall=(u:number)=>board('library-capsule',[{image:'halves',fit:'fill',focus:[u,.5]}]);
    expect((await pixels(await renderPNG(tall(0),[images.halves]))).at(300,450)).toEqual([255,0,0,255]);
    expect((await pixels(await renderPNG(tall(1),[images.halves]))).at(300,450)).toEqual([0,0,255,255]);
  });
  it('a filled target is solid right to its corners',async()=>{
    const p=await pixels(await renderPNG(board('header',[{image:'hills',fit:'fill'}]),[images.hills]));
    for(const [x,y] of [[0,0],[919,0],[0,429],[919,429]])expect(p.at(x,y)).toEqual([255,0,0,255]);
  });
  it('holds a picture by a side or a corner, inside its margin',()=>{
    const l=only('header',{image:'badge',width:.5,at:'bottom right',margin:.1});
    near([l.width,l.height,l.x+l.width,l.y+l.height],[460,230,920-43,430-43]);
    const top=only('header',{image:'badge',width:.5,at:'top',margin:.1});
    near([top.x+top.width/2,top.y],[460,43]);
  });
  it('puts the middle of a picture at a pair of fractions, and turns it about that middle',()=>{
    for(const turn of [0,30,-90]){
      const b=layerBounds([only('header',{image:'badge',width:.3,at:[.25,.5],turn})]);
      expect(b.x+b.width/2).toBeCloseTo(230,4);expect(b.y+b.height/2).toBeCloseTo(215,4);
    }
  });
  it('crops by fractions of the picture without touching the source',async()=>{
    const b=board('header',[{image:'halves',crop:[.5,0,.5,1],fit:'fill'}]);
    expect(b.layers[0].width/b.layers[0].height).toBeCloseTo(1,6);
    expect((await pixels(await renderPNG(b,[images.halves]))).at(460,215)).toEqual([0,0,255,255]);
    expect(images.halves.width).toBe(1000);
  });
  it('hug shrinks the logo target to the picture’s shape',()=>{
    const b=board('library-logo',{hug:true,layers:[{image:'badge'}]});
    expect([b.width,b.height]).toEqual([1280,640]);
    expect(b.layers[0]).toMatchObject({x:0,y:0,width:1280,height:640});
  });
  it('draws text where it is told, without a font file',async()=>{
    const b=board('header',{background:'#000000',layers:[{text:'HHHH',size:.4,fill:'#ffffff',at:'bottom'}]});
    const p=await pixels(await renderPNG(b,[]));let top=0,bottom=0;
    for(let x=0;x<920;x+=2)for(let y=0;y<430;y+=2)if(p.at(x,y)[0]>200){if(y<215)top++;else bottom++;}
    expect(bottom).toBeGreaterThan(500);expect(top).toBeLessThan(bottom/10);
  });
});
describe('a recipe’s mistakes are named in plain words',()=>{
  const cases:[string,()=>unknown,RegExp][]=[
    ['a key it does not know',()=>only('header',{image:'badge',widht:.5} as Piece),/header, layer 1: "widht" isn't something a recipe knows\. Use: .*width/],
    ['a text key on a picture',()=>only('header',{image:'badge',size:.5}),/"size" isn't/],
    ['a picture that is not there',()=>only('header',{image:'boat'}),/no image called "boat"\. There is: hills, badge, halves/],
    ['a font that is not there',()=>only('header',{text:'Hi',font:'title'}),/no font called "title"\. There is: none/],
    ['a target that is not there',()=>buildProject(recipe({banner:[{image:'badge'}]}),images,{}),/no target called "banner"\. There is: header, small/],
    ['a side that is not there',()=>only('header',{image:'badge',at:'upper left'}),/no side called "upper"/],
    ['a layer that is both picture and text',()=>only('header',{image:'badge',text:'Hi'}),/either "image" or "text"/],
    ['a target with nothing in it',()=>board('header',[]),/header: list at least one layer/],
    ['no targets',()=>buildProject({name:'Tiny Lighthouse'} as Recipe,images,{}),/needs a "name" and "targets"/],
  ];
  it.each(cases)('%s',(_,cook,message)=>{expect(cook).toThrow(message);});
});
describe('the review says what a person would spot',()=>{
  it('says nothing about a good target',async()=>{
    expect(await notes(board('header',[{image:'hills',fit:'fill'},{image:'badge',width:.4,at:'top left',margin:.05},{text:'Tiny',size:.2,at:'bottom'}]))).toEqual([]);
  });
  it('a picture cut off, one blown up, text too big, and gaps',async()=>{
    const cut=await notes(board('header',[{image:'hills',fit:'fill'},{image:'badge',width:.4,at:[0,.5]}]));
    expect(cut).toEqual(['"badge" is cut off at the edge.']);
    const soft=await notes(board('header',[{image:'hills',fit:'fill'},{image:'badge',width:.87}]));
    expect(soft).toEqual(['"badge" is drawn at 200% of its own size, so it will look soft.']);
    const long=await notes(board('header',[{image:'hills',fit:'fill'},{text:'A very long name for a lighthouse',size:.4}]));
    expect(long.join()).toMatch(/too big for its box/);
    expect(await notes(board('header',[{image:'badge',width:.4}]))).toEqual(['83% of it is see-through. Fill the whole picture.']);
  });
  it('a logo needs a see-through background, and an icon may have one',async()=>{
    const solid=await notes(board('library-logo',{background:'#ffffff',layers:[{image:'badge',width:.2}]}));
    expect(solid).toEqual(['Nothing is see-through, and Steam wants the logo on a transparent background.']);
    expect(await notes(board('app-icon',[{image:'badge',width:.5}]))).toEqual([]);
  });
  it('puts every target on one sheet, with the small capsule at the sizes Steam lists it',async()=>{
    const boards=['header','small'].map(id=>board(id,[{image:'hills',fit:'fill'}]));
    const drawn=new Map(await Promise.all(boards.map(async b=>[b.id,await renderPNG(b,[images.hills])] as const)));
    const p=await pixels(await contactSheet(boards,drawn));
    const runs=(y:number)=>{const found:number[]=[];let run=0;for(let x=0;x<p.width;x++){if(p.at(x,y)[0]>250&&p.at(x,y)[1]<5)run++;else{if(run)found.push(run);run=0;}}return found;};
    const widths=runs(80);
    for(const [i,want] of [560,462,184].entries())expect(Math.abs(widths[i]-want)).toBeLessThanOrEqual(2);
  });
});
