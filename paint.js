import {cleanEyes} from './eyelids'
import {finishSkin} from './complexion'
import * as T from 'three'
import atlas from './atlas.json'
function canvas(size){
 const c=document.createElement('canvas')
 c.width=c.height=size
 return c
}
function texture(c){
 const tex=new T.CanvasTexture(c)
 tex.colorSpace=T.SRGBColorSpace
 return tex
}
export async function bitmap(url){
 const img=new Image()
 img.src=url
 await img.decode()
 return img
}
// Piecewise affine transfer from the source landmarks to the neutral UV atlas.
export async function projectPhoto(photo,size=1024){
 const image=await bitmap(photo.preview),src=photo.shape.observed
 const c=canvas(size),ctx=c.getContext('2d'),scale=size/1024
 ctx.fillStyle='#d8a689';ctx.fillRect(0,0,size,size)
 for(const ids of atlas.triangles){
  const [a,b,d]=ids.map(i=>[src[i*2]+photo.width/2,photo.height/2-src[i*2+1]])
  const [u,v,w]=ids.map(i=>[(512+atlas.points[i][0]*5)*scale,(512-atlas.points[i][1]*5)*scale])
  const mat=([x,y],p,q)=>new DOMMatrix([p[0]-x,p[1]-y,q[0]-x,q[1]-y,x,y])
  const transform=mat(u,v,w).multiply(mat(a,b,d).inverse())
  if(!Number.isFinite(transform.a))continue
  ctx.save()
  ctx.beginPath()
  for(const p of [u,v,w]){
   const x=(u[0]+v[0]+w[0])/3,y=(u[1]+v[1]+w[1])/3
   const k=1+1.7/Math.max(1,Math.hypot(p[0]-x,p[1]-y))
   ctx.lineTo(x+(p[0]-x)*k,y+(p[1]-y)*k)
  }
  ctx.closePath();ctx.clip();ctx.setTransform(transform);ctx.drawImage(image,0,0);ctx.restore()
 }
 const pixels=ctx.getImageData(0,0,size,size)
 cleanEyes(pixels)
 ctx.putImageData(pixels,0,0)
 return c.toDataURL('image/jpeg',.93)
}
export function paint(settings,images){
 const size=[2048,4096].includes(settings.size)?settings.size:1024
 const c=canvas(size),ctx=c.getContext('2d')
 ctx.scale(size/1024,size/1024)
 ctx.translate(512,512);ctx.scale(5,5)
 ctx.fillStyle=settings.skin;ctx.fillRect(-103,-103,206,206)
 let seed=42
 const rand=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)
 for(const sign of [-1,1]){
  const glow=ctx.createRadialGradient(sign*40,2,0,sign*40,2,28)
  glow.addColorStop(0,'#c8494945');glow.addColorStop(1,'#c8494900')
  ctx.fillStyle=glow;ctx.fillRect(-90,-90,180,180)
  if(images.skin||images.brow)continue
  ctx.save();ctx.scale(sign,1)
  ctx.fillStyle=settings.brow
  ctx.fill(new Path2D('M11 -46 Q10 -52 15 -52 Q42 -57 54 -43 Q43 -51 32 -49 Q12 -44 11 -46Z'))
  ctx.restore()
 }
 if(!images.skin&&!images.lip){
 ctx.fillStyle=settings.lip
 ctx.fill(new Path2D('M-24 39 Q-8 32 -5 32 L0 33 L5 32 Q11 33 24 39 Q0 55 -24 39Z'))
 ctx.strokeStyle='#5d202466';ctx.lineWidth=.55
 ctx.stroke(new Path2D('M-23 39 Q0 37 23 39'))
 }
 if(images.skin){
  ctx.globalAlpha=settings.blend/100
  ctx.drawImage(images.skin,-102.4,-102.4,204.8,204.8)
  ctx.globalAlpha=1
  // Replace the photograph under optional overlays, so both contours cannot show.
  function clearFeature(x,y,w,h){
   ctx.save();ctx.translate(x,y);ctx.scale(w,h)
   const g=ctx.createRadialGradient(0,0,.68,0,0,1)
   g.addColorStop(0,settings.skin);g.addColorStop(1,settings.skin+'00')
   ctx.fillStyle=g;ctx.fillRect(-1,-1,2,2);ctx.restore()
  }
  if(images.brow)for(const sign of [-1,1])clearFeature(sign*32,-49,31,11)
  if(images.lip)clearFeature(0,39,34,14)
 }
 if(images.brow)for(const sign of [-1,1]){
  ctx.save();ctx.scale(sign,1);ctx.drawImage(images.brow,10,-58,46,17);ctx.restore()
 }
 if(images.lip)ctx.drawImage(images.lip,-25,30,50,19)
 const pixels=ctx.getImageData(0,0,size,size)
 // Legacy photo presets still contain the captured eyes. Leave custom UVs alone.
 if(images.skin&&settings.projected!==false&&!settings.eyesCleaned)cleanEyes(pixels)
 const tone=finishSkin(c,pixels,settings,images)
 for(let i=0;i<pixels.data.length;i+=4){
  const noise=(rand()-.5)*6
  for(let k=0;k<3;k++)pixels.data[i+k]+=noise
 }
 ctx.putImageData(pixels,0,0)
 const iris=canvas(256),g=iris.getContext('2d')
 g.fillStyle=settings.iris;g.fillRect(0,0,256,256)
 for(let i=0;i<750;i++){
  const a=rand()*Math.PI*2
  g.strokeStyle=rand()>.5?'#ffffff33':'#00000044'
  g.beginPath();g.moveTo(128+48*Math.cos(a),128+48*Math.sin(a));g.lineTo(128+121*Math.cos(a+.02),128+121*Math.sin(a+.02));g.stroke()
 }
 const rim=g.createRadialGradient(128,128,0,128,128,128)
 for(const [p,color] of [[0,'#100b09'],[.38,'#100b09'],[.45,'#22151288'],[.72,'#00000000'],[1,'#100c0bf5']])rim.addColorStop(p,color)
 g.fillStyle=rim;g.fillRect(0,0,256,256)
 if(images.iris)g.drawImage(images.iris,0,0,256,256)
 const skin=texture(c)
 skin.anisotropy=4
 skin.userData.tone=tone
 return [skin,texture(iris)]
}
