import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {VRMLoaderPlugin} from '@pixiv/three-vrm'

// Read just the GLB directory first. The BIN chunk remains file-backed until needed.
async function readGLB(file,report){
 const header=new DataView(await file.slice(0,20).arrayBuffer())
 if(header.byteLength<20||header.getUint32(0,true)!==0x46546c67)throw Error('未识别到 GLB 文件头，请导出二进制 glTF 2.0')
 const version=report.version=header.getUint32(4,true)
 if(version!==2)throw Error('仅支持 glTF 2.0')
 const end=report.declaredBytes=header.getUint32(8,true)
 const jsonEnd=20+header.getUint32(12,true)
 if(end>file.size||jsonEnd>end)throw Error('文件不完整，请重新导出或复制')
 if(header.getUint32(16,true)!==0x4e4f534a)throw Error('GLB 缺少 JSON 块')
 const json=JSON.parse((await file.slice(20,jsonEnd).text()).replace(/\0+$/,''))
 const primitives=(json.meshes||[]).flatMap(m=>m.primitives||[])
 Object.assign(report,{extensions:json.extensionsUsed||[],required:json.extensionsRequired||[],
  meshes:json.meshes?.length||0,vertices:primitives.reduce((sum,p)=>sum+(json.accessors?.[p.attributes?.POSITION]?.count||0),0),
  morphTargets:Math.max(0,...primitives.map(p=>p.targets?.length||0)),skins:json.skins?.length||0,
  images:(json.images||[]).map(i=>i.mimeType||'unknown'),externalImages:(json.images||[]).filter(i=>i.uri&&!/^data:/i.test(i.uri)).length})
 if(!primitives.length)throw Error('模型没有可见网格')
 let start=jsonEnd
 while(start+8<=end){
  const chunk=new DataView(await file.slice(start,start+8).arrayBuffer())
  const size=chunk.getUint32(0,true)
  start+=8
  if(start+size>end)throw Error('文件不完整，请重新导出或复制')
  if(chunk.getUint32(4,true)===0x004e4942)return {json,bin:file.slice(start,start+size)}
  start+=size
 }
 return {json}
}
export async function loadAvatar(file,renderer,plain,report){
 report.bytes=file.size
 report.stage='header'
 const {json,bin}=await readGLB(file,report)
 report.stage='resources'
 if(plain){
  for(const mesh of json.meshes)for(const p of mesh.primitives)delete p.material
  delete json.materials;delete json.images;delete json.textures
  for(const name of ['VRM','VRMC_vrm','VRMC_springBone'])if(json.extensions)delete json.extensions[name]
 }
 const manager=new T.LoadingManager()
 let url,draco,ktx
 manager.setURLModifier(uri=>{
  if(/^(blob:|data:)/i.test(uri))return uri
  throw Error('模型引用外置资源，请导出内嵌资源的 GLB')
 })
 manager.onError=()=>{report.resourceError=true}
 try{
  if(json.buffers?.some(b=>b.uri&&!/^data:/i.test(b.uri)))throw Error('模型引用外部缓冲区，请将 BIN 打包到 GLB')
  if(json.buffers?.[0]&&!json.buffers[0].uri){
   if(!bin||bin.size<json.buffers[0].byteLength)throw Error('GLB 二进制数据缺失或不完整')
   json.buffers[0].uri=url=URL.createObjectURL(bin)
  }
  if(!plain&&report.externalImages)throw Error('贴图未内嵌，请尝试仅加载网格')
  const loader=new GLTFLoader(manager)
  if(!plain)loader.register(parser=>new VRMLoaderPlugin(parser))
  const used=new Set([...report.extensions,...report.required])
  if(used.has('KHR_draco_mesh_compression')){
   const {DRACOLoader}=await import('three/addons/loaders/DRACOLoader.js')
   draco=new DRACOLoader().setDecoderPath('./draco/').setWorkerLimit(2)
   loader.setDRACOLoader(draco)
  }
  if(used.has('EXT_meshopt_compression')){
   const {MeshoptDecoder}=await import('three/addons/libs/meshopt_decoder.module.js')
   loader.setMeshoptDecoder(MeshoptDecoder)
  }
  if(!plain&&used.has('KHR_texture_basisu')){
   const {KTX2Loader}=await import('three/addons/loaders/KTX2Loader.js')
   ktx=new KTX2Loader().setTranscoderPath('./basis/').setWorkerLimit(2).detectSupport(renderer)
   loader.setKTX2Loader(ktx)
  }
  report.stage='decode'
  const model=await loader.parseAsync(json,'')
  report.stage='scene'
  return model
 }finally{
  if(url)URL.revokeObjectURL(url)
  draco?.dispose();ktx?.dispose()
 }
}
