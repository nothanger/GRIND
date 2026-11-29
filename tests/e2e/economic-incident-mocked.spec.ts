import {test,expect} from '@playwright/test'
import {mockBackend} from './mock-backend'
test('incident — confirmation explicite, Non par défaut, plafond chronométré',async({page})=>{
 const mock=await mockBackend(page);await page.goto('/focus');await page.getByRole('button',{name:'Démarrer la session'}).click();mock.advance(5400);await page.reload()
 await page.getByRole('button',{name:'Terminer',exact:true}).click()
 const minutes=page.getByLabel('Temps de travail effectif (minutes)');await expect(minutes).toHaveValue('');await expect(minutes).toHaveAttribute('max','90')
 for(const name of ['Devoir difficile','Contrôle préparé en avance','Correction expliquée','Organisation des cours'])await expect(page.getByLabel(name,{exact:true})).toHaveValue('no')
 await page.getByLabel('Résultat du travail').fill('Travail personnel effectué');await page.getByRole('checkbox',{name:/J’ai réalisé/}).check()
 await minutes.fill('91');await page.getByRole('button',{name:'Valider la fin'}).click();expect(mock.actions.filter(a=>a.name==='grind_focus_finish')).toHaveLength(0)
 await minutes.fill('60');await page.getByLabel('Contrôle préparé en avance',{exact:true}).selectOption('yes')
 const proof=page.getByLabel('Justificatif — Contrôle préparé en avance');await expect(proof).toHaveAttribute('required','');await proof.fill('Préparation détaillée');await page.getByLabel('Contrôle préparé en avance',{exact:true}).selectOption('no');await expect(proof).toHaveCount(0)
 await page.getByRole('button',{name:'Valider la fin'}).click()
 await expect(page.getByRole('button',{name:'Démarrer la session'})).toBeVisible()
 const actions=mock.actions.filter(a=>a.name==='grind_focus_finish');expect(actions).toHaveLength(1);expect(actions[0].args.effective_minutes).toBe(60);expect(actions[0].args.bonuses).toEqual({})
})
test('incident — Oui transmet un justificatif explicite',async({page})=>{
 const mock=await mockBackend(page);await page.goto('/focus');await page.getByRole('button',{name:'Démarrer la session'}).click();mock.advance(300);await page.reload();await page.getByRole('button',{name:'Terminer',exact:true}).click()
 await page.getByLabel('Temps de travail effectif (minutes)').fill('5');await page.getByLabel('Résultat du travail').fill('Exercice résolu');await page.getByRole('checkbox',{name:/J’ai réalisé/}).check();await page.getByLabel('Devoir difficile',{exact:true}).selectOption('yes');await page.getByLabel('Justificatif — Devoir difficile').fill('Méthode démontrée');await page.getByRole('button',{name:'Valider la fin'}).click()
 await expect(page.getByRole('button',{name:'Démarrer la session'})).toBeVisible()
 expect(mock.actions.find(a=>a.name==='grind_focus_finish')?.args.bonuses).toEqual({difficult:{selected:true,evidence:'Méthode démontrée'}})
})
