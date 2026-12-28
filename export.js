import * as T from 'three'
import {GLTFExporter} from 'three/addons/exporters/GLTFExporter.js'
// Snapshot before any async encoding so live motion cannot mix two poses.
export async function saveGLB(root){
 const model=new T.Group()
 model.name='Mimic_GNM'
 model.userData.copyright='Derived from Google GNM v4, Copyright 2026 Google LLC, Apache-2.0'
 root.updateMatrixWorld(true)
 const origin=new T.Matrix4().makeScale(1/14,1/14,1/14)
 const textures=new Map()
 root.traverseVisible(obj=>{
  if(!obj.isMesh)return
  const g=new T.BufferGeometry().copy(obj.geometry)
  const m=obj.material.clone()
  obj.bakeGroom?.(g,m)
  for(const key of Object.keys(g.attributes))if(!['position','normal','color','uv'].includes(key))g.deleteAttribute(key)
  if(m.map){
   if(!textures.has(m.map)){
    const texture=m.map.clone()
    texture.userData={mimeType:'image/png'}
    textures.set(m.map,texture)
   }
   m.map=textures.get(m.map)
  }
  const mesh=new T.Mesh(g,m)
  mesh.name=obj.name||'Part_'+model.children.length
  mesh.applyMatrix4(origin.clone().multiply(obj.matrixWorld))
  model.add(mesh)
 })
 try{
  const data=await new GLTFExporter().parseAsync(model,{binary:true,onlyVisible:true})
  const url=URL.createObjectURL(new Blob([data],{type:'model/gltf-binary'}))
  const link=document.createElement('a')
  link.href=url;link.download='Mimic-Head.glb';link.click()
  setTimeout(()=>URL.revokeObjectURL(url),60000)
 }finally{
  for(const o of model.children){o.geometry.dispose();o.material.dispose()}
  textures.forEach(t=>t.dispose())
 }
}
