import {test,expect} from 'vitest'
test('environnement de test sans secret',()=>{expect(import.meta.env.VITE_SUPABASE_SERVICE_ROLE_KEY).toBeUndefined()})
