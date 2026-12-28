
const stride=32891*3+6
// The local detector supplies the face box. Pad by 20% on both sides,
// sampling edge pixels for crops that extend outside the photo.
export async function crop(photo){
 const image=new Image()
 image.src=photo.preview
 await image.decode()
 const {width,height,shape:{observed}}=photo
 let xMin=width,yMin=height,xMax=0,yMax=0
 for(let i=0;i<observed.length;i+=2){
  const x=observed[i]+width/2,y=height/2-observed[i+1]
  xMin=Math.min(xMin,x);xMax=Math.max(xMax,x)
  yMin=Math.min(yMin,y);yMax=Math.max(yMax,y)
 }
 const size=Math.max(xMax-xMin,yMax-yMin)*1.4
 const x=(xMin+xMax-size)/2,y=(yMin+yMax-size)/2
 const canvas=document.createElement('canvas')
 canvas.width=canvas.height=252
 const ctx=canvas.getContext('2d')
 const s=252/size
 ctx.drawImage(image,-x*s,-y*s,width*s,height*s)
 const rgba=ctx.getImageData(0,0,252,252).data
 const rgb=new Uint8Array(252*252*3)
 const clip=(i,start,end)=>Math.min(251,Math.max(0,Math.min(Math.floor(end)-1,Math.max(i,Math.ceil(start)))))
 for(let j=0;j<252;j++)for(let k=0;k<252;k++){
  const src=4*(252*clip(j,-y*s,(height-y)*s)+clip(k,-x*s,(width-x)*s))
  const dst=3*(252*j+k)
  rgb[dst]=rgba[src];rgb[dst+1]=rgba[src+1];rgb[dst+2]=rgba[src+2]
 }
 return rgb
}

export async function infer(photos){
 const pending=photos.filter(p=>!p.shape.indices&&!p.gmr)
 if(!pending.length)return
 const crops=[]
 for(const photo of pending)crops.push(await crop(photo))
 const resp=await fetch('./api/gmr',{method:'POST',headers:{'Content-Type':'application/octet-stream','X-Mimic':'gmr-v4'},body:new Blob(crops),redirect:'error',signal:AbortSignal.timeout(110000)})
 if(!resp.ok)throw Error(resp.status===429?'GMR 正忙，请稍后重试':'GMR 服务暂不可用，本地结果已保留')
 const data=new Int16Array(await resp.arrayBuffer())
 if(data.length!==pending.length*stride)throw Error('GMR 数据不完整')
 pending.forEach((p,i)=>p.gmr=data.slice(i*stride,(i+1)*stride))
}
export function gmrProfile(photos,local){
 const views=photos.filter(p=>!p.shape.indices)
 const weights=views.map(({shape})=>{
  const similar=views.filter(p=>Math.abs(p.shape.yaw-shape.yaw)<.17).length
  return Math.max(.12,Math.cos(shape.yaw)**2)*(shape.expressive ? .65 : 1)/similar
 })
 const sum=weights.reduce((a,b)=>a+b,0)
 const geometry=new Float32Array(stride)
 views.forEach((photo,i)=>{
  const w=weights[i]/sum/100
  for(let j=0;j<stride;j++)geometry[j]+=w*photo.gmr[j]
 })
 const confidence=fn=>Math.max(...views.map(({shape})=>fn(Math.abs(shape.yaw))*(shape.expressive ? .45:1)))
 const front=confidence(y=>Math.cos(y)**4)
 const side=confidence(y=>Math.min(1,Math.sin(y)*1.55))
 const eyes=local.eyes.map(row=>row.map((value,i)=>{
  const neutral=i===4?1:0
  return neutral+(value-neutral)*.55*front
 }))
 return {geometry,profiles:local.profiles,local:local.coefficients,eyes,front,side}
}
