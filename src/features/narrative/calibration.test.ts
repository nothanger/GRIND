import {expect,test} from 'vitest'
import {calibrateMilestones,projectWorkXp} from './calibration'
test('calibration uses only existing work reward, including session caps and marginal tiers',()=>{expect(projectWorkXp(1,[[90,90,90]])).toBe(202.5);expect(projectWorkXp(1,[[150]])).toBe(90);expect(projectWorkXp(1,[[4],[5]])).toBe(5)})
test('yearly conservative projection needs no grades, bonuses or additional work',()=>{const p=calibrateMilestones([0,80,160,320,640,1280,2560,5120]);expect(p.projections).toEqual({low:1500,usual:4000,high:8000});expect(p.thresholds[0]).toBe(0);expect(p.thresholds.at(-1)).toBeLessThanOrEqual(p.projections.low);expect(p.thresholds.every((v,i)=>i===0||v>p.thresholds[i-1])).toBe(true)})
test.each([[0,0],[1,2],[0,2,1],[0,Infinity]])('invalid schedule rejected %j',(...values)=>expect(()=>calibrateMilestones(values as number[])).toThrow())
