import * as T from 'three'
import {GLTFExporter} from 'three/addons/exporters/GLTFExporter.js'
import {rig} from './head'

const unit=.001
function attr(a,n=3){return new T.BufferAttribute(a,n)}
function weights(g,w){
 const n=g.attributes.position.count
 const joints=new Uint16Array(n*4),values=new Float32Array(n*4)
 for(let i=0;i<n;i++){
  const neck=w[i]||0
  values[4*i]=neck;values[4*i+1]=1-neck
  if(neck<1)joints[4*i+1]=1
 }
 g.setAttribute('skinIndex',attr(joints,4))
 g.setAttribute('skinWeight',attr(values,4))
}
// One morph bank for the entire mouth, eyelids, jaw, and tongue.
function expressions(face,tongue,basis,tonguePC){
 const g=face.geometry.clone(),t=tongue.geometry
 const n=g.attributes.position.count,m=t.attributes.position.count
 const indices=[...g.index.array,...Array.from(t.index.array,i=>i+n)]
 g.setIndex(indices)
 for(const [key,a] of Object.entries(g.attributes)){
  const out=new Float32Array((n+m)*a.itemSize)
  out.set(a.array)
  if(t.attributes[key])out.set(t.attributes[key].array,a.array.length)
  if(key==='color')for(let j=n;j<n+m;j++)out.set([.76,.22,.29],3*j)
  g.setAttribute(key,attr(out,a.itemSize))
 }
 g.scale(unit,unit,unit)
 const groups=new Map()
 for(const b of basis)if(b.key&&b.key!=='-'){
  if(!groups.has(b.key))groups.set(b.key,[])
  groups.get(b.key).push(b)
 }
 groups.set('tongueOut',[])
 const base=g.attributes.position,neutral=g.attributes.normal
 const work=base.clone(),normal=neutral.clone()
 g.setAttribute('position',work);g.setAttribute('normal',normal)
 g.morphTargetsRelative=true
 g.morphAttributes.position=[];g.morphAttributes.normal=[]
 for(const [name,list] of groups){
  const delta=new Float32Array(base.array.length)
  for(const {index,value} of list)for(let i=0;i<index.length;i++)delta[index[i]]+=value[i]*.00001
  if(name==='jawOpen')for(let j=n;j<n+m;j++){delta[3*j+1]=-.01;delta[3*j+2]=-.002}
  if(name==='tongueOut')for(let j=0;j<3*m;j++)delta[3*n+j]=(tonguePC[0][j]+2.75*tonguePC[1][j])*unit
  for(let j=0;j<delta.length;j++)work.array[j]=base.array[j]+delta[j]
  g.computeVertexNormals()
  const p=attr(delta),dn=normal.clone()
  for(let j=0;j<delta.length;j++)dn.array[j]-=neutral.array[j]
  p.name=dn.name=name
  g.morphAttributes.position.push(p);g.morphAttributes.normal.push(dn)
 }
 g.setAttribute('position',base);g.setAttribute('normal',neutral)
 return g
}
function snapshot(avatar){
 const {eyes,lining,basis}=avatar.parts
 const {fw,sw,center,neck,mouth,tonguePC,headQ}=avatar.headMotion
 const scene=new T.Scene(),[face,scalp]=avatar.surfaces
 const neutralQ=new T.Quaternion()
 const hair=avatar.root.children.find(o=>o.name==='AnyHair'||o.name==='HairBase')
 // Recover the hair transform in head-local coordinates before clearing live pose.
 let hairMatrix
 if(hair?.visible){
  hair.updateMatrix()
  const pivot=avatar.headMotion.center
  hairMatrix=new T.Matrix4().makeTranslation(...pivot.toArray()).multiply(new T.Matrix4().makeRotationFromQuaternion(headQ.clone().invert()))
   .multiply(new T.Matrix4().makeTranslation(-pivot.x,-pivot.y,-pivot.z)).multiply(hair.matrix)
 }
 avatar.drive({},neutralQ)
 const bones=['Neck','Head','LeftEye','RightEye'].map(name=>{const b=new T.Bone();b.name=name;return b})
 const [neckBone,headBone]=bones
 neckBone.position.copy(neck).multiplyScalar(unit)
 headBone.position.copy(center).sub(neck).multiplyScalar(unit)
 scene.add(neckBone);neckBone.add(headBone)
 headBone.userData.mimicGaze=true
 function rigid(o,parent,matrix){
  const geometry=new T.BufferGeometry().copy(o.geometry),mat=o.material.clone()
  o.bakeGroom?.(geometry,mat)
  for(const key of Object.keys(geometry.attributes))if(!['position','normal','color','uv'].includes(key))geometry.deleteAttribute(key)
  mat.visible=true
  const part=new T.Mesh(geometry,mat)
  part.name=o.name||'Detail'
  geometry.applyMatrix4(matrix)
  parent.add(part)
 }
 eyes.forEach((eye,i)=>{
  const bone=bones[3-i]
  bone.position.copy(eye.position).sub(center).multiplyScalar(unit)
  headBone.add(bone)
  eye.updateWorldMatrix(true,true)
  const inv=new T.Matrix4().makeScale(unit,unit,unit).multiply(eye.matrixWorld.clone().invert())
  eye.traverseVisible(o=>{if(o.isMesh)rigid(o,bone,inv.clone().multiply(o.matrixWorld))})
 })
 const local=new T.Matrix4().makeScale(unit,unit,unit).multiply(new T.Matrix4().makeTranslation(-center.x,-center.y,-center.z))
 if(lining.visible)rigid(lining,headBone,local)
 if(hairMatrix){
  const transform=local.clone().multiply(hairMatrix)
  rigid(hair,headBone,transform)
  for(const child of hair.children)if(child.visible&&child.isMesh){child.updateMatrix();rigid(child,headBone,transform.clone().multiply(child.matrix))}
 }
 scene.updateMatrixWorld(true)
 const skeleton=new T.Skeleton(bones)
 for(const [geo,obj,w,name] of [[expressions(face,mouth,basis,tonguePC),face,fw,'Face'],[scalp.geometry.clone().scale(unit,unit,unit),scalp,sw,'Scalp']]){
  weights(geo,w)
  const mesh=new T.SkinnedMesh(geo,obj.material.clone())
  mesh.name=name
  scene.add(mesh)
  mesh.bind(skeleton,new T.Matrix4())
 }
 return scene
}

export async function saveRig(avatar,redraw){
 if(!avatar.parts||!rig.full||rig.view!=='solid')throw Error('Full head only')
 const {pose,expr}=rig
 let scene
 try{
  rig.pose=Array(10).fill(0);rig.expr={}
  scene=snapshot(avatar)
 }finally{rig.pose=pose;rig.expr=expr;redraw()}
 try{
  const buf=await new GLTFExporter().parseAsync(scene,{binary:true,onlyVisible:true})
  const link=document.createElement('a')
  link.href=URL.createObjectURL(new Blob([buf],{type:'model/gltf-binary'}))
  link.download='Mimic-Rigged.glb';link.click()
  setTimeout(()=>URL.revokeObjectURL(link.href),60000)
 }finally{
  scene.traverse(o=>{o.geometry?.dispose();o.material?.dispose();o.skeleton?.dispose()})
 }
}
