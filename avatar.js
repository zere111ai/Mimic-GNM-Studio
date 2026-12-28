import * as T from 'three'
import {loadAvatar} from './avatar-loader'
import {VRMUtils} from '@pixiv/three-vrm'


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
 const morphs=[]
 model.traverse(o=>{
  if(!head && o.isBone && /head$/i.test(o.name))head=o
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
 report.bound=!!vrm?.expressionManager||morphs.length>0
 return {root,drive(f,q,dt){
  joint.quaternion.copy(base).multiply(q)
  if(vrm){
   const m=vrm.expressionManager
   const has=m?.getExpression('blinkLeft')&&m?.getExpression('blinkRight')
   const presets={aa:f.jawOpen,oh:f.mouthPucker,happy:(f.mouthSmileLeft+f.mouthSmileRight)/2,surprised:f.browInnerUp*.45,
    ...(has?{blinkLeft:f.eyeBlinkLeft,blinkRight:f.eyeBlinkRight}:{blink:(f.eyeBlinkLeft+f.eyeBlinkRight)/2})}
   for(const [k,v] of Object.entries(presets))m?.setValue(k,v||0)
   vrm.update(dt)
  }else{
   for(const eye of gaze){
    const side=eye.name.slice(0,-3),get=k=>f['eyeLook'+k+side]||0
    eye.rotation.set(.52*(get('Down')-get('Up')),.56*(get('Out')-get('In'))*(side==='Left'?1:-1),0)
   }
   const weights=Object.fromEntries(Object.entries(f).map(([k,v])=>[k.toLowerCase(),v]))
   for(const [arr,i,k] of morphs)if(k in weights||gaze.length)arr[i]=weights[k]??(k==='tongueout'?f.tongue0||0:0)
  }
 }}
}
