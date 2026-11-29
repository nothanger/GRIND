// Deterministic atlas packing only; imagegen source art stays unchanged in docs/.
import {readFile,writeFile} from 'node:fs/promises'
import {chromium} from '@playwright/test'
const {ANIMATIONS}=await import('../src/features/companion/animations.ts')
await writeFile('public/companion/animations.json',JSON.stringify({version:1,orientation:'right; mirror left except validated writing',animations:ANIMATIONS},null,2)+'\n')
const browser=await chromium.launch({headless:true})
try{
 const page=await browser.newPage()
 for(const name of ['a','b']){
  const raw=await readFile(`docs/living-companion/art-source/activities-${name}-generated.png`)
  const out=await page.evaluate(async src=>{
   const image=new Image();image.src=src;await image.decode()
   const input=document.createElement('canvas');input.width=image.width;input.height=image.height;const ic=input.getContext('2d');ic.drawImage(image,0,0)
   const atlas=document.createElement('canvas');atlas.width=8*96;atlas.height=8*112;const ctx=atlas.getContext('2d');ctx.imageSmoothingEnabled=false
   const report=[]
   for(let row=0;row<8;row++)for(let col=0;col<8;col++){
    const x=Math.round(col*image.width/8),y=Math.round(row*image.height/8),w=Math.round((col+1)*image.width/8)-x,h=Math.round((row+1)*image.height/8)-y
    const tile=document.createElement('canvas');tile.width=w;tile.height=h;const tc=tile.getContext('2d');const pixels=ic.getImageData(x,y,w,h),d=pixels.data
    for(let i=0;i<d.length;i+=4){if(d[i+3]<210||(d[i]>80&&d[i+2]>70&&d[i+1]*2<Math.min(d[i],d[i+2])))d[i+3]=0;else d[i+3]=255}
    // Remove disconnected tiny generation specks without changing character parts.
    const visited=new Uint8Array(w*h)
    for(let p=0;p<w*h;p++){if(visited[p]||!d[p*4+3])continue;const stack=[p],part=[];visited[p]=1
     while(stack.length){const k=stack.pop();part.push(k);const xx=k%w,yy=Math.floor(k/w);for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){const nx=xx+dx,ny=yy+dy,n=ny*w+nx;if(nx>=0&&nx<w&&ny>=0&&ny<h&&!visited[n]&&d[n*4+3]){visited[n]=1;stack.push(n)}}}
     if(part.length<20)for(const p of part)d[p*4+3]=0
    }
    let minX=w,maxX=0,minY=h,maxY=0
    for(let yy=0;yy<h;yy++)for(let xx=0;xx<w;xx++)if(d[(yy*w+xx)*4+3]){minX=Math.min(minX,xx);maxX=Math.max(maxX,xx);minY=Math.min(minY,yy);maxY=Math.max(maxY,yy)}
    let headMin=w,headMax=0
    for(let yy=minY;yy<minY+(maxY-minY)*.4;yy++)for(let xx=0;xx<w;xx++)if(d[(yy*w+xx)*4+3]){headMin=Math.min(headMin,xx);headMax=Math.max(headMax,xx)}
    tc.putImageData(pixels,0,0)
    const scale=.56,anchor=(headMin+headMax)/2,dx=Math.round(col*96+48-anchor*scale),dy=Math.round(row*112+104-(maxY+1)*scale)
    ctx.drawImage(tile,0,0,w,h,dx,dy,Math.round(w*scale),Math.round(h*scale))
    report.push({row,col,sourceBounds:[minX,minY,maxX,maxY],foot:[48,104]})
   }
   return {png:atlas.toDataURL('image/png').split(',')[1],report}
  },'data:image/png;base64,'+raw.toString('base64'))
  await writeFile(`public/companion/activities-${name}.png`,Buffer.from(out.png,'base64'))
  await writeFile(`docs/living-companion/art-source/activities-${name}-normalization.json`,JSON.stringify(out.report,null,2)+'\n')
 }
 const raw=await readFile('public/companion/activities-a.png')
 const first=await page.evaluate(async src=>{const i=new Image();i.src=src;await i.decode();const c=document.createElement('canvas');c.width=96;c.height=112;const x=c.getContext('2d');x.drawImage(i,0,0,96,112,0,0,96,112);return c.toDataURL().split(',')[1]},'data:image/png;base64,'+raw.toString('base64'))
 await writeFile('public/companion/static.png',Buffer.from(first,'base64'))
 console.log('Two RGBA atlases 768×896; cells96×112, fixed scale and feet(48,104); static PNG96×112.')
}finally{await browser.close()}
