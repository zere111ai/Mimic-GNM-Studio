// Work in source sRGB once when the map changes. Use bilateral skin patches,
// keeping brow, eye, nostril and lip pigment out of the tone estimate.
import {zones,initial} from './alignment'
function smooth(a,b,x){
 const t=Math.max(0,Math.min(1,(x-a)/(b-a)))
 return t*t*(3-2*t)
}
export function finishSkin(canvas,pixels,settings,images){
 const s=canvas.width,scale=s/204.8,data=pixels.data
 const photo=images.skin&&settings.projected!==false
 const small=document.createElement('canvas')
 small.width=small.height=64
 const context=small.getContext('2d')
 context.imageSmoothingQuality='high'
 context.drawImage(canvas,0,0,64,64)
 const mini=context.getImageData(0,0,64,64).data
 const sample=(x,y)=>{
  const i=4*(Math.round(31.5-y/3.2)*64+Math.round(31.5+x/3.2))
  return [mini[i],mini[i+1],mini[i+2]]
 }
 const patches=[]
 for(const sign of [-1,1])for(const [x,y] of [[30,-8],[39,-4],[35,-18],[42,9],[30,5],[16,60],[11,65],[28,-20]]){
  patches.push(sample(x*sign,y))
 }
 const tone=[0,1,2].map(k=>patches.map(p=>p[k]).sort((a,b)=>a-b).slice(3,-3).reduce((a,b)=>a+b)/10)
 if(!images.skin)return sample(0,65)
 // Gradually taper to the same albedo used on the skull, including the jaw
 // and temples. There is no replicated texture strip along the side.
 if(photo){
  for(let j=0;j<s;j++){
   const y=(s/2-j)/scale
   const jaw=smooth(17,85,-y),temple=smooth(40,85,y)
   const limit=65-35*jaw-16*temple
   const vertical=Math.max(smooth(54,85,y),smooth(59,84,-y))
   for(let i=0;i<s;i++){
    const x=Math.abs(i-s/2)/scale
    const w=1-(1-vertical)*(1-smooth(limit-27,limit,x))
    if(w===0)continue
    const offset=4*(j*s+i)
    // Retain fine skin detail in the transition without carrying dark hair.
    const low=4*((j*64/s|0)*64+(i*64/s|0))
    for(let k=0;k<3;k++){
     const v=data[offset+k],h=Math.max(-7,Math.min(7,v-mini[low+k]))
     data[offset+k]=v+(tone[k]-v)*w+h*w*(1-w)*1.6
    }
   }
  }
  // Suppress narrow horizontal projection streaks in the philtrum only.
  // Interpolate across a dark local minimum, preserving larger gradients.
  const step=Math.round(1.65*scale)*4*s
  const start=Math.floor(s/2+18*scale),end=Math.ceil(s/2+29*scale)
  const copy=data.slice(start*4*s-step,end*4*s+step)
  for(let j=start;j<end;j++)for(let i=Math.floor(s/2-33*scale);i<=s/2+33*scale;i++){
   const x=Math.abs(i-s/2)/scale,y=(j-s/2)/scale
   const idx=(j*s+i)*4,p=idx-start*4*s+step
   const w=(1-smooth(23,33,x))*smooth(18,21,y)*(1-smooth(25,29,y))
   const dip=Math.min(copy[p-step+1],copy[p+step+1])-copy[p+1]
   if(dip>0)for(let k=0;k<3;k++)data[idx+k]+=w*Math.min(12,dip)*.84
  }
 }
 // Bake local corrections for parity between the WebGL preview and GLB.
 for(const [id,[,cx,cy,w,h]] of Object.entries(zones)){
  const row=settings.alignment?.[id]||{}
  const strength=1-(row.opacity??(images[id]?100:initial(id,'opacity')))/100
  if(strength<=0)continue
  const nose=id==='nose'
  const softness=(row.feather??55)/100
  const left=sample(-22,-10),right=sample(22,-10),bridge=sample(0,5)
  for(let j=Math.floor(s/2-(cy+1.6*h)*scale);j<=s/2-(cy-1.6*h)*scale;j++){
   const y=(s/2-j)/scale
   for(let i=Math.floor(s/2-(cx+1.6*w)*scale);i<=s/2+(cx+1.6*w)*scale;i++){
    const x=(i-s/2)/scale,dx=(Math.abs(x)-cx)/w,dy=(y-cy)/h
    const r=Math.sqrt(dx*dx+dy*dy)
    const a=strength*(nose?(1-smooth(.76-.25*softness,1.06+.42*softness,r))*smooth(-23,-16,y):1-smooth(.67,1.32,r))
    if(!a)continue
    const t=smooth(-9,9,x)
    for(let k=0;k<3;k++){
     const target=nose?(left[k]*(1-t)+right[k]*t)*.64+bridge[k]*.36:tone[k]
     const p=4*(j*s+i)+k
     data[p]+=(target-data[p])*a
    }
   }
  }
 }
 return tone
}
