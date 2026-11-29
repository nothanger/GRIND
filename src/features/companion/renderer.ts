// Scene and sprite coordinates adapted from the supplied demo-template.html.
import type {CompanionEngine,State} from './engine'
export const WORLD={width:800,height:360} as const
export const SPRITES:Record<Exclude<State,'write'>,readonly [number,number,number]>={walk:[0,8,12],read:[8,4,4],drink:[12,6,6],rest:[18,4,3],celebrate:[22,6,8]}
export type Atlases={write:HTMLImageElement;mobile:HTMLImageElement}
export function background(withDesk:boolean){
 const canvas=document.createElement('canvas');canvas.width=WORLD.width;canvas.height=WORLD.height
 const ctx=canvas.getContext('2d')!;const W=WORLD.width,H=WORLD.height
function rect(x:number,y:number,w:number,h:number,c:string){ctx.fillStyle=c;ctx.fillRect(x,y,w,h)}function line(x:number,y:number,x2:number,y2:number,c:string,w=1){ctx.strokeStyle=c;ctx.lineWidth=w;ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x2,y2);ctx.stroke()}function text(s:string,x:number,y:number,c='#b7a2c9',size=12){ctx.fillStyle=c;ctx.font=`${size}px system-ui`;ctx.textAlign='center';ctx.fillText(s,x,y)}
function bookcase(x:number){rect(x,63,120,213,'#171322');rect(x+5,68,110,203,'#51364e');rect(x+12,77,96,183,'#261b35');for(let j=0;j<3;j++){const y=115+j*54;rect(x+10,y,100,7,'#9a694e');for(let i=0;i<9;i++){const ht=20+((i*13+j*7)%19);const xx=x+16+i*10;rect(xx,y-ht,8,ht,['#835bb1','#a45c62','#4f8e91','#ba8c4b','#635785'][i%5]);rect(xx+1,y-ht+4,6,2,'#d2b071');}}rect(x+10,263,100,8,'#795139');}
function scene(){rect(0,0,W,H,'#23182f');for(let x=0;x<W;x+=50)line(x,0,x,274,'#2e203b',2);rect(0,0,W,12,'#4a3453');rect(0,273,W,87,'#3a2b3e');rect(0,273,W,5,'#795344');for(let x=-100;x<W+100;x+=70)line(x,278,400+(x-400)*1.25,360,'#523b4b');line(0,314,W,314,'#523b4b');line(0,346,W,346,'#523b4b');bookcase(55); // window
rect(326,31,175,144,'#171223');rect(333,38,161,131,'#513957');rect(341,46,145,115,'#161f39');ctx.fillStyle='#e9dbb0';ctx.beginPath();ctx.arc(452,76,19,0,Math.PI*2);ctx.fill();ctx.fillStyle='#161f39';ctx.beginPath();ctx.arc(460,69,18,0,Math.PI*2);ctx.fill();for(const [x,y] of [[358,65],[384,86],[406,58],[472,119],[366,130]]){rect(x,y,2,2,'#b5badb')};rect(411,45,5,117,'#7d5671');rect(341,103,145,5,'#7d5671');rect(326,166,175,8,'#9e735d'); // banner
rect(569,24,65,104,'#60417e');rect(574,29,55,90,'#493262');rect(575,30,3,85,'#bb9556');rect(625,30,3,85,'#bb9556');rect(599,51,5,40,'#cba364');rect(583,67,37,5,'#cba364'); // water station
rect(638,199,100,72,'#65433d');rect(632,192,112,9,'#a77957');rect(644,213,85,20,'#382536');rect(646,237,81,25,'#50333a');rect(656,168,21,24,'#8ebec9');rect(659,174,15,16,'#498ca9');rect(660,164,13,5,'#c0e1df');rect(696,180,13,12,'#99bdc8');rect(699,184,7,6,'#5b9ba9'); // rest carpet
rect(232,283,100,28,'#624765');rect(236,287,92,20,'#806080');rect(241,290,82,14,'#66496c');
// desk always visible when character is elsewhere
if(withDesk){rect(347,228,137,9,'#a67652');rect(354,237,8,47,'#694637');rect(468,237,8,47,'#694637');rect(389,218,45,9,'#e0caa0');rect(409,218,2,9,'#9c7658');rect(454,203,12,24,'#a77949');rect(457,209,6,12,'#ffe0a2')}
for(const [name,x] of [['BIBLIOTHÈQUE',165],['REPOS',285],['BUREAU',414],['EAU',660]] as const)text(name,x,338,'#b69bb5',10);
}
scene();return canvas
}
export function frameIndex(engine:CompanionEngine,reduced:boolean){
 const age=reduced?0:engine.stateAge
 return engine.state==='write'?Math.floor(age*12.5)%16:SPRITES[engine.state][0]+Math.floor(age*SPRITES[engine.state][2])%SPRITES[engine.state][1]
}
export function drawFrame(canvas:HTMLCanvasElement,engine:CompanionEngine,atlases:Atlases,scenes:readonly [HTMLCanvasElement,HTMLCanvasElement],reduced:boolean){
 const ctx=canvas.getContext('2d');if(!ctx)return
 ctx.setTransform(canvas.width/WORLD.width,0,0,canvas.height/WORLD.height,0,0)
 ctx.imageSmoothingEnabled=false;ctx.clearRect(0,0,WORLD.width,WORLD.height)
 ctx.drawImage(scenes[engine.state==='write'?0:1],0,0)
 const n=frameIndex(engine,reduced)
 if(engine.state==='write')ctx.drawImage(atlases.write,n%4*315,Math.floor(n/4)*311,315,311,engine.x-105,78,210,207.33)
 else{ctx.save();ctx.translate(engine.x,0);if(engine.state==='walk'&&engine.facing===-1)ctx.scale(-1,1);ctx.drawImage(atlases.mobile,n%8*80,Math.floor(n/8)*88,80,88,-52,170,104,114.4);ctx.restore()}
 canvas.dataset.state=engine.state;canvas.dataset.mode=engine.mode;canvas.dataset.target=engine.target
}
