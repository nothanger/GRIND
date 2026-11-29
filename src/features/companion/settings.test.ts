import {test,expect} from 'vitest'
import {parsePreferences,DEFAULT_PREFERENCES} from './settings'
test('préférences invalides ou stockage hostile : defaults sûrs',()=>{for(const v of [null,undefined,'{}',[],{size:NaN,enabled:1,staticPose:'true'}])expect(parsePreferences(v)).toEqual(DEFAULT_PREFERENCES)})
test('réglages cosmétiques persistables sans données du compte',()=>{expect(parsePreferences({enabled:false,size:88,calm:true,staticPose:true,immersive:true,user_id:'ignored',amount:999})).toEqual({enabled:false,size:88,calm:true,staticPose:true,immersive:true})})
