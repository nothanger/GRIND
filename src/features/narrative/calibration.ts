// Offline technical calibration only; this module never grants XP or changes school targets.
import {focusPay} from '../../lib/economy.ts'
export function projectWorkXp(weeks:number,days:readonly (readonly number[])[]){
 return weeks*days.reduce((week,sessions)=>{let minutes=0;return week+sessions.reduce((sum,duration)=>{const seconds=duration*60,gain=focusPay(seconds,minutes);if(seconds>=300)minutes+=Math.min(90,Math.floor(duration));return sum+gain},0)},0)
}
export function calibrateMilestones(proposed:readonly number[]){
 if(proposed.length<2||proposed[0]!==0||proposed.some((v,i)=>!Number.isFinite(v)||v<0||i>0&&v<=proposed[i-1]))throw Error('Invalid monotone schedule')
 // Thirty active school weeks already leave holidays/absence. No grade, quest or start bonus assumed.
 const low=projectWorkXp(30,[[25],[25]]),usual=projectWorkXp(32,[[25],[25],[25],[25],[25]]),high=projectWorkXp(32,[[50],[50],[50],[50],[50]])
 const target=Math.min(proposed.at(-1)!,low),scale=target/proposed.at(-1)!
 const thresholds=proposed.map((v,i)=>i===0?0:Math.max(i*0.25,Math.round(v*scale*4)/4))
 if(thresholds.some((v,i)=>i>0&&v<=thresholds[i-1])||thresholds.at(-1)!>low)throw Error('Calibration requires technical review')
 const early=thresholds[Math.min(thresholds.length-1,Math.ceil(thresholds.length/3)-1)]
 if(early>projectWorkXp(8,[[25],[25]]))throw Error('Initial pacing requires technical review')
 return {thresholds,projections:{low,usual,high},verified:true as const}
}
