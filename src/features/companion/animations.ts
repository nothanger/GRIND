export const ANIMATION_NAMES=['idle','walk','sit_down','stand_up','write','pick_up_book','read','put_down_book','pick_up_cup','drink','put_down_cup','stretch','rest','sleep','celebrate','observe'] as const
export type AnimationName=typeof ANIMATION_NAMES[number]
export type AnimationDefinition={atlas:'a'|'b'|'write';row:number;frames:number;frameMs:number;loop:boolean;width:number;height:number;anchor:readonly [number,number];scale:number;art:'validated-original'|'artistic-review'}
const pose=(atlas:'a'|'b',row:number,frameMs:number,loop=true):AnimationDefinition=>({atlas,row,frames:8,frameMs,loop,width:96,height:112,anchor:[48,104],scale:1,art:'artistic-review'})
export const ANIMATIONS:Record<AnimationName,AnimationDefinition>={
 idle:pose('a',0,200),walk:pose('a',1,100),sit_down:pose('a',2,90,false),stand_up:pose('a',3,90,false),
 write:{atlas:'write',row:0,frames:16,frameMs:80,loop:true,width:315,height:311,anchor:[157,210],scale:.32,art:'validated-original'},
 pick_up_book:pose('a',4,100,false),read:pose('a',5,240),put_down_book:pose('a',6,100,false),pick_up_cup:pose('a',7,110,false),
 drink:pose('b',0,150),put_down_cup:pose('b',1,110,false),stretch:pose('b',2,180,false),rest:pose('b',3,320),sleep:pose('b',4,400),celebrate:pose('b',5,140,false),observe:pose('b',6,240),
}
export function animationFrame(name:AnimationName,age:number,staticPose=false){const a=ANIMATIONS[name],n=Math.max(0,Math.floor((Number.isFinite(age)?age:0)*1000/a.frameMs));return staticPose?0:a.loop?n%a.frames:Math.min(n,a.frames-1)}
export const clipDuration=(name:AnimationName)=>ANIMATIONS[name].frames*ANIMATIONS[name].frameMs/1000
