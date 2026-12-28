import {app} from '/scripts/app.js'
import {api} from '/scripts/api.js'
import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {OrbitControls} from 'three/addons/controls/OrbitControls.js'

function link(info, filename=info.filename){
 const params=new URLSearchParams({type:info.type,subfolder:info.subfolder,filename})
 return api.apiURL('/view?'+params)
}
function panel(node,show){
 const host=document.createElement('div')
 host.style.cssText='display:flex;flex-direction:column;gap:6px;box-sizing:border-box;width:100%;height:100%;padding:6px;background:#101827;border-radius:10px;color:#dbeafe;font:12px system-ui;overflow:hidden'
 const bar=document.createElement('div')
 bar.style.cssText='display:flex;align-items:center;gap:8px;flex-wrap:wrap;padding:4px'
 const label=document.createElement('span')
 label.textContent='等待运行 · Queue to build'
 bar.append(label)
 if(show){
  const slot=document.createElement('div')
  slot.style.cssText='flex:1;position:relative;min-height:0;border-radius:7px;background:radial-gradient(#334d69,#172438)'
  host.append(slot)
  host.slotBox=slot
 }
 host.append(bar)
 const widget=node.addDOMWidget('mimic','mimic',host,{serialize:false,hideOnZoom:false})
 widget.computeSize=w=>[w,show?385:72]
 node.setSize([Math.max(330,node.size[0]),show?480:218])
 let version=0,release
 node.mimicUpdate=async info=>{
  const task=++version
  release?.()
  bar.replaceChildren(label)
  label.textContent='有效样本 '+info.used+' / '+info.total
  if(!show){
   for(const file of ['character.glb','identity.npz']){
    const a=document.createElement('a')
    a.href=link(info,file);a.download=file;a.textContent='↓ '+file
    a.style.cssText='color:#93c5fd;font-weight:600;pointer-events:auto'
    a.onpointerdown=e=>e.stopPropagation()
    bar.append(a)
   }
   return
  }
  const box=host.slotBox
  box.replaceChildren()
  try{
   const {scene:model}=await new GLTFLoader().loadAsync(link(info))
   if(task!==version)return
   const scene=new T.Scene(),camera=new T.PerspectiveCamera(32,1,.01,5)
   const gl=new T.WebGLRenderer({alpha:true,antialias:true})
   gl.setPixelRatio(Math.min(devicePixelRatio,1.6))
   const canvas=gl.domElement
   canvas.style.cssText='width:100%;height:100%;position:absolute;touch-action:none;cursor:grab'
   box.append(canvas)
   const ctl=new OrbitControls(camera,canvas)
   const home=()=>{camera.position.set(-.25,.035,.67);ctl.target.set(0,0,0);ctl.update()}
   home();ctl.minDistance=.22;ctl.maxDistance=2
   const sun=new T.DirectionalLight(0xffffff,2.1)
   sun.position.set(-3,4,3)
   const rim=new T.DirectionalLight(0x99dcff,2.7)
   rim.position.set(2,2,-2)
   scene.add(model,sun,rim,new T.HemisphereLight(0xe9f6ff,0xbad5ff,1.26))
   function draw(){gl.render(scene,camera)}
   ctl.addEventListener('change',draw)
   const resize=new ResizeObserver(()=>{
    const w=box.clientWidth,h=box.clientHeight
    if(w&&h){camera.aspect=w/h;camera.updateProjectionMatrix();gl.setSize(w,h,false);draw()}
   })
   resize.observe(box)
   canvas.ondblclick=home
   for(const k of ['pointerdown','wheel','dblclick'])canvas.addEventListener(k,e=>e.stopPropagation())
   label.textContent+='  ·  拖动旋转 / 滚轮缩放 / 双击复位'
   release=()=>{resize.disconnect();ctl.dispose();model.traverse(o=>{o.geometry?.dispose();o.material?.dispose()});gl.dispose();gl.forceContextLoss()}
  }catch(err){label.textContent='预览失败 · '+err.message}
 }
 const old=node.onRemoved
 node.onRemoved=function(...args){version++;release?.();return old?.apply(this,args)}
}
app.registerExtension({name:'Mimic.GNM.v1',beforeRegisterNodeDef(type,def){
 if(!['MimicGNMPreview','MimicGNMExport'].includes(def.name))return
 const init=type.prototype.onNodeCreated,done=type.prototype.onExecuted
 type.prototype.onNodeCreated=function(...args){const r=init?.apply(this,args);panel(this,def.name==='MimicGNMPreview');return r}
 type.prototype.onExecuted=function(data){done?.apply(this,arguments);const info=(data.mimic||data.mimic_file)?.[0];if(info)this.mimicUpdate(info)}
}})
