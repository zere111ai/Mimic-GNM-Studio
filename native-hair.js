import * as T from 'three'
const $=id=>document.getElementById(id)

// Reuse the animated GNM skin and scalp as a depth-only prepass for WebGPU.
function occlusion(){
 let pipeline,owner,slots=[]
 const clip=new T.Matrix4().set(1,0,0,0,0,1,0,0,0,0,.5,.5,0,0,0,1)
 return (camera,avatar)=>(device,pass,format)=>{
  if(!pipeline){
   const module=device.createShaderModule({code:`
    @group(0) @binding(0) var<uniform> mvp: mat4x4<f32>;
    @vertex fn vs(@location(0) p:vec3f)->@builtin(position) vec4f{return mvp*vec4f(p,1.);}
    @fragment fn fs()->@location(0) vec4f{return vec4f(0.);}`})
   pipeline=device.createRenderPipeline({layout:'auto',
    vertex:{module,entryPoint:'vs',buffers:[{arrayStride:12,attributes:[{shaderLocation:0,offset:0,format:'float32x3'}]}]},
    fragment:{module,entryPoint:'fs',targets:[{format,writeMask:0}]},
    depthStencil:{format:'depth24plus',depthWriteEnabled:true,depthCompare:'less'},multisample:{count:4}})
  }
  if(owner!==avatar){
   for(const s of slots){s.v.destroy();s.i.destroy();s.u.destroy()}
   owner=avatar
   const buf=(size,usage)=>device.createBuffer({size:Math.ceil(size/4)*4,usage:usage|GPUBufferUsage.COPY_DST})
   slots=avatar.surfaces.map(obj=>{
    const g=obj.geometry,v=buf(g.attributes.position.array.byteLength,GPUBufferUsage.VERTEX)
    const indices=new Uint32Array(g.index.array),i=buf(indices.byteLength,GPUBufferUsage.INDEX)
    device.queue.writeBuffer(i,0,indices)
    const u=buf(64,GPUBufferUsage.UNIFORM)
    const group=device.createBindGroup({layout:pipeline.getBindGroupLayout(0),entries:[{binding:0,resource:{buffer:u}}]})
    return {obj,v,i,u,group,count:indices.length}
   })
  }
  pass.setPipeline(pipeline)
  for(const {obj,v,i,u,group,count} of slots)if(obj.visible){
   obj.updateWorldMatrix(true,false)
   const m=clip.clone().multiply(camera.projectionMatrix).multiply(camera.matrixWorldInverse).multiply(obj.matrixWorld)
   device.queue.writeBuffer(u,0,Float32Array.from(m.elements))
   device.queue.writeBuffer(v,0,obj.geometry.attributes.position.array)
   pass.setBindGroup(0,group);pass.setVertexBuffer(0,v);pass.setIndexBuffer(i,'uint32');pass.drawIndexed(count)
  }
 }
}
export function nativeHair(redraw){
 let gpu,active,canvas,depth,failed=false,previous=''
 function fallback(e){
  console.warn('AnyHair WebGPU',e)
  if(active)active.mesh.material.visible=true
  failed=true;active=null
  $('gpuHair').checked=false
  if(canvas)canvas.hidden=true
  $('gpuStatus').textContent='WebGL2 · '+String(e.message||e).slice(0,110)
  redraw()
 }
 async function init(){
  if(!navigator.gpu||failed||!$('gpuHair').checked)return
  if(!gpu){
   const adapter=await navigator.gpu.requestAdapter({powerPreference:'high-performance'})
   if(!adapter||adapter.info?.isFallbackAdapter||/swiftshader|llvmpipe/i.test(adapter.info?.architecture||''))return
   const {WebGPUGroomRenderer}=await import('./upstream/webgpuRenderer.ts')
   canvas=document.createElement('canvas');canvas.id='fiberCanvas';canvas.hidden=true
   $('scene').append(canvas)
   gpu=new WebGPUGroomRenderer(canvas)
   depth=occlusion()
   gpu.onGpuError=fallback
   await gpu.init()
  }
  return gpu.getPreviewBudget()
 }
 function release(){
  if(canvas)canvas.hidden=true
  if(gpu&&active)gpu.clearGroom()
  active=null
 }
 async function bind(mesh,data,signal){
  if(!gpu||failed||!data.native)return
  try{
   const native=data.native
   const done=await gpu.setGroom(native,()=>!signal.aborted)
   if(!done||failed)return
   const rot=new T.Matrix4().makeRotationX(-Math.PI/2).multiply(new T.Matrix4().makeRotationZ(data.angle||0))
   const frame=new T.Quaternion().setFromRotationMatrix(rot)
   const center=new T.Vector3(...data.center)
   const mapping=rot.clone().multiplyScalar(91/data.radius)
   mapping.elements[15]=1
   mapping.setPosition(center.applyAxisAngle(new T.Vector3(1,0,0),-Math.PI/2).multiplyScalar(-91/data.radius))
   active={mesh,frame,mapping,source:!!data.original}
   previous=''
   $('gpuStatus').textContent='AnyHair WebGPU · XPBD'
  }catch(e){fallback(e)}
 }
 function render(mesh,avatar,camera,visible,look){
  if(!active||active.mesh!==mesh)return false
  const on=visible&&$('gpuHair').checked
  canvas.hidden=!on
  mesh.material.visible=!on
  if(!on)return false
  try{
   const {mapping,frame,source}=active
   mesh.updateWorldMatrix(true,false);camera.updateMatrixWorld()
   const world=mesh.matrixWorld.clone().multiply(mapping)
   const q=frame.clone().invert().multiply(mesh.getWorldQuaternion(new T.Quaternion())).multiply(frame)
   const val=k=>Number($('fin-'+k).value)
   const selected=$('ahColor').value
   const rgb=new T.Color(selected)
   const fp={hairTipTaper:look.taper,hairFrizzWave:look.wave,children:val('children'),density:val('density'),radiusScale:val('thickness'),clump:val('clump'),flyaways:val('strays')}
   const sh={mode:source&&selected==='#ffffff'?0:3,showScalp:false,rootColor:rgb.clone().multiplyScalar(.55).toArray(),midColor:rgb.toArray(),tipColor:rgb.clone().multiplyScalar(1.18).toArray(),roughness:val('rough'),coat:val('gloss')*.32,radialRoughness:.32+val('shift'),hairRootShadow:look.shadow,hairColorContrast:look.contrast,hairSaturation:look.saturation,hairLockVariation:look.variation,lightAngleDeg:Number($('azimuth').value)}
   const xp={enabled:$('gPhysics').checked,inertia:val('amount'),damping:val('damping')}
   const key=JSON.stringify([fp,sh,xp])
   if(previous!==key){gpu.mimicOptions(fp,sh,xp);previous=key}
   const status='AnyHair WebGPU · '+gpu.getVisibleFiberCount().toLocaleString()+' · XPBD '+(xp.enabled?'ON':'OFF')
   if($('gpuStatus').textContent!==status)$('gpuStatus').textContent=status
   return gpu.drawMimic(world,q,camera,depth(camera,avatar))
  }catch(e){mesh.material.visible=true;fallback(e);return false}
 }
 return {init:async()=>{try{return await init()}catch(e){fallback(e)}},bind,release,render,
  hide(){if(canvas)canvas.hidden=true},uses:mesh=>active?.mesh===mesh&&$('gpuHair').checked}
}
