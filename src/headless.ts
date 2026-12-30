import { setEnv } from 'fabric';
import { getEnv } from 'fabric/node';
import { loadImage } from 'canvas';

// Runs the editor's own drawing code in Node, on Fabric's optional canvas and
// JSDOM packages. The shims supply browser APIs that JSDOM lacks.
// JSDOM reads a picture's data address letter by letter, which takes seconds for a
// large one. This stand-in decodes the bytes straight onto a canvas element, which
// Fabric draws just as it draws a picture.
function quickImage(document:Document){
  return function(){
    const element=document.createElement('canvas') as any;let from='';
    Object.defineProperty(element,'src',{get:()=>from,set:(value:string)=>{from=value;}});
    for(const [name,side] of [['naturalWidth','width'],['naturalHeight','height']])Object.defineProperty(element,name,{get:()=>element[side]});
    element.decode=async()=>{
      const picture=await loadImage(Buffer.from(from.slice(from.indexOf(',')+1),'base64')).catch(()=>{throw new Error('this picture could not be read');});
      element.width=picture.width;element.height=picture.height;
      element.getContext('2d').drawImage(picture,0,0);
    };
    return element;
  };
}
export function startHeadless(){
  const env=getEnv(),win=env.window as any;
  setEnv(env);
  const share=(target:object,name:string,value:unknown)=>Object.defineProperty(target,name,{value,configurable:true});
  share(globalThis,'document',env.document);
  share(globalThis,'Image',quickImage(env.document as unknown as Document));
  for(const name of ['FileReader','Blob','File'])share(globalThis,name,win[name]);
  share(env.document,'fonts',{ready:Promise.resolve(),add(){}});
  share(globalThis,'FontFace',class{load(){return Promise.resolve(this);}});
  win.Blob.prototype.arrayBuffer=function(){return new Promise((resolve,reject)=>{const r=new win.FileReader();r.onload=()=>resolve(r.result);r.onerror=reject;r.readAsArrayBuffer(this);});};
  win.HTMLImageElement.prototype.decode=function(){return new Promise((resolve,reject)=>{if(this.complete&&this.naturalWidth)resolve(undefined);else{this.onload=()=>resolve(undefined);this.onerror=reject;}});};
  return env;
}
