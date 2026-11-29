export type Point={x:number;y:number}
export type Rect={left:number;top:number;right:number;bottom:number}
export type Destination='desk'|'library'|'water'|'rest'|'observe'
export type World={width:number;height:number;size:number;areas:Rect[];obstacles:Rect[];destinations:Record<Destination,Point>;room:Rect|null}
const inside=(p:Point,r:Rect)=>p.x>=r.left&&p.x<=r.right&&p.y>=r.top&&p.y<=r.bottom
export function footprint(p:Point,size:number):Rect{return {left:p.x-size*.5,top:p.y-size,right:p.x+size*.5,bottom:p.y+size*.33}}
export function overlaps(a:Rect,b:Rect){return a.left<b.right&&a.right>b.left&&a.top<b.bottom&&a.bottom>b.top}
export function isSafe(p:Point,w:World){
 if(!Number.isFinite(p.x)||!Number.isFinite(p.y))return false
 const r=footprint(p,w.size)
 if(r.left<0||r.top<0||r.right>w.width||r.bottom>w.height)return false
 if(![{x:r.left,y:r.top},{x:r.right,y:r.top},{x:r.left,y:r.bottom},{x:r.right,y:r.bottom},p].every(p=>w.areas.some(a=>inside(p,a))))return false
 return !w.obstacles.some(o=>overlaps(r,o))
}
export function clearSegment(a:Point,b:Point,w:World){const n=Math.max(1,Math.ceil(Math.hypot(b.x-a.x,b.y-a.y)/6));for(let i=0;i<=n;i++)if(!isSafe({x:a.x+(b.x-a.x)*i/n,y:a.y+(b.y-a.y)*i/n},w))return false;return true}
export function route(a:Point,b:Point,w:World):Point[]|null{
 if(!isSafe(a,w)||!isSafe(b,w))return null
 if(clearSegment(a,b,w))return [b]
 const step=12,cols=Math.ceil(w.width/step)+1,rows=Math.ceil(w.height/step)+1,valid=new Map<number,Point>()
 for(let y=0;y<rows;y++)for(let x=0;x<cols;x++){const p={x:x*step,y:y*step};if(isSafe(p,w))valid.set(y*cols+x,p)}
 const near=(p:Point)=>[...valid].filter(([,q])=>Math.hypot(q.x-p.x,q.y-p.y)<=step*2&&clearSegment(p,q,w)).sort((a,b)=>Math.hypot(a[1].x-p.x,a[1].y-p.y)-Math.hypot(b[1].x-p.x,b[1].y-p.y))[0]?.[0]
 const start=near(a),end=near(b);if(start===undefined||end===undefined)return null
 const previous=new Map<number,number|null>([[start,null]]),queue=[start]
 for(let i=0;i<queue.length&&!previous.has(end);i++){const id=queue[i],x=id%cols,y=Math.floor(id/cols)
  for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]){const nx=x+dx,ny=y+dy,k=ny*cols+nx;if(nx<0||nx>=cols||ny<0||ny>=rows||previous.has(k)||!valid.has(k))continue;if(!clearSegment(valid.get(id)!,valid.get(k)!,w))continue;previous.set(k,id);queue.push(k)}
 }
 if(!previous.has(end))return null
 const points:Point[]=[b];let id:number|null=end
 while(id!==null){points.unshift(valid.get(id)!);id=previous.get(id)??null}
 // Remove grid zigzags only when the complete swept body is safe.
 const result:Point[]=[];let from=a
 for(let i=0;i<points.length;){let j=points.length-1;while(j>i&&!clearSegment(from,points[j],w))j--;result.push(points[j]);from=points[j];i=j+1}
 return result
}
export function nearestSafe(preferred:Point,w:World){
 const choices=[preferred,...Object.values(w.destinations)]
 for(const p of choices)if(isSafe(p,w))return {...p}
 if(w.room)return null
 for(const a of w.areas)for(let y=a.bottom;y>=a.top+w.size;y-=12)for(let x=a.left+w.size/2;x<=a.right-w.size/2;x+=12)if(isSafe({x,y},w))return {x,y}
 return null
}
function visible(el:Element){if(el.closest('details:not([open])')&&!el.closest('summary'))return false;const style=getComputedStyle(el);return style.display!=='none'&&style.visibility!=='hidden'}
const rect=(r:DOMRect):Rect=>({left:r.left,top:r.top,right:r.right,bottom:r.bottom})
export function measureWorld(size:number,immersive:boolean):World{
 const width=window.innerWidth,height=window.innerHeight,main=document.querySelector('main'),header=document.querySelector('[data-companion-header]'),stage=immersive?document.querySelector('[data-companion-room]'):null
 const room=stage?rect(stage.getBoundingClientRect()):null
 const areas:Rect[]=[]
 let actualSize=size
 if(room){areas.push(room);actualSize=Math.min(144,(room.right-room.left)/800*112*(size/72))}
 else{
  if(header){const r=rect(header.getBoundingClientRect());areas.push({...r,top:r.top+28})}
  if(main&&width>=1000){const r=main.getBoundingClientRect(),nav=document.querySelector('nav')?.getBoundingClientRect();const top=Math.max(8,nav?.bottom??8);if(r.left>size+8)areas.push({left:4,top,right:r.left-4,bottom:height-8});if(width-r.right>size+8)areas.push({left:r.right+4,top,right:width-4,bottom:height-8})
   // The header meets the side lanes through padding, without crossing content.
   if(header){const h=header.getBoundingClientRect();areas.push({left:4,top:h.top+28,right:width-4,bottom:h.bottom})}
  }
 }
 const base=room??areas[0]??{left:0,top:0,right:width,bottom:0},span=base.right-base.left
 const floor=room?room.top+(room.bottom-room.top)*.795:base.bottom-actualSize*.33-4
 const x=(fraction:number)=>Math.min(width-actualSize/2-4,Math.max(actualSize/2+4,base.left+actualSize*.6+(span-actualSize*1.2)*fraction))
 const destinations:Record<Destination,Point>=room?{
  desk:{x:room.left+span*414/800,y:floor},library:{x:room.left+span*165/800,y:floor},water:{x:room.left+span*660/800,y:floor},rest:{x:room.left+span*285/800,y:floor},observe:{x:room.left+span*.57,y:floor},
 }:{desk:{x:x(.5),y:floor},library:{x:x(.07),y:floor},water:{x:x(.93),y:floor},rest:{x:x(.28),y:floor},observe:{x:x(.72),y:floor}}
 if(!room&&areas.length>1){const lane=areas.find(a=>a.bottom-a.top>actualSize*3&&a.right-a.left>actualSize);if(lane)destinations.observe={x:(lane.left+lane.right)/2,y:Math.min(height-20,lane.top+actualSize*2.5)}}
 const obstacles:Rect[]=[]
 document.querySelectorAll('nav,button,input,select,textarea,.timer,[role="alert"],.update,.companion-settings,summary,[data-companion-header] > a').forEach(el=>{if(!visible(el))return;const r=el.getBoundingClientRect();if(r.width&&r.height)obstacles.push(rect(r))})
 // Any text or control outside a declared room/header is an exclusion area.
 document.querySelectorAll('h1,h2,h3,p,label,small').forEach(el=>{if(!visible(el)||el.closest('[data-companion-header],[data-companion-room]'))return;const r=el.getBoundingClientRect();if(r.width&&r.height)obstacles.push(rect(r))})
 return {width,height,size:actualSize,areas,obstacles,destinations,room}
}
