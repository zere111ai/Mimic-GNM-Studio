import * as T from 'three'
import {loadAvatar} from './avatar-loader'
import {VRMUtils} from '@pixiv/three-vrm'
import {rig} from './head'


// Identity providers return a neutral scene plus a driver for live expression weights and head rotation.
export async function importAvatar(file,renderer,plain,report){
 const gltf=await loadAvatar(file,renderer,plain,report)
 const vrm=gltf.userData.vrm, model=gltf.scene,root=new T.Group()
 if(vrm) VRMUtils.rotateVRM0(vrm)
 if(!plain&&!vrm&&gltf.parser.json.asset.generator==='Mimic Studio GNM 1.0'){
  const profile=await (await import('./gnm-link')).fromRig(gltf)
  if(profile){
   model.traverse(o=>{o.geometry?.dispose();o.material?.dispose();o.skeleton?.dispose()})
   return {editable:profile}
  }
 }
 root.add(model)
 let head=vrm?.humanoid.getNormalizedBoneNode('head')
 let neck=vrm?.humanoid.getNormalizedBoneNode('neck')
 const morphs=[]
 model.traverse(o=>{
  if(!head && o.isBone && /head$/i.test(o.name))head=o
  if(!neck && o.isBone && /neck$/i.test(o.name))neck=o
  if(!vrm && o.morphTargetDictionary)for(const [key,i] of Object.entries(o.morphTargetDictionary))
   morphs.push([o.morphTargetInfluences,i,key.toLowerCase().replace(/[^a-z0-9]/g,'')])
 })
 const box=new T.Box3().setFromObject(model),center=box.getCenter(new T.Vector3()),size=box.getSize(new T.Vector3())
 if(!size.length()||!Number.isFinite(size.length()))throw Error('模型没有可见网格')
 const body=head && size.y>Math.max(size.x,size.z)*1.65
 if(body) center.copy(head.getWorldPosition(new T.Vector3()))
 const scale=(body?3.25:2.7)/Math.max(size.x*.85,size.y*(body ? .34 : 1),size.z*.7)
 root.scale.setScalar(scale)
 model.position.addScaledVector(center,-1)
 if(!body)model.position.y-=.24/scale
 const gaze=head?.userData.mimicGaze?head.children.filter(o=>o.isBone&&/^(Left|Right)Eye$/.test(o.name)):[]
 const joint=head||root,base=joint.quaternion.clone()
 const neckBase=neck?.quaternion.clone()
 const deg=Math.PI/180
 const qPoseHead=new T.Quaternion(),qPoseNeck=new T.Quaternion(),eTmp=new T.Euler()
 const qWorldTmp=new T.Quaternion(),qLocalTmp=new T.Quaternion()
 // Attach a dedicated hairAnchor directly under the head bone so AnyHair moves 100% locked to the skull!
 root.updateMatrixWorld(true)
 const jointWorldQ=joint.getWorldQuaternion(new T.Quaternion())
 const jointWorldQInv=jointWorldQ.clone().invert()
 const neckWorldQ=neck?neck.getWorldQuaternion(new T.Quaternion()):null
 const neckWorldQInv=neckWorldQ?neckWorldQ.clone().invert():null
 const hairAnchor=new T.Group()
 hairAnchor.name='CustomHairAnchor'
 joint.add(hairAnchor)
 hairAnchor.quaternion.copy(jointWorldQInv)
 // Align anchor to visual head center (0, -0.24, 0) in world space
 const headCenterWorld=new T.Vector3(0,-0.24,0)
 hairAnchor.position.copy(joint.worldToLocal(headCenterWorld))
 const jointWorldScale=joint.getWorldScale(new T.Vector3())
 const invJointScale=1/(jointWorldScale.y||scale)
 const headScale=0.0115*invJointScale
 const headMotion={
  parent:hairAnchor,
  headQ:new T.Quaternion(),
  center:new T.Vector3(0,0,0),
  fit:new T.Vector3(headScale,headScale,headScale),
  customSpace:true
 }
 // Soft deadzone & mouthClose compensation (Humanoit 51 shapes omit mouthClose!)
 function shapeWeight(key,val,mouthClose,jaw){
  let v=Math.max(0,Math.min(1,val||0))
  if(key==='jawopen'){
   v=Math.max(0,v-mouthClose*0.85)
   const dz=0.14
   return v<=dz?0:Math.pow((v-dz)/(1-dz),1.25)
  }
  if(key==='mouthupperupleft'||key==='mouthupperupright'||key==='mouthlowerdownleft'||key==='mouthlowerdownright'||key==='mouthfunnel'){
   // Prevent baring teeth when mouth is closed / lightly smiling
   v=Math.max(0,v-mouthClose*0.7)
   const dz=0.22
   const shaped=v<=dz?0:(v-dz)/(1-dz)
   return jaw<0.12?shaped*0.35:shaped
  }
  if(key==='eyeblinkleft'||key==='eyeblinkright'){
   const dz=0.22
   return v<=dz?0:Math.pow((v-dz)/(1-dz),1.3)
  }
  if(key==='eyesquintleft'||key==='eyesquintright'){
   const dz=0.18
   return v<=dz?0:(v-dz)/(1-dz)
  }
  return v
 }
 report.bound=!!vrm?.expressionManager||morphs.length>0
 return {root,hasExpressions:report.bound,headMotion,drive(f,q,dt){
  // Apply world-space neck & head rotations via quaternion conjugation (qLocal = restWorld^-1 * qWorld * restWorld)
  // so horizontal yaw always rotates horizontally regardless of Mixamo/Humanoit bone axis orientation!
  const p=rig.pose
  if(neck&&neckBase&&neckWorldQ&&neckWorldQInv){
   eTmp.set((p[0]||0)*deg,(p[1]||0)*deg,(p[2]||0)*deg,'YXZ')
   qPoseNeck.setFromEuler(eTmp)
   qLocalTmp.copy(neckWorldQInv).multiply(qPoseNeck).multiply(neckWorldQ)
   neck.quaternion.copy(neckBase).multiply(qLocalTmp)
  }
  eTmp.set((p[3]||0)*deg,(p[4]||0)*deg,(p[5]||0)*deg,'YXZ')
  qPoseHead.setFromEuler(eTmp)
  qWorldTmp.copy(qPoseHead).multiply(q)
  qLocalTmp.copy(jointWorldQInv).multiply(qWorldTmp).multiply(jointWorldQ)
  joint.quaternion.copy(base).multiply(qLocalTmp)
  headMotion.headQ.copy(qPoseNeck).multiply(qWorldTmp)

  // Merge live tracking f (with deadzone + mouthClose compensation) + manual expression sliders
  const mouthClose=Math.max(0,Math.min(1,f.mouthClose||0))
  const effJaw=shapeWeight('jawopen',f.jawOpen,mouthClose,0)
  const merged={}
  for(const [k,v] of Object.entries(f))merged[k.toLowerCase()]=shapeWeight(k.toLowerCase(),v,mouthClose,effJaw)
  for(const [k,v] of Object.entries(rig.expr))if(v)merged[k.toLowerCase()]=Math.min(1,(merged[k.toLowerCase()]||0)+v)
  const lPitch=(p[6]||0)/25,lYaw=(p[7]||0)/25,rPitch=(p[8]||0)/25,rYaw=(p[9]||0)/25
  if(lPitch>0)merged.eyelookupleft=Math.min(1,(merged.eyelookupleft||0)+lPitch)
  if(lPitch<0)merged.eyelookdownleft=Math.min(1,(merged.eyelookdownleft||0)-lPitch)
  if(lYaw>0)merged.eyelookoutleft=Math.min(1,(merged.eyelookoutleft||0)+lYaw)
  if(lYaw<0)merged.eyelookinleft=Math.min(1,(merged.eyelookinleft||0)-lYaw)
  if(rPitch>0)merged.eyelookupright=Math.min(1,(merged.eyelookupright||0)+rPitch)
  if(rPitch<0)merged.eyelookdownright=Math.min(1,(merged.eyelookdownright||0)-rPitch)
  if(rYaw>0)merged.eyelookinright=Math.min(1,(merged.eyelookinright||0)+rYaw)
  if(rYaw<0)merged.eyelookoutright=Math.min(1,(merged.eyelookoutright||0)-rYaw)

  if(vrm){
   const m=vrm.expressionManager
   const has=m?.getExpression('blinkLeft')&&m?.getExpression('blinkRight')
   const presets={aa:merged.jawopen,oh:merged.mouthpucker,happy:((merged.mouthsmileleft||0)+(merged.mouthsmileright||0))/2,surprised:(merged.browinnerup||0)*.45,
    ...(has?{blinkLeft:merged.eyeblinkleft,blinkRight:merged.eyeblinkright}:{blink:((merged.eyeblinkleft||0)+(merged.eyeblinkright||0))/2})}
   for(const [k,v] of Object.entries(presets))m?.setValue(k,v||0)
   vrm.update(dt)
  }else{
   for(const eye of gaze){
    const side=eye.name.slice(0,-3).toLowerCase(),get=k=>merged['eyelook'+k+side]||0
    eye.rotation.set(.52*(get('down')-get('up')),.56*(get('out')-get('in'))*(side==='left'?1:-1),0)
   }
   for(const [arr,i,k] of morphs)arr[i]=merged[k]??(k==='tongueout'?merged.tongue0||0:0)
  }
 }}
}
