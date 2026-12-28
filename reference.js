import {visionFiles,binary} from './assets'
import {refineProfile,eyeMeasures,details,markProfile} from './details'
import {FaceLandmarker,FilesetResolver} from '@mediapipe/tasks-vision'
import {Vector3,Matrix4,Quaternion,Euler,MathUtils} from 'three'
import points from './standard.txt?raw'

const standard=points.trim().split('\n').map(line=>new Vector3(...line.split(' ').map(Number)))
const clamp=MathUtils.clamp
// All measurements are in normalized millimetres, in the order used by prepare.py.
function measure(p,s={}){
 const smile=((s.mouthSmileLeft||0)+(s.mouthSmileRight||0))/2
 const open=s.jawOpen||0
 const gap=Math.max(0,p[13].y-p[14].y)
 const height=p[10].y-p[152].y
 const drop=Math.min(height*.13,gap*.8,height*open*.16)
 const scale=178/(height-drop)
 const span=(i,j)=>(p[j].x-p[i].x)*scale
 const half=(i,j)=>span(i,j)/2
 const y=i=>(p[i].y-p[10].y)*scale+89
 const z=i=>(p[i].z-(p[33].z+p[263].z+p[133].z+p[362].z)/4)*scale
 return [
  half(103,332)*.35+half(54,284)*.65,half(162,389),half(234,454),
  half(132,361),half(58,288),half(136,365),half(149,378),
  (half(33,263)+half(133,362))/2,(y(33)+y(263)+y(133)+y(362))/4,
  half(33,263)-half(133,362),half(98,327)-smile*1.4,y(2)-smile*1.4,
  z(1),half(61,291)/(1+.22*smile-.12*(s.mouthPucker||0)),
  (y(13)+y(14)+drop*scale)/2-smile*2,z(199)+open*5,z(6),
  (z(50)+z(280))/2-smile*2,z(0),y(0)-y(17)-gap*scale,
  (y(159)+y(386)-y(145)-y(374))/2,(y(33)+y(263)-y(133)-y(362))/2
 ]
}
const mean=measure(standard)
const limits=[8,8,9,10,10,10,7,4,6,4,4,7,7,5,6,6,5,5,5,4,2.5,2.5]
export const presets={
 male:{style:'male',values:[0,0,1,1.8,3.5,4,2.5,1,1,2,-.8,-1,3,1,-1,4,3,2,0,.6,1,1.6]},
 female:{style:'female',values:[1,0,-1,-3,-5,-6,-4,.9,-1,3,-3,2,-2,.3,2,-2,-2,3,1,2,2.5,2]}
}
export function fit(result,w,h,live=false){
 const faces=result.faceLandmarks
 if(!faces.length)throw Error('未检测到人脸，请换一张清晰的正面照')
 if(faces.length>1)throw Error('检测到多张脸，请裁剪到只保留一人')
 const q=new Quaternion().setFromRotationMatrix(new Matrix4().fromArray(result.facialTransformationMatrixes[0].data)).normalize()
 const rot=new Euler().setFromQuaternion(q,'YXZ')
 if(Math.abs(rot.y)>(live ? .23:1.08)||Math.abs(rot.x)>(live ? .32:.42))throw Error(live?'请正对镜头，保持平视':'角度过大，建议左右转头 20–45°，保持平视')
 q.invert()
 const face=faces[0]
 if([10,152,234,454].some(i=>[face[i].x,face[i].y].some(a=>a<0||a>1)))throw Error('请保留完整额头、脸颊和下巴')
 const p=face.map(a=>new Vector3((a.x-.5)*w,(.5-a.y)*h,-a.z*w).applyQuaternion(q))
 if(p[10].y-p[152].y<95)throw Error('脸部太小，请使用近照或靠近镜头')
 const s=Object.fromEntries(result.faceBlendshapes[0].categories.map(c=>[c.categoryName,c.score]))
 const expressive=s.jawOpen>.24||s.mouthSmileLeft+s.mouthSmileRight>.95||s.mouthPucker>.45
 const blink=Math.max(s.eyeBlinkLeft,s.eyeBlinkRight)>.38
 if(live&&(blink||expressive))throw Error('请睁眼、自然闭嘴，放松面部')
 const values=measure(p,s).map((x,i)=>{
  let weight=[12,15,16,17,18].includes(i) ? .55:1
  if(expressive&&[10,11,13,14,18,19,20].includes(i))weight*=.45
  if(blink&&i===20)weight=0
  return clamp((x-mean[i])*weight,-limits[i],limits[i])
 })
 const shape={values,expressive:expressive||blink}
 if(!live){
  shape.eyes=eyeMeasures(p.map(v=>v.clone().multiplyScalar(178/(p[10].y-p[152].y))))
  shape.yaw=rot.y
  shape.rotation=q.clone().invert()
  shape.observed=face.slice(0,468).flatMap(a=>[(a.x-.5)*w,(.5-a.y)*h])
 }
 return shape
}
export function median(samples){
 return {values:mean.map((_,i)=>samples.map(s=>s.values[i]).sort((a,b)=>a-b)[Math.floor(samples.length/2)])}
}
function refineGeometry(base,out,target,front,side){
 for(let i=0;i<base.length;i+=3){
  const x=Math.abs(base[i]),y=base[i+1],z=base[i+2]
  if(z<0)continue
  const region=(cx,cy,w,h)=>Math.exp(-(((x-cx)/w)**2+((y-cy)/h)**2))
  const nose=region(0,-7,21,21),bridge=region(0,17,12,19)
  const lips=region(0,-39,27,13),chin=region(0,-75,33,18)
  const wing=region(9,-12,10,8)
  const frontal=front*Math.max(.36*nose,.48*wing,.31*lips)
  const depth=side*Math.max(.43*nose,.35*bridge,.31*chin,.2*lips)
  for(let j=0;j<3;j++){
   const gain=(j===2?depth:frontal)*clamp(z/16,0,1)
   out[i+j]+=gain*clamp(target[i+j]-out[i+j],-4,4)
  }
 }
}
export function reshape(base,profile,weights){
 if(profile.geometry){
  const result=profile.geometry.slice()
  if(profile.local){
   // Apply bounded corrections once in neutral space, before manual profiles.
   const target=reshape(base,{coefficients:profile.local},weights)
   refineGeometry(base,result,target,profile.front,profile.side)
  }
  refineProfile(base,result,profile.profiles)
  return result
 }
 const delta=new Float32Array(base.length+3)
 if(profile.coefficients){
  const {mesh,scales}=dense
  if(mesh.length!==delta.length*D)throw Error('密集脸型数据版本不匹配')
  profile.coefficients.forEach((c,k)=>{
   const offset=k*delta.length,w=c*scales[k]
   for(let i=0;i<delta.length;i++)delta[i]+=w*mesh[offset+i]
  })
  refineProfile(base,delta,profile.profiles)
  return delta
 }
 if(weights.length!==delta.length*mean.length)throw Error('脸型数据版本不匹配')
 profile.values.forEach((value,k)=>{
  const offset=k*delta.length
  for(let i=0;i<delta.length;i++)delta[i]+=value*weights[offset+i]
 })
 return delta
}
export async function createPhotoDetector(){
  return FaceLandmarker.createFromOptions(await visionFiles(FilesetResolver),{
   baseOptions:{modelAssetPath:'./face.task'},runningMode:'IMAGE',numFaces:2,
   outputFacialTransformationMatrixes:true,outputFaceBlendshapes:true
  })
}
// A tighter second crop reduces sensitivity to detector framing. Both passes
// use the same landmark model. Map observations back to full image pixels.
function detectPhoto(canvas,detector){
 const {width:w,height:h}=canvas
 const first=detector.detect(canvas),shape=fit(first,w,h)
 const face=first.faceLandmarks[0]
 const xs=face.map(p=>p.x*w),ys=face.map(p=>p.y*h)
 const left=Math.min(...xs),top=Math.min(...ys)
 const width=Math.max(...xs)-left,height=Math.max(...ys)-top
 if(height<320)return shape
 const pad=Math.max(width,height)*.22
 const x=Math.max(0,Math.floor(left-pad)),y=Math.max(0,Math.floor(top-pad))
 const crop=document.createElement('canvas')
 crop.width=Math.min(w,Math.ceil(left+width+pad))-x
 crop.height=Math.min(h,Math.ceil(top+height+pad))-y
 if(crop.width===w&&crop.height===h)return shape
 try{
  crop.getContext('2d').drawImage(canvas,-x,-y)
  const second=detector.detect(crop)
  if(second.faceLandmarks.length!==1)return shape
  const refined=second.faceLandmarks[0]
  const merged=face.map((p,i)=>{
   const q=refined[i]
   const dx=x+q.x*crop.width-p.x*w,dy=y+q.y*crop.height-p.y*h
   const gain=.6/(1+(Math.hypot(dx,dy)/(.018*height))**2)
   return {...p,x:p.x+gain*dx/w,y:p.y+gain*dy/h}
  })
  return fit({...first,faceLandmarks:[merged]},w,h)
 }finally{crop.width=crop.height=0}
}
export async function extract(file,detector,manual=false,maxEdge=2048){
 if(!/image\/(jpeg|png|webp)$/.test(file.type))throw Error('请选择 JPG、PNG 或 WebP 图片')
 if(file.size>20*1024*1024)throw Error('请选择 20 MB 以内的图片')
 const image=await createImageBitmap(file).catch(()=>{throw Error('无法读取图片，请换一张照片')})
 try{
  const canvas=document.createElement('canvas')
  const scale=Math.min(1,maxEdge/Math.max(image.width,image.height))
  canvas.width=image.width*scale;canvas.height=image.height*scale
  canvas.getContext('2d').drawImage(image,0,0,canvas.width,canvas.height)
  const shape=manual?await markProfile(canvas):detectPhoto(canvas,detector)
  const thumb=document.createElement('canvas')
  const ratio=Math.min(1,320/Math.max(canvas.width,canvas.height))
  thumb.width=Math.max(1,Math.round(canvas.width*ratio))
  thumb.height=Math.max(1,Math.round(canvas.height*ratio))
  const ctx=thumb.getContext('2d')
  ctx.imageSmoothingQuality='high'
  ctx.drawImage(canvas,0,0,thumb.width,thumb.height)
  return {shape,preview:canvas.toDataURL('image/jpeg',.92),width:canvas.width,height:canvas.height,thumbnail:thumb.toDataURL()}
 }finally{image.close()}
}

const D=113, count=468
let dense
export function releaseDense(){dense=null}
export async function loadDense(){
 if(dense)return
 const buffer=await binary('./dense.bin')
 let offset=0
 function floats(n){
  const arr=new Float32Array(buffer,offset,n)
  offset+=n*4
  return arr
 }
 dense={land:floats(count*3*D),prior:floats(mean.length*D),scales:floats(D),mesh:new Int8Array(buffer,offset)}
}

// Each view has its own orientation, image scale and translation.
// Project the identity displacement field, not absolute GNM positions,
// to avoid fitting differences between the two template topologies.
const features=new Set([33,133,159,145,263,362,386,374,1,2,6,168,98,327,97,326,61,291,0,13,14,17,199,152])
function project(shape,importance){
 const {rotation,observed,yaw,expressive}=shape
 const axes=[new Vector3(1,0,0),new Vector3(0,1,0),new Vector3(0,0,1)].map(v=>v.applyQuaternion(rotation))
 const rest=new Float64Array(2*count),weights=new Float64Array(2*count)
 const rows=new Float32Array(rest.length*D)
 for(let i=0;i<count;i++){
  const v=standard[i],r=v.clone().multiplyScalar(10).applyQuaternion(rotation)
  rest[2*i]=r.x;rest[2*i+1]=r.y
  const hidden=clamp(v.x*Math.sin(yaw)/6,0,.9)
  const mobile=(v.y< -2||v.y>1&&v.y<5)
  const w=shape.indices?(shape.indices.includes(i)?25*importance:0):importance*(features.has(i)?2:1)*(1-hidden)**2*(expressive&&mobile ? .24 : 1)
  weights[2*i]=weights[2*i+1]=w
  for(let k=0;k<D;k++){
   const j=3*i*D+k
   for(let c=0;c<3;c++){
    const val=dense.land[j+c*D]
    rows[2*i*D+k]+=axes[c].x*val
    rows[(2*i+1)*D+k]+=axes[c].y*val
   }
  }
 }
 return {observed,rest,rows,weights,robust:weights.slice(),residual:new Float64Array(rest.length)}
}
function align(view,coef){
 const {observed,rest,rows,weights,robust,residual}=view
 const pred=rest.slice()
 let tx=0,ty=0,ox=0,oy=0,total=0
 for(let i=0;i<pred.length;i++){
  for(let k=0;k<D;k++)pred[i]+=rows[i*D+k]*coef[k]
  const w=robust[i]
  if(i%2){ty+=w*pred[i];oy+=w*observed[i]}
  else{tx+=w*pred[i];ox+=w*observed[i];total+=w}
 }
 tx/=total;ty/=total;ox/=total;oy/=total
 let dot=0,norm=0
 for(let i=0;i<pred.length;i++){
  const a=pred[i]-(i%2?ty:tx),b=observed[i]-(i%2?oy:ox)
  dot+=robust[i]*a*b;norm+=robust[i]*b*b
 }
 const scale=dot/norm
 for(let i=0;i<pred.length;i++){
  residual[i]=(observed[i]-(i%2?oy:ox))*scale+(i%2?ty:tx)-pred[i]
 }
 for(let i=0;i<pred.length;i+=2){
  const error=Math.hypot(residual[i],residual[i+1])
  robust[i]=robust[i+1]=weights[i]/(1+(error/4)**2)
 }
}
export function combine(photos){
 const shapes=photos.map(p=>p.shape)
 if(shapes.every(s=>s.indices))throw Error('请先添加正面或斜侧面照片')
 const importance=shapes.map(s=>{
  const nearby=shapes.filter(t=>Math.abs(t.yaw-s.yaw)<.17).length
  return (s.indices ? .55 : 1-.4*Math.abs(s.yaw))/nearby
 })
 const total=importance.reduce((a,b)=>a+b,0)
 const views=shapes.map((s,i)=>project(s,importance[i]/total))
 const priorTotal=shapes.reduce((n,s,i)=>n+(s.indices?0:importance[i]),0)
 const prior=new Float64Array(D)
 shapes.forEach((s,i)=>s.values.forEach((v,j)=>{
  const gain=importance[i]/priorTotal*Math.cos(s.yaw)**2
  for(let k=0;k<D;k++)prior[k]+=gain*v*dense.prior[j*D+k]
 }))
 const coef=prior.slice()
 // Alternating robust alignment and bounded coordinate descent.
 for(let round=0;round<6;round++){
  for(const view of views)align(view,coef)
  for(let k=0;k<D;k++){
   let grad=34*(prior[k]-coef[k])-12*coef[k],diag=46
   for(const {rows,robust,residual} of views){
    for(let i=0;i<residual.length;i++){
     const a=rows[i*D+k],b=a*robust[i]
     grad+=b*residual[i];diag+=a*b
    }
   }
   const next=clamp(coef[k]+grad/diag,-2.4,2.4)
   for(const {rows,residual} of views){
    for(let i=0;i<residual.length;i++)residual[i]-=rows[i*D+k]*(next-coef[k])
   }
   coef[k]=next
  }
 }
 if(!coef.every(Number.isFinite))throw Error('拟合失败，请换用清晰照片')
 const profiles=shapes.filter(s=>s.indices).map(s=>s.indices.map(i=>[s.observed[i*2]*Math.sign(s.yaw),s.observed[i*2+1]]))
 return {coefficients:coef,eyes:details(shapes),profiles}
}
