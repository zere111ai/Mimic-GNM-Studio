import {fullLibrary} from './full-hair'
import {nativeHair} from './native-hair'
import {hairDynamics} from './groom-motion'
import {finishPanel} from './groom-finish'
import {installLook} from './groom-look'
import {groomPanel} from './groom-panel'
import {gallery,preset,unpack} from './groom-library'
import * as T from 'three'
const $=id=>document.getElementById(id)
const invalid='请选择独立发型网格，最大 32 MB、25 万个三角形'
async function readMesh(file){
 if(file.size>32*1024**2)throw Error(invalid)
 let root
 if(/\.glb$/i.test(file.name)){
  const {GLTFLoader}=await import('three/addons/loaders/GLTFLoader.js')
  const local=new T.LoadingManager().setURLModifier(url=>{
   if(!/^(data:|blob:)/.test(url))throw Error(invalid)
   return url
  })
  root=(await new GLTFLoader(local).parseAsync(await file.arrayBuffer(),'')).scene
 }else if(/\.obj$/i.test(file.name)){
  const {OBJLoader}=await import('three/addons/loaders/OBJLoader.js')
  root=new OBJLoader().parse(await file.text())
 }else throw Error(invalid)
 root.updateMatrixWorld(true)
 const vertices=[],indices=[],v=new T.Vector3(),ids=new Map()
 root.traverseVisible(obj=>{
  if(!obj.isMesh)return
  const {attributes:{position:p},index}=obj.geometry,n=index?.count??p.count
  if(n%3||indices.length+n>750000||p.count>750000)throw Error(invalid)
  // Weld OBJ face corners so the solver can traverse adjacent triangles.
  for(let j=0;j<n;j++){
   const i=index?index.getX(j):j
   if(i>=p.count||i<0)throw Error(invalid)
   v.fromBufferAttribute(p,i).applyMatrix4(obj.matrixWorld)
   if(!Number.isFinite(v.lengthSq()))throw Error(invalid)
   const key=index?obj.id+'-'+i:[v.x,v.y,v.z].join(',')
   if(!ids.has(key)){
    ids.set(key,vertices.length/3)
    vertices.push(v.x,-v.z,v.y)
   }
   indices.push(ids.get(key))
  }
 })
 if(ids.size<4)throw Error(invalid)
 return {points:new Float32Array(vertices),faces:new Int32Array(indices)}
}
async function demo(signal){
 const r=await fetch('./anyhair/demo.bin.dat',{signal})
 if(!r.ok)throw Error('Demo '+r.status)
 const b=await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
 const [n,radius,x,y,z]=new Float32Array(b,0,5)
 const response=await fetch('./anyhair/blue.glb',{signal})
 const base=await readMesh(new File([await response.blob()],'blue.glb'))
 return {...base,radius,center:[x,y,z],offsets:new Int32Array(b,28,n),xyz:Float32Array.from(new Int16Array(b,28+4*n),x=>x/30000)}
}
async function solve({points,faces,original},signal,settings,budget){
 const rich=!!(original||budget)
 const payload=original?(await import('./upstream/meshLoader.ts')).prepareMeshForSolver(original):{
  positions:points,indices:faces,vertexCount:points.length/3,triangleCount:faces.length/3,
  triangleUv:null,vertexColors:null,baseColorTex:null,normalTex:null,
  baseColorLinear:new T.Color($('ahColor').value).toArray()
 }
 if(!crossOriginIsolated)throw Error('请用本地启动器打开独立窗口，或试用示例')
 signal.throwIfAborted()
 return new Promise((resolve,reject)=>{
  const worker=rich?new Worker(new URL('./upstream/solver.worker.ts',import.meta.url),{type:'module'}):new Worker(new URL('./anyhair/worker.js',document.baseURI),{type:'module'})
  const finish=(err,data)=>{
   clearTimeout(timer)
   worker.terminate()
   signal.removeEventListener('abort',cancel)
   if(err)reject(err)
   else resolve({...data,points,faces})
  }
  const cancel=()=>finish(signal.reason)
  const timer=setTimeout(()=>finish(Error('AnyHair timeout')),Math.max(180000,settings.count*20))
  signal.addEventListener('abort',cancel)
  worker.onerror=e=>finish(Error(e.message||'AnyHair WASM'))
  if(rich){
   worker.onmessage=({data})=>{
    if(data.type==='error')return finish(Error(data.error))
    if(data.type!=='done')return
    const g=data.groom
    finish(null,{native:budget?g:null,original,xyz:g.renderPositions,offsets:g.renderOffsets,
     radius:g.headRadius,center:[...g.headCenter],axis:g.frontAxis,colors:original?g.renderColor:null})
   }
   const s=settings
   worker.postMessage({type:'solve',id:1,mesh:payload,headMesh:null,previewBudget:budget,
    wasmBaseUrl:new URL('./anyhair/',document.baseURI).href,
    params:{threads:s.threads,frontAxis:s.front,partingMode:s.part,seed:519201,strandCount:s.count,
     pointsPerCurve:s.samples,flowPrecision:s.flow,rootRadiusMm:s.rootRadius,tipRadiusMm:s.tipRadius,
     volumeLoft:s.loft,headClearanceMm:1.5}})
   return
  }
  worker.onmessage=({data})=>finish(data.error?Error(data.error):null,data)
  worker.postMessage({points,faces,...settings})
 })
}
// Convert Z-up curves to Y-up ribbons in the head's millimetre coordinate system.
function ribbons({points,faces,xyz,offsets,center,radius,colors,original,rootRadius=.108}){
 if(!(radius>0)||!center.every(Number.isFinite)||!xyz.every(Number.isFinite))throw Error(invalid)
 const n=xyz.length/3,pos=new Float32Array(n*6),norm=new Int8Array(n*6),dir=new Int8Array(n*6),tans=new Int8Array(n*6),attrs=new Uint8Array(n*6)
 const indices=new Uint32Array((n-offsets.length+1)*6)
 const p=new T.Vector3(),normal=p.clone(),tangent=p.clone(),side=p.clone(),prev=p.clone()
 function point(out,i){
  return out.set(xyz[3*i]-center[0],xyz[3*i+2]-center[2],center[1]-xyz[3*i+1]).multiplyScalar(91/radius)
 }
 let k=0
 for(let j=1;j<offsets.length;j++){
  const a=offsets[j-1],b=offsets[j],seed=Math.round(255*(j*.618034%1))
  for(let i=a;i<b;i++){
   const t=(i-a)/Math.max(1,b-a-1)
   point(p,i)
   point(tangent,Math.min(b-1,i+1)).sub(point(normal,Math.max(a,i-1))).normalize()
   normal.copy(p);normal.y=Math.max(-20,normal.y);normal.normalize()
   side.crossVectors(tangent,normal).normalize()
   if(i>a&&side.dot(prev)<0)side.negate()
   prev.copy(side)
   p.toArray(pos,6*i);p.toArray(pos,6*i+3)
   tangent.multiplyScalar(127).toArray(tans,6*i);tangent.toArray(tans,6*i+3)
   normal.multiplyScalar(127).toArray(norm,6*i);normal.toArray(norm,6*i+3)
   side.multiplyScalar(127).toArray(dir,6*i);side.toArray(dir,6*i+3)
   attrs[6*i]=attrs[6*i+3]=Math.round(255*t)
   attrs[6*i+1]=attrs[6*i+4]=seed;attrs[6*i+2]=255
   if(i+1<b){
    const u=i*2
    indices.set([u,u+1,u+2,u+2,u+1,u+3],k);k+=6
   }
  }
 }
 const g=new T.InstancedBufferGeometry()
 for(const [key,array] of Object.entries({position:pos,normal:norm,gSide:dir,gData:attrs,gTangent:tans}))g.setAttribute(key,new T.BufferAttribute(array,3,key!=='position'))
 if(colors){
  const rgb=new Uint8Array(n*6)
  for(let i=0;i<n;i++)for(let k=0;k<3;k++)rgb[6*i+k]=rgb[6*i+k+3]=Math.round(255*Math.min(1,Math.max(0,colors[4*i+k])))
  g.setAttribute('color',new T.BufferAttribute(rgb,3,true))
 }
 g.setIndex(new T.BufferAttribute(indices,1))
 g.computeBoundingBox()
 const mesh=new T.Mesh(g,new T.MeshStandardMaterial({side:T.DoubleSide,roughness:.62,vertexColors:!!colors}))
 installLook(mesh,.94*Math.sqrt(8400/(offsets.length-1))*rootRadius/.108)
 const base=baseMesh({points,faces,center,radius,original},true)
 mesh.add(base)
 hairDynamics(mesh,base)
 mesh.name='AnyHair'
 return mesh
}
function baseMesh({points,faces,center,radius,original},inset){
 const p=new T.Vector3()
 points=points.slice()
 for(let i=0;i<points.length;i+=3){
  p.set(points[i]-center[0],points[i+2]-center[2],center[1]-points[i+1]).multiplyScalar(91/radius)
  if(inset)p.multiplyScalar(1-Math.min(.04,3/Math.max(1,p.length())))
  p.toArray(points,i)
 }
 const backing=new T.BufferGeometry()
 backing.setAttribute('position',new T.BufferAttribute(points,3))
 backing.setIndex(new T.BufferAttribute(new Uint32Array(faces.buffer),1))
 backing.computeVertexNormals();backing.computeBoundingBox()
 const base=new T.Mesh(backing,new T.MeshStandardMaterial({side:T.DoubleSide,roughness:.8}))
 if(original?.baseColorTex&&original.vertexUv){
  const {rgba8,width,height}=original.baseColorTex
  const texture=new T.DataTexture(rgba8,width,height)
  texture.colorSpace=T.SRGBColorSpace;texture.flipY=true
  texture.magFilter=T.LinearFilter;texture.minFilter=T.LinearMipmapLinearFilter
  texture.generateMipmaps=true;texture.needsUpdate=true
  backing.setAttribute('uv',new T.BufferAttribute(original.vertexUv,2))
  base.material.map=texture
 }
 base.name='HairBase'
 return base
}
export function setupHair(redraw,reset){
 $('look').insertAdjacentHTML('afterbegin',`<div class="block" id="ah"><h4>AnyHair <button id="ahClear" hidden>移除发型</button></h4>
 <div class="choices" id="ahFilters"><button aria-pressed="true">全部 · 27</button><button data-tag="P2.0" aria-pressed="false">P2.0 · 15</button><button data-tag="H3.5" aria-pressed="false">H3.5 · 12</button></div>
 <div id="ahGallery"></div>
 <p id="ahSource">选择缩略图，再展开发丝设置。</p>
 <div class="choices"><button id="ahDemo">试用示例</button><button id="ahOpen">导入 GLB / OBJ</button><a href="./anyhair/blue.glb" download>示例网格</a><input hidden type="file" id="ahFile" accept=".glb,.obj"></div>
 <label><span>原版 WebGPU</span><input type="checkbox" id="gpuHair" checked></label>
 <p id="gpuStatus"></p>
 <button id="ahSolve" aria-expanded="false" aria-controls="groomPanel">Solve Hair · 发丝设置</button>
 <div id="groomPanel" hidden></div>
 <p role="status" id="ahNote"></p><button id="ahCancel" hidden>取消转换</button>
 <div id="ahFit" hidden><div class="choices"><label><input id="ahShow" type="checkbox" checked>显示发型</label><label><input type="checkbox" id="ahBase" checked>保留底层</label><label>发色<input id="ahColor" type="color" value="#663f32"></label><button id="ahReset">重置位置</button></div><div id="ahSliders"></div></div></div>`)
 let mesh,job,source
 const yaw=new T.Quaternion(),axis=new T.Vector3(0,1,0)
 const sliders={}
 for(const [key,title,min,max,value] of [['size','大小',45,180,100],['x','左右',-100,100,0],['y','上下',-100,100,0],['z','前后',-120,120,0],['yaw','旋转',-180,180,0]]){
  const label=document.createElement('label')
  label.innerHTML=title+'<input type="range" min="'+min+'" max="'+max+'" value="'+value+'"><output></output>'
  $('ahSliders').append(label)
  const input=label.querySelector('input')
  input.oninput=()=>{
   sliders[key]=Number(input.value)
   label.lastChild.textContent=input.value+(key==='size'?'%':key==='yaw'?'°':' mm')
   redraw()
  }
  input.ondblclick=()=>{input.value=value;input.oninput()}
 }
 $('ahReset').onclick=()=>document.querySelectorAll('#ahSliders input').forEach(i=>i.ondblclick())
 const native=nativeHair(redraw)
 const library=fullLibrary(run)
 $('gpuHair').onchange=()=>{$('gpuStatus').textContent=$('gpuHair').checked?'重新生成以启用原版渲染':'WebGL2';redraw()}
 function dispose(){
  native.release()
  if(mesh){mesh.motion?.dispose();mesh.removeFromParent();mesh.traverse(o=>{o.geometry.dispose();o.material.map?.dispose();o.material.dispose()});mesh=null}
 }
 const finish=finishPanel(()=>mesh,redraw)
 const panel=groomPanel(()=>{if(mesh?.setLook)$('ahColor').oninput()},()=>run('solve'))
 const highlight=gallery(id=>run('preview',id))
 const note=$('ahNote')
 function choose(next,label){
  source=next
  library.select(next?.id)
  highlight(next?.id)
  $('ahSource').textContent=label
  $('gGenerate').disabled=!next
  $('ahFront').value=0
 }
 $('ahClear').onclick=()=>{
  dispose();finish.bind(null);choose(null,'选择缩略图，再展开发丝设置。')
  $('ahFit').hidden=$('ahClear').hidden=true;note.textContent='';reset();redraw()
 }
 $('ahBase').onchange=()=>{if(mesh.children.length)mesh.children[0].visible=$('ahBase').checked;redraw()}
 $('ahShow').onchange=()=>{reset();redraw()}
 $('ahColor').oninput=()=>{
  mesh.material.color.set($('ahColor').value)
  mesh.setLook?.(panel.live(),$('ahColor').value)
  mesh.children[0]?.material.color.copy(mesh.material.color).multiplyScalar(.56)
  redraw()
 }
 $('ahCancel').onclick=()=>job?.abort()
 function show(next,keepFit){
  dispose();mesh=next
  $('ahFit').hidden=$('ahClear').hidden=false;$('ahShow').checked=true
  finish.bind(mesh)
  $('ahBase').parentElement.hidden=!mesh.children.length
  $('ahBase').onchange();$('ahColor').oninput()
  if(!keepFit)$('ahReset').click()
  if(!$('scope').hidden){
   if(!$('headMode').classList.contains('active'))$('headMode').click()
   if(!$('solid').classList.contains('active'))$('solid').click()
   if($('skinMode').getAttribute('aria-pressed')!=='true')$('skinMode').click()
  }
  reset();redraw()
 }
 async function run(mode,id,file){
  if(job)return
  job=new AbortController()
  const {signal}=job,start=performance.now()
  const solving=mode==='solve'
  const seconds=()=>((performance.now()-start)/1000).toFixed(1)+' s'
  const buttons=document.querySelectorAll('#qualityActions button,#gpuHair,#ahGallery button,#ahClear,#ahOpen,#ahDemo,#ahFront,#ahCount')
  for(const b of buttons)b.disabled=true
  $('gSettings').disabled=$('gStyle').disabled=$('gGenerate').disabled=true
  $('ahCancel').hidden=false
  note.textContent=solving?'正在生成发丝…':'正在载入…'
  const timer=solving?setInterval(()=>note.textContent='正在生成发丝… '+seconds(),500):null
  try{
   if(id){
    const data=await library.read(mode,id,file,signal)||{...await unpack(id,signal),...preset(id)}
    signal.throwIfAborted()
    const next=baseMesh(data,false)
    choose(data,data.tag+' · '+data.name)
    $('ahColor').value=data.original?'#ffffff':data.color
    show(next,false)
    note.textContent=data.temporary?'完整版仅在本次会话可用':data.original?'完整版网格预览':'网格预览'
    $('gpuStatus').textContent=''
    $('ahGallery').querySelector('[data-id="'+id+'"]').scrollIntoView({block:'nearest'})
   }else{
    const settings=panel.settings()
    let data
    if(solving){
     const input=source.file?await readMesh(source.file):source
     // Bundled meshes are already oriented +Z. Auto-detect only custom assets.
     if(!source.file&&!settings.front)settings.front=4
     const budget=await native.init()
     data=await solve(input,signal,settings,budget)
     data.rootRadius=settings.rootRadius
     if(source.id)Object.assign(data,preset(source.id))
     if(data.axis!==4){
      const angle=[0,-Math.PI/2,Math.PI/2,Math.PI,0][data.axis]
      data.angle=angle
      const cs=Math.cos(angle),sn=Math.sin(angle)
      data.points=input.points.slice()
      for(const arr of [data.points,data.xyz,data.center]){
       for(let i=0;i<arr.length;i+=3){
        const x=arr[i],y=arr[i+1]
        arr[i]=x*cs-y*sn;arr[i+1]=x*sn+y*cs
       }
      }
     }
    }else data=await demo(signal)
    signal.throwIfAborted()
    const next=ribbons(data)
    if(!solving)choose({points:data.points,faces:data.faces},'AnyHair · Demo')
    show(next,solving&&!!mesh)
    $('gpuStatus').textContent='WebGL2'
    await native.bind(next,data,signal)
    if(native.uses(next)){$('ahBase').checked=false;$('ahBase').onchange()}
    redraw()
    note.textContent='AnyHair · '+(data.offsets.length-1).toLocaleString()+' · '+seconds()
    $('groomPanel').hidden=true;$('ahSolve').setAttribute('aria-expanded','false')
    $('ahSolve').scrollIntoView({block:'start'})
   }
  }catch(e){note.textContent=signal.aborted?'':e.message}
  finally{
   clearInterval(timer);job=null
   for(const b of buttons)b.disabled=false
   library.select(source?.id)
   $('gSettings').disabled=$('gStyle').disabled=false;$('gGenerate').disabled=!source;$('ahCancel').hidden=true
  }
 }
 $('ahSolve').onclick=()=>{
  const box=$('groomPanel')
  box.hidden=!box.hidden
  $('ahSolve').setAttribute('aria-expanded',String(!box.hidden))
  if(!box.hidden)$('ahSolve').scrollIntoView({block:'start'})
 }
 $('ahDemo').onclick=()=>run('demo')
 $('ahOpen').onclick=()=>$('ahFile').click()
 $('ahFile').onchange=e=>{
  const file=e.target.files[0];e.target.value=''
  if(!file||job)return
  const id=library.lookup(file.name)
  if(id)return run('upload',id,file)
  if(file.size>32*1024**2){note.textContent=invalid;return}
  $('ahClear').click()
  choose({file},file.name)
  if($('groomPanel').hidden)$('ahSolve').click()
  $('ahClear').hidden=false
  note.textContent='仅导入发型网格，Y 轴朝上。转换在本机完成。'
 }
 return {
  get active(){return !!mesh&&$('ahShow').checked},
  get distance(){const box=mesh.geometry.boundingBox;return Math.max(1.23,(box.max.y-box.min.y)/285,(box.max.x-box.min.x)/365)},
  get offset(){const box=mesh.geometry.boundingBox;return Math.min(0,(box.max.y+box.min.y+100)*.007+.5)},
  testPose:finish.testPose,
  detach(){native.hide();mesh?.motion?.reset();mesh?.removeFromParent()},
  update(avatar,visible,dt,camera){
   if(!mesh)return
   if(!visible){if(mesh.parent)this.detach();return}
   const {parent,headQ,center,fit,customSpace}=avatar.headMotion
   const hostNode=parent||avatar.root
   if(mesh.parent!==hostNode)hostNode.add(mesh)
   mesh.scale.copy(fit).multiplyScalar(sliders.size/100)
   if(customSpace){
    // Parented directly under mixamorigHead via hairAnchor — inherits full head+neck rotation automatically!
    mesh.quaternion.copy(yaw.setFromAxisAngle(axis,sliders.yaw*Math.PI/180))
    mesh.position.set(sliders.x*fit.x,(32+sliders.y)*fit.y,(-18+sliders.z)*fit.z)
   }else{
    mesh.quaternion.copy(headQ).multiply(yaw.setFromAxisAngle(axis,sliders.yaw*Math.PI/180))
    mesh.position.set(sliders.x,50+sliders.y,-64+sliders.z).sub(center).applyQuaternion(headQ).add(center)
   }
   const moving=native.render(mesh,avatar,camera,true,panel.live())
   if(native.uses(mesh))return moving
   mesh.material.visible=true
   return mesh.motion?.step(dt,finish.amount(),finish.damping())
  }
 }
}
