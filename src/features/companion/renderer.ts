// Environment drawing adapted from the supplied demo; character art stays in PNG atlases.
import type {CompanionEngine} from './engine'
import {ANIMATIONS,animationFrame} from './animations'
import {isSafe,footprint} from './geometry'
import type {World,Rect} from './geometry'
export const WORLD={width:800,height:360} as const
export type Atlases={write:HTMLImageElement;a:HTMLImageElement;b:HTMLImageElement}
export function background(withDesk:boolean,props={bookMissing:false,cupMissing:false}){
 const canvas=document.createElement('canvas');canvas.width=WORLD.width;canvas.height=WORLD.height
 const ctx=canvas.getContext('2d')!;const W=WORLD.width,H=WORLD.height
function rect(x:number,y:number,w:number,h:number,c:string){ctx.fillStyle=c;ctx.fillRect(x,y,w,h)}function line(x:number,y:number,x2:number,y2:number,c:string,w=1){ctx.strokeStyle=c;ctx.lineWidth=w;ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x2,y2);ctx.stroke()}function text(s:string,x:number,y:number,c='#b7a2c9',size=12){ctx.fillStyle=c;ctx.font=`${size}px system-ui`;ctx.textAlign='center';ctx.fillText(s,x,y)}
function bookcase(x:number){rect(x,63,120,213,'#171322');rect(x+5,68,110,203,'#51364e');rect(x+12,77,96,183,'#261b35');for(let j=0;j<3;j++){const y=115+j*54;rect(x+10,y,100,7,'#9a694e');for(let i=0;i<9;i++){if(props.bookMissing&&j===0&&i===8)continue;const ht=20+((i*13+j*7)%19);const xx=x+16+i*10;rect(xx,y-ht,8,ht,['#835bb1','#a45c62','#4f8e91','#ba8c4b','#635785'][i%5]);rect(xx+1,y-ht+4,6,2,'#d2b071');}}rect(x+10,263,100,8,'#795139');}
function scene(){rect(0,0,W,H,'#23182f');for(let x=0;x<W;x+=50)line(x,0,x,274,'#2e203b',2);rect(0,0,W,12,'#4a3453');rect(0,273,W,87,'#3a2b3e');rect(0,273,W,5,'#795344');for(let x=-100;x<W+100;x+=70)line(x,278,400+(x-400)*1.25,360,'#523b4b');line(0,314,W,314,'#523b4b');line(0,346,W,346,'#523b4b');bookcase(55); // window
rect(326,31,175,144,'#171223');rect(333,38,161,131,'#513957');rect(341,46,145,115,'#161f39');ctx.fillStyle='#e9dbb0';ctx.beginPath();ctx.arc(452,76,19,0,Math.PI*2);ctx.fill();ctx.fillStyle='#161f39';ctx.beginPath();ctx.arc(460,69,18,0,Math.PI*2);ctx.fill();for(const [x,y] of [[358,65],[384,86],[406,58],[472,119],[366,130]]){rect(x,y,2,2,'#b5badb')};rect(411,45,5,117,'#7d5671');rect(341,103,145,5,'#7d5671');rect(326,166,175,8,'#9e735d'); // banner
rect(569,24,65,104,'#60417e');rect(574,29,55,90,'#493262');rect(575,30,3,85,'#bb9556');rect(625,30,3,85,'#bb9556');rect(599,51,5,40,'#cba364');rect(583,67,37,5,'#cba364'); // water station
rect(638,199,100,72,'#65433d');rect(632,192,112,9,'#a77957');rect(644,213,85,20,'#382536');rect(646,237,81,25,'#50333a');rect(656,168,21,24,'#8ebec9');rect(659,174,15,16,'#498ca9');rect(660,164,13,5,'#c0e1df');if(!props.cupMissing){rect(696,180,13,12,'#99bdc8');rect(699,184,7,6,'#5b9ba9')}; // rest carpet
rect(232,283,100,28,'#624765');rect(236,287,92,20,'#806080');rect(241,290,82,14,'#66496c');
// desk always visible when character is elsewhere
if(withDesk){rect(347,228,137,9,'#a67652');rect(354,237,8,47,'#694637');rect(468,237,8,47,'#694637');rect(389,218,45,9,'#e0caa0');rect(409,218,2,9,'#9c7658');rect(454,203,12,24,'#a77949');rect(457,209,6,12,'#ffe0a2')}
for(const [name,x] of [['BIBLIOTHÈQUE',165],['REPOS',285],['BUREAU',414],['EAU',660]] as const)text(name,x,338,'#b69bb5',10);
}
scene();return canvas
}

export function frameIndex(engine:CompanionEngine,reduced:boolean){return animationFrame(engine.state,engine.stateAge,reduced)}
export function drawActor(ctx:CanvasRenderingContext2D,engine:CompanionEngine,atlases:Atlases,size:number,staticPose:boolean){
 const name=staticPose?'idle':engine.state,a=ANIMATIONS[name],n=animationFrame(name,engine.stateAge,staticPose),image=atlases[a.atlas]
 const sx=name==='write'?n%4*a.width:n*a.width,sy=name==='write'?Math.floor(n/4)*a.height:a.row*a.height
 const scale=size/112*a.scale
 ctx.save();ctx.translate(engine.x,engine.y)
 // Writing and prop interactions keep their authored orientation; mirror only a walking body.
 if(name!=='write'&&engine.facing===-1)ctx.scale(-1,1)
 ctx.imageSmoothingEnabled=false;ctx.drawImage(image,sx,sy,a.width,a.height,-a.anchor[0]*scale,-a.anchor[1]*scale,a.width*scale,a.height*scale);ctx.restore()
}
function prop(ctx:CanvasRenderingContext2D,x:number,y:number,kind:'library'|'water'|'rest',held=false){
 ctx.save();ctx.translate(Math.round(x),Math.round(y));ctx.fillStyle='#9d704d'
 if(kind==='library'){ctx.fillRect(-22,-34,44,5);ctx.fillRect(-20,-29,4,29);ctx.fillRect(16,-29,4,29);for(let i=0;i<(held?4:5);i++){ctx.fillStyle=['#8a5bad','#be8f50','#558c92'][i%3];ctx.fillRect(-16+i*6,-54,5,20)}}
 if(kind==='water'){ctx.fillRect(-18,-24,36,5);ctx.fillRect(-15,-19,4,19);ctx.fillRect(11,-19,4,19);if(!held){ctx.fillStyle='#81c4d4';ctx.fillRect(-4,-36,10,12);ctx.fillStyle='#d5ece3';ctx.fillRect(-4,-36,10,2)}}
 if(kind==='rest'){ctx.fillStyle='#49325b';ctx.fillRect(-22,-9,44,9);ctx.fillStyle='#a57e65';ctx.fillRect(-20,-5,40,3)}ctx.restore()
}
const dirtyRegions=new WeakMap<HTMLCanvasElement,{width:number;height:number;rects:Rect[]}>()
export function drawGlobal(canvas:HTMLCanvasElement,engine:CompanionEngine,atlases:Atlases,world:World,staticPose:boolean,alpha=1){
 const ctx=canvas.getContext('2d');if(!ctx)return
 ctx.setTransform(canvas.width/world.width,0,0,canvas.height/world.height,0,0)
 const previous=dirtyRegions.get(canvas),rects:Rect[]=[footprint(engine.position,world.size)]
 if(!world.room)for(const key of ['library','water','rest'] as const){const p=world.destinations[key];rects.push({left:p.x-26,top:p.y-58,right:p.x+26,bottom:p.y+5})}
 if(!previous||previous.width!==canvas.width||previous.height!==canvas.height)ctx.clearRect(0,0,world.width,world.height)
 else for(const r of [...previous.rects,...rects])ctx.clearRect(r.left-3,r.top-3,r.right-r.left+6,r.bottom-r.top+6)
 dirtyRegions.set(canvas,{width:canvas.width,height:canvas.height,rects})
 const frame=animationFrame(engine.state,engine.stateAge),bookHeld=!staticPose&&(engine.state==='read'||engine.state==='pick_up_book'&&frame>=3||engine.state==='put_down_book'&&frame<4),cupHeld=!staticPose&&(engine.state==='drink'||engine.state==='pick_up_cup'&&frame>=3||engine.state==='put_down_cup'&&frame<4)
 if(!world.room){for(const kind of ['library','water','rest'] as const){const p=world.destinations[kind];if(isSafe(p,world))prop(ctx,p.x,p.y,kind,kind==='library'?bookHeld:kind==='water'?cupHeld:false)}}
 const visible=isSafe(engine.position,world)
 canvas.dataset.size=String(world.size);canvas.dataset.safe=String(visible);const pose=visible&&!staticPose?engine.state:'idle',book=visible&&bookHeld,cup=visible&&cupHeld,poseKey=`${pose}:${book}:${cup}`;if(canvas.dataset.pose!==poseKey)document.dispatchEvent(new CustomEvent('grind:companion-pose',{detail:{pose,bookHeld:book,cupHeld:cup}}));canvas.dataset.pose=poseKey;canvas.dataset.bookHeld=String(book);canvas.dataset.cupHeld=String(cup);canvas.dataset.state=engine.state;canvas.dataset.mode=engine.mode;canvas.dataset.target=engine.target;canvas.dataset.x=engine.x.toFixed(2);canvas.dataset.y=engine.y.toFixed(2)
 if(visible){ctx.save();ctx.globalAlpha=alpha;drawActor(ctx,engine,atlases,world.size,staticPose);ctx.restore()}
}
export function drawEnvironment(canvas:HTMLCanvasElement,source:HTMLCanvasElement,room:Rect){const ctx=canvas.getContext('2d');if(!ctx)return;ctx.imageSmoothingEnabled=false;ctx.setTransform(canvas.width/(room.right-room.left),0,0,canvas.height/(room.bottom-room.top),0,0);ctx.drawImage(source,0,0,room.right-room.left,room.bottom-room.top)}
