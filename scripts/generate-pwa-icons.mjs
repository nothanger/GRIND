// Official Figma source: i91P6EvFSlU9b5V11B7EdO, node 5:135.
// Rasterization only: no generated artwork or modification of vector paths.
import {readFile,writeFile,mkdir} from 'node:fs/promises'
import {chromium} from '@playwright/test'
const svg=await readFile(new URL('../docs/reference/grind-official-icon.svg',import.meta.url))
const outputs=[['icon-192.png',192],['icon-512.png',512],['icon-maskable-512.png',512],['apple-touch-icon.png',180],['favicon-32.png',32],['favicon-16.png',16]]
const browser=await chromium.launch({headless:true})
try {
 const page=await browser.newPage()
 for(const [name,size] of outputs){
  const png=await page.evaluate(async({svg,size,maskable})=>{
   const image=new Image();image.src='data:image/svg+xml;base64,'+svg;await image.decode()
   const master=document.createElement('canvas');master.width=master.height=1024
   const source=master.getContext('2d');source.fillStyle='#211238';source.fillRect(0,0,1024,1024);source.drawImage(image,0,0,1024,1024)
   const canvas=document.createElement('canvas');canvas.width=canvas.height=size
   const ctx=canvas.getContext('2d');ctx.fillStyle='#201735';ctx.fillRect(0,0,size,size)
   ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high'
   // 32 px margin on the 512 maskable export keeps the shield inside the 40% radius.
   const inset=maskable?32:0
   ctx.drawImage(master,inset,inset,size-inset*2,size-inset*2)
   return canvas.toDataURL('image/png').split(',')[1]
  },{svg:svg.toString('base64'),size,maskable:name==='icon-maskable-512.png'})
  await mkdir(new URL('../public/icons/',import.meta.url),{recursive:true})
  await writeFile(new URL('../public/icons/'+name,import.meta.url),Buffer.from(png,'base64'))
  console.log(`${name}: ${size} × ${size}`)
 }
} finally {await browser.close()}
