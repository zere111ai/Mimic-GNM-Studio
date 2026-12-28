// AnyHair v1.4.0, WASM32 ABI 101. The caller terminates this worker after one job.
import init from './mesh_to_groom.js'
self.onmessage=async({data:{points,faces,count,front,samples,flow,threads,loft,part,rootRadius,tipRadius}})=>{
 try{
  const mod=await init({groomThreads:threads,locateFile:f=>new URL(f,import.meta.url).href})
  if(mod._mtg_wasm_abi_version()!==101)throw Error('AnyHair ABI mismatch')
  const copy=a=>{
   const p=mod._mtg_wasm_alloc(a.byteLength)
   if(!p)throw Error('Out of memory')
   mod.HEAPU8.set(new Uint8Array(a.buffer),p>>>0)
   return p
  }
  const read=p=>{const a=mod.HEAPU8;return new TextDecoder().decode(a.slice(p,a.indexOf(0,p)))}
  const pos=copy(points),idx=copy(faces)
  const session=mod._mtg_wasm_solve(points.length/3,faces.length/3,pos,idx,0,0,0,0,0,0,0,0,0,.2,.09,.05,
    0,0,0,0,front,part,519201,count,samples,flow,threads,rootRadius,tipRadius,loft,1.5)
  mod._mtg_wasm_free_buf(pos);mod._mtg_wasm_free_buf(idx)
  if(!session)throw Error(read(mod._mtg_wasm_last_error())||'No strands')
  const stats=JSON.parse(read(mod._mtg_wasm_stats_json_ptr(session)))
  const guides=mod._mtg_wasm_guide_count(session),length=mod._mtg_wasm_render_count(session)
  if(!length||length>100000)throw Error('Unexpected strand count')
  const first=(mod._mtg_wasm_curve_offsets(session)>>>2)+guides
  const offsets=new Int32Array(mod.HEAP32.subarray(first,first+length+1))
  const base=offsets[0]
  for(let i=0;i<=length;i++)offsets[i]-=base
  const start=(mod._mtg_wasm_point_positions_xyz(session)>>>2)+base*3
  const xyz=new Float32Array(mod.HEAPF32.subarray(start,start+offsets[length]*3))
  const center=stats.cranial_center_world||['x','y','z'].map(k=>mod['_mtg_wasm_frame_origin_'+k](session))
  const radius=stats.skull_radius_world||.095*mod._mtg_wasm_frame_scale(session)
  const axis=mod._mtg_wasm_frame_front_axis(session)
  mod._mtg_wasm_destroy(session)
  self.postMessage({offsets,xyz,center,radius,axis,guides},[offsets.buffer,xyz.buffer])
 }catch(err){self.postMessage({error:String(err.message||err)})}
}
