import {recorder} from './recording'
import {setupHair} from './anyhair'
import {createSplats} from './splats'
import {visionFiles} from './assets'
import {setupLook} from './look'
import {markProfile} from './details'
import {panel} from './panel'
import {rig} from './head'
import {translate} from './translate'
import {editor} from './editor'
import {infer,gmrProfile} from "./gmr"
import {releaseDense,createPhotoDetector,loadDense,combine,extract,fit,presets,median} from './reference'
import * as T from 'three'
import {OrbitControls} from 'three/addons/controls/OrbitControls.js'
import {FaceLandmarker,FilesetResolver} from '@mediapipe/tasks-vision'
import {createIcons,ScanFace,ShieldCheck,CircleHelp,Video,Activity,Box,Pause,Play,Scan,Maximize,UserRound,Upload,Image,SlidersHorizontal,RotateCcw} from 'lucide'
import {loadMask} from './mask'
const $=id=>document.getElementById(id)
// Bilibili Toy SDK safe-area adaptation (graceful no-op in regular browsers)
try{
 const toy=window.toy
 const applyInsets=s=>{
  const a=s?.safeAreaInsets;if(!a)return
  const r=document.documentElement.style
  if(typeof a.top==='number')r.setProperty('--toy-safe-top',a.top+'px')
  if(typeof a.bottom==='number')r.setProperty('--toy-safe-bottom',a.bottom+'px')
  if(typeof a.left==='number')r.setProperty('--toy-safe-left',a.left+'px')
  if(typeof a.right==='number')r.setProperty('--toy-safe-right',a.right+'px')
 }
 if(toy?.getContainerState){const res=toy.getContainerState();if(res?.then)res.then(applyInsets).catch(()=>{});else applyInsets(res)}
 toy?.onContainerChange?.(applyInsets)
}catch{}
const icons={ScanFace,ShieldCheck,CircleHelp,Video,Activity,Box,Pause,Play,Scan,Maximize,UserRound,Upload,Image,SlidersHorizontal,RotateCcw}
createIcons({icons})
const dialog=document.querySelector('dialog')
function explain(title,body){
 dialog.querySelector('h3').textContent=title
 dialog.querySelector('article').textContent=body
 dialog.showModal()
}
dialog.querySelector('button').onclick=()=>dialog.close()
$('help').onclick=()=>explain('使用指南','摄像头模式会采集 9 帧平视画面并锁定脸型。切换内置脸型或参考图后，摄像头仍可驱动表情。参考图支持 1–5 张同一人的照片。建议正面一张，左右各转 20–45°，自然闭嘴。点击缩略图并排对比，点 × 移除，刷新清空。\n\n默认全头预览。「表情」中可手动控制舌头。可勾选模拟动画。正侧面请先添加正面图，再选择新增正侧照并标记七点。对比时显示静态模型，开启的摄像头仍会采集。按 W 可切换拓扑和 Wireframe。开启摄像头后，请允许视频权限，正对镜头。暂停只冻结角色，关闭摄像头可结束采集。\n\n拖动角色旋转，滚轮或双指缩放，右键拖动平移。\n\n导入自带贴图的 VRM 或 GLB。VRM 使用标准表情，GLB 请使用 ARKit 命名的形变通道，如 jawOpen。无匹配通道时仅转头。')
$('notice').textContent='正在加载脸型模型…'
const mask=await loadMask().catch(error=>{
 $('notice').textContent='脸型模型加载失败，请刷新页面'
 throw error
})
$('notice').textContent='支持 GLB / VRM / GNM identity.npz'
let source='builtin',selected='male',savedPhoto=null,captured=null,samples=[],collecting=false
const hint=$('hint'),initialHint=hint.innerHTML
function busy(value){
 for(const id of ['localFit','gmrFit','ref','builtin','upload','clear','cameraMode','photoMode','male','female','recalibrate','sideAdd'])$(id).disabled=value
}
function displaySource(mode){
 source=mode
 for(const [id,panel] of [['cameraMode','cameraPanel'],['builtin','presetPanel'],['photoMode','photoPanel']]){
  $(panel).hidden=id!==mode
  $(id).classList.toggle('active',id===mode)
 }
 for(const id of ['customHead','male','female'])$(id)?.classList.toggle('active',id===selected)
 $('upload').classList.toggle('active',mode==='custom'&&selected!=='customHead')
}
function useShape(profile,name){
 const next=mask(profile)
 next.strength(1)
 setAvatar(next,name)
}
function preset(id){
 selected=id
 displaySource('builtin')
 useShape(presets[id],$(id).textContent)
}
async function loadBuiltInHead(){
 selected='customHead'
 displaySource('builtin')
 $('notice').textContent='正在加载内置精修头模…'
 try{
  const r=await fetch('./preset-head.glb.dat')
  if(!r.ok)throw Error('HTTP '+r.status)
  const raw=await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
  const file=new File([raw],'preset-head.glb',{type:'model/gltf-binary'})
  const report={plain:false}
  const next=await (await import('./avatar')).importAvatar(file,renderer,false,report)
  setAvatar(next,'精修头模')
  displaySource('builtin')
  $('notice').textContent='已加载内置精修头模 · 支持 51 表情面捕、姿态调节与 27 款发型'
 }catch(err){
  console.error('Built-in head load error',err)
  preset('female')
 }
}
$('customHead').onclick=()=>loadBuiltInHead()
$('male').onclick=()=>preset('male')
$('female').onclick=()=>preset('female')
$('builtin').onclick=()=>selected==='customHead'?loadBuiltInHead():preset(selected)
function beginCapture(){
 collecting=true
 samples=[]
 $('calibration').textContent='正对镜头，自然闭嘴，保持片刻'
 $('recalibrate').textContent='重新采集'
}
function captureFrame(result){
 if(source!=='cameraMode'||!collecting)return
 try{
  samples.push(fit(result,video.videoWidth,video.videoHeight,true))
 }catch(e){
  samples=[]
  $('calibration').textContent=e.message
  return
 }
 $('calibration').textContent='正在采集 · '+samples.length+' / 9'
 if(samples.length===9){
  captured=median(samples)
  collecting=false
  samples=[]
  useShape(captured,'摄像头脸型')
  $('calibration').textContent='脸型已锁定 · 表情实时跟随'
 }
}
function cameraMode(retry){
 displaySource('cameraMode')
 if(captured)useShape(captured,'摄像头脸型')
 else useShape(null,'等待采集')
 if(!captured||retry)beginCapture()
 else{
  collecting=false
  $('calibration').textContent='已使用上次采集的脸型'
 }
 if(!stream&&!$('start').disabled)$('start').click()
}
$('cameraMode').onclick=()=>cameraMode(false)
$('recalibrate').onclick=()=>cameraMode(true)
let useGmr=false
function updateEngine(active){
 useGmr=active
 $('localFit').classList.toggle('active',!active)
 $('gmrFit').classList.toggle('active',active)
 $('engineNote').textContent=active?'GMR v4 · 已融合本地关键点，切换无需重传':'本机分析最长边 2048 px。GMR 仅在确认后发送 252 × 252 裁剪图。'
}
$('localFit').onclick=()=>{updateEngine(false);photoMode()}
$('gmrFit').onclick=async()=>{
 const pending=photos.filter(p=>!p.shape.indices&&!p.gmr).length
 if(pending){
  const consent=$('consent')
  consent.querySelector('article').textContent='发送 '+pending+' 张 252×252 人脸裁剪图到本应用服务器进行一次推理。应用仅在内存中处理，不保存照片。摄像头视频和手工标记的正侧面图不会发送。\n\n仅使用本人或经授权的照片。取消可继续使用本地拟合。'
  consent.returnValue=''
  const choice=new Promise(resolve=>consent.onclose=()=>resolve(consent.returnValue))
  consent.showModal()
  if(await choice!=='send')return
 }
 busy(true)
 $('thumbs').inert=true
 $('engineNote').textContent='正在计算 GMR 脸型…'
 try{
  await infer(photos)
  updateEngine(true)
  photoMode()
 }catch(err){
  updateEngine(false)
  $('engineNote').textContent=err.message
 }finally{
  if(!photos.length)releaseDense()
  busy(false)
  $('sideAdd').disabled=$('ref').disabled=photos.length===5
  $('thumbs').inert=false
 }
}

function photoMode(){
 displaySource('photoMode')
 if(savedPhoto){
  useShape(useGmr?(savedPhoto.hybrid??=gmrProfile(photos,savedPhoto.shape)):savedPhoto.shape,useGmr?'GMR v4':'参考脸型')
  $('strength').oninput()
 }else useShape(null,'等待参考照片')
}
$('photoMode').onclick=()=>{photoMode();if(!savedPhoto)$('photo').click()}
let photos=[]
$('ref').onclick=()=>$('photo').click()
$('clear').onclick=()=>applyPhotos([])
$('strength').oninput=()=>{
 const value=$('strength').value
 $('strength').previousElementSibling.lastChild.textContent=value+'%'
 avatar.strength?.(Number(value)/100)
}
async function markExisting(p,i){
 if(!photos.some(other=>other!==p&&!other.shape.indices)){
  hint.textContent='请保留至少一张普通正面或斜侧面照，再标记正侧面。'
  return
 }
 busy(true)
 $('thumbs').inert=true
 try{
  const image=new window.Image()
  image.src=p.preview
  await image.decode()
  const shape=await markProfile(image,p.shape.indices?p.shape:null)
  const next=photos.slice()
  next[i]={...p,shape,automatic:p.automatic||(!p.shape.indices?p.shape:null)}
  applyPhotos(next)
  $('which').value=String(i)
  hint.textContent='已应用七点轮廓。此图仅校正侧面深度，不参与贴图提取或 GMR 上传。'
 }catch(err){
  if(err.message!=='已取消侧脸标记'){hint.classList.add('error');hint.textContent=err.message}
 }finally{
  busy(false)
  $('thumbs').inert=false
  $('sideAdd').disabled=$('ref').disabled=photos.length===5
 }
}
function applyPhotos(next){
 if(next.length&&next.every(p=>p.shape.indices)){hint.textContent="请先移除正侧面标记，或清空全部";return}
 const fitted=next.length?{shape:combine(next)}:null
 tools.clearRemoved(next)
 photos=next
 savedPhoto=fitted
 updateEngine(!!fitted&&useGmr&&next.every(p=>p.gmr||p.shape.indices))
 if(!next.length)releaseDense()
 $('profile').hidden=!photos.length
 $('thumbs').replaceChildren()
 $('comparison').hidden=!photos.length
 $('which').replaceChildren()
 for(const [i,p] of photos.entries()){
  const card=document.createElement('div')
  card.className='photoCard'
  const manual=!!p.shape.indices
  const deg=Math.round(Math.abs(p.shape.yaw)*180/Math.PI)
  const arrow=p.shape.yaw>0?'→':'←'
  const label=manual?arrow+' 90° · 手动':deg<12?'正面 ≈ '+deg+'°':arrow+' ≈ '+deg+'°'
  $('which').add(new Option('参考图 '+(i+1)+' · '+label,i))
  const button=(cls,text,action)=>{
   const b=document.createElement('button')
   b.className=cls;b.textContent=text;b.onclick=action;card.append(b)
   return b
  }
  const preview=button('previewPhoto',label,()=>{
   $('which').value=String(i);compare('side')
  })
  const img=document.createElement('img')
  img.src=p.thumbnail;img.alt='参考图 '+(i+1)
  preview.prepend(img)
  preview.title='点击并排查看完整照片'
  const remove=button('removePhoto','×',()=>applyPhotos(photos.filter(x=>x!==p)))
  remove.title='移除第 '+(i+1)+' 张'
  remove.setAttribute('aria-label',remove.title)
  if(manual||deg>=12){
   const mark=button('markPhoto',manual?'编辑七点':'标为正侧面',()=>markExisting(p,i))
   if(!manual&&deg>=48)mark.classList.add('suggest')
  }
  if(manual&&p.automatic)button('autoPhoto','恢复自动估计',()=>{
   const next=photos.slice()
   next[i]={...p,shape:p.automatic,automatic:null}
   applyPhotos(next)
  })
  $('thumbs').append(card)
 }
 $('sideAdd').disabled=$('ref').disabled=photos.length===5
 $('ref').lastElementChild.textContent=photos.length+' / 5'
 $('photoCount').textContent=photos.length===1?'已拟合 1 张':'已联合拟合 '+photos.length+' 张'
 hint.classList.remove('error')
 hint.innerHTML=initialHint
 if(!photos.length)$('strength').value=100
 else if(!photos.some(p=>Math.abs(p.shape.yaw)<.25))hint.textContent='建议补充一张正面照，帮助确定脸宽和眼距'
 else if(photos.some(p=>p.shape.expressive))hint.textContent='有照片表情明显，已降低相关区域的权重'
 else if(photos.length>1)hint.textContent='已联合拟合。点照片并排查看，点右上角 × 移除。'
 photoMode()
}
$('sideAdd').onclick=()=>$('sideFile').click()
$('sideFile').onchange=$('photo').onchange=async e=>{
 const manual=e.target.id==='sideFile'
 const files=Array.from(e.target.files)
 e.target.value=''
 if(!files.length)return
 const errors=[]
 const report=msg=>{hint.classList.add('error');hint.textContent=msg}
 if(files.length+photos.length>5)return report('最多 5 张，本次还可添加 '+(5-photos.length)+' 张。请重新选择。')
 busy(true)
 $('thumbs').inert=true
 hint.classList.remove('error')
 hint.textContent='正在加载本地拟合模型…'
 let detector
 try{
  await loadDense()
  if(!manual)detector=await createPhotoDetector()
  const next=[...photos]
  for(const [i,file] of files.entries()){
   hint.textContent='正在分析第 '+(i+1)+' / '+files.length+' 张…'
   await new Promise(resolve=>requestAnimationFrame(resolve))
   try{
    const photo=await extract(file,detector,manual)
    if(next.some(p=>p.thumbnail===photo.thumbnail))throw Error('重复照片，已跳过')
    next.push(photo)
   }catch(err){errors.push(file.name+'：'+err.message+(!manual&&photos.length?'。正侧面可使用标记入口':''))}
  }
  if(next.length>photos.length)applyPhotos(next)
  if(errors.length)report(errors.join('；'))
 }catch(err){report(err.message)}
 finally{
  detector?.close()
  if(!photos.length)releaseDense()
  busy(false)
  $('sideAdd').disabled=$('ref').disabled=photos.length===5
  $('thumbs').inert=false
 }
}
const channels={eyeBlinkLeft:'左眼眨眼',eyeBlinkRight:'右眼眨眼',jawOpen:'张嘴',mouthSmileLeft:'微笑',browInnerUp:'抬眉'}
for(const [k,label] of Object.entries(channels))$('meters').insertAdjacentHTML('beforeend','<label>'+label+'<output></output></label><progress max="1" id="'+k+'"></progress>')
for(const [id,label,value] of [['gain','表情强度',100],['smooth','平滑度',50],['turn','转头幅度',90]]){
 $('ranges').insertAdjacentHTML('beforeend','<label>'+label+'<output></output></label><input type="range" id="'+id+'" max="'+(id==='smooth'?95:150)+'" value="'+value+'">')
 const el=$(id)
 el.oninput=()=>el.previousElementSibling.lastChild.textContent=el.value+'%'
 el.oninput()
}
$('defaults').onclick=()=>document.querySelectorAll('#ranges input[type=range]').forEach(el=>{el.value=el.defaultValue;el.oninput()})
let prev=0,count=0,start=0,queued=false
const scene=new T.Scene(),camera=new T.PerspectiveCamera(35,.9,.01,100)
const renderer=new T.WebGLRenderer({alpha:true,antialias:true})
const host=$('scene')
host.append(renderer.domElement)
renderer.setPixelRatio(Math.min(devicePixelRatio,1.5))
const controls=new OrbitControls(camera,renderer.domElement)
function resize(){
 camera.aspect=host.clientWidth/host.clientHeight
 camera.updateProjectionMatrix()
 renderer.setSize(host.clientWidth,host.clientHeight)
}
new ResizeObserver(resize).observe(host)
let custom=false,groom
function reset(){
 if(rig.full&&!custom){
  const distance=Math.max(9.25,6.8*host.clientHeight/host.clientWidth)*(groom?.active?groom.distance:1)
  const angle=$('stage').classList.contains('split')||!$('overlay').hidden?0:.45
  const offset=groom?.active?groom.offset:0
  camera.position.set(-distance*Math.sin(angle),offset,distance*Math.cos(angle)-.94)
  controls.target.set(0,offset,-.94);controls.update();return
 }
 camera.position.set(0,-.24,Math.max(5.7,4.8*host.clientHeight/host.clientWidth))
 controls.target.set(0,-.24,0);controls.update()
}
reset()
$('reset').onclick=reset
$('full').onclick=()=>document.fullscreenElement?document.exitFullscreen():$('stage').requestFullscreen?.()
let avatar=mask(presets.male),paused=false
avatar.strength(1)
displaySource('builtin')
$('name').textContent=$('male').textContent
scene.add(avatar.root)
let wire='blue',splats
function dropSplats(){splats?.dispose();splats=null}
const tools=editor(()=>avatar,(value,editing)=>setStyle(wire==='splat'&&editing?'splat':value),(data,name)=>{
 displaySource('saved')
 const next=mask(data)
 next.strength(data.amount)
 setAvatar(next,name)
},()=>photos.filter(p=>!p.shape.indices).sort((a,b)=>Math.abs(a.shape.yaw)-Math.abs(b.shape.yaw))[0],redraw)
$('skinMode').onclick=()=>setStyle('skin')
function setStyle(value=wire){
 if(value==='splat'&&rig.view!=='solid'){
  if(arguments.length)$('solid').click()
  else value='skin'
 }
 dropSplats()
 wire=value
 const gaussian=wire==='splat'&&!!avatar.style
 $('splatBox').hidden=!gaussian
 $('splat').setAttribute('aria-pressed',String(gaussian))
 rig.blue=value==='blue'
 $('bars').hidden=!avatar.style
 $('resetRig').hidden=false
 for(const b of $('tabs').children){
  const pane=b.dataset.pane
  b.disabled=pane==='identity'?!avatar.style:(pane==='expression'?!avatar.style&&!avatar.hasExpressions:false)
 }
 $('scope').hidden=!avatar.style
 $('blue').classList.toggle('active',rig.blue)
 avatar.style?.(wire===true,wire==='skin'||gaussian?tools.maps():null)
 $('skinMode').setAttribute('aria-pressed',String(wire==='skin'))
 $('silver').setAttribute('aria-pressed',String(!wire))
 $('wire').setAttribute('aria-pressed',String(wire===true))
}
$('silver').onclick=()=>setStyle(false)
$('wire').onclick=()=>setStyle(true)
panel(reset,setStyle,redraw)
$('splat').onclick=()=>setStyle('splat')
$('radiusGS').oninput=()=>{$('radiusValue').textContent=$('radiusGS').value+'%';redraw()}
$('radiusGS').ondblclick=()=>{$('radiusGS').value=100;$('radiusGS').oninput()}
setupLook(scene,()=>avatar,redraw)
groom=setupHair(redraw,reset)
createIcons({icons})
translate()
setStyle('blue')
window.addEventListener('keydown',e=>{if(e.target.tagName!=='INPUT'&&e.code==='KeyW'&&avatar.style&&!e.repeat)setStyle(wire===true?'blue':true)})
function setAvatar(next,name){
 redraw()
 compare("off")
 if(!next.style)displaySource('custom')
 $('exportRigged').hidden=!next.style
 $('gnmActions').hidden=!next.profile?.gnm
 groom.detach()
 scene.remove(avatar.root)
 avatar.root.traverse(o=>{o.geometry?.dispose();for(const m of [o.material].flat())if(m){for(const v of Object.values(m))if(v?.isTexture&&!avatar.style)v.dispose();m.dispose()}})
 custom=!next.style;avatar=next;scene.add(next.root);reset();tools.bind();setStyle(wire)
 $("ah").hidden=!next.headMotion

 $('name').textContent=name||'GNM v4'
 $('notice').textContent=!next.style?'已加载 · 表情取决于模型绑定':'支持 GLB / VRM / GNM identity.npz'
}

for(const [id,pane] of [['openShape','identity'],['openTexture','paint'],['openHair','look']]){
 $(id).onclick=()=>{document.querySelector('[data-pane="'+pane+'"]').click()
  if(id==='openShape'){$('sliders').parentElement.open=true;$('editwidth').scrollIntoView({block:'center'})}
 }
}
$('upload').onclick=()=>$('file').click()
$('file').onchange=async e=>{
 const file=e.target.files[0];if(!file)return
 e.target.value=''
 busy(true)
 $('notice').textContent='正在解析模型…'
 const link=$('avatarReport'),plain=$('plainAvatar').checked,report={plain}
 if(link.href)URL.revokeObjectURL(link.href)
 link.hidden=true
 try{
  const next=/\.npz$/i.test(file.name)
   ?{editable:await (await import('./gnm-link')).fromIdentity(file)}
   :await (await import('./avatar')).importAvatar(file,renderer,plain,report)
  if(next.editable){
   report.bound=true;report.editor='GNM HEAD'
   displaySource('saved')
   useShape(next.editable,file.name)
   $('headMode').click();$('solid').click();$('blue').click()
   $('notice').textContent='已进入 GNM 编辑模式 · 可捏脸、贴图和添加发型'
  }else setAvatar(next,file.name)
  report.stage='ready'
  if(!report.bound)$('notice').textContent='已加载 · 未检测到表情绑定，可跟随头部旋转'
  if(report.resourceError)$('notice').textContent='网格已加载，部分贴图无法读取'
 }catch(error){
  console.error('Avatar import',error)
  const reason=String(error.message||error).replace(/(?:blob:|data:|https?:)[^\s]*/gi,'[resource]').slice(0,200)
  report.reason=reason
  $('notice').textContent='导入失败 · '+reason
 }finally{
  link.href=URL.createObjectURL(new Blob([JSON.stringify(report,null,2)],{type:'application/json'}))
  link.hidden=false
  busy(false)
 }
}
$('pause').onclick=()=>{
 paused=!paused
 $('pause').innerHTML='<i data-lucide="'+(paused?'play':'pause')+'"></i>'
 createIcons({icons})
}
const video=document.querySelector('video'),ctx=$('mesh').getContext('2d')
let detector,stream,lastFrame=-1,canonical=[],target={},rawTarget={},neutralBaseline={},pose=new T.Quaternion(),q=pose.clone(),f={}
$('start').insertAdjacentHTML('afterend','<button id="calNeutral" hidden style="margin-top:6px;width:100%">校准自然表情（闭嘴睁眼）</button>')
$('calNeutral').onclick=()=>{
 neutralBaseline={...rawTarget}
 $('calNeutral').textContent='✓ 已校准自然表情（点击重新校准 / 双击清除）'
 $('calNeutral').classList.add('active')
 $('msg').textContent='已校准自然表情基准（双击按钮可清除校准）'
}
$('calNeutral').ondblclick=()=>{
 neutralBaseline={}
 $('calNeutral').textContent='校准自然表情（闭嘴睁眼）'
 $('calNeutral').classList.remove('active')
 $('msg').textContent='已清除自然表情校准'
}
fetch('./points.txt').then(r=>r.text()).then(s=>canonical=s.trim().split('\n').map(l=>new T.Vector3(...l.split(' ').map(Number)))).then(redraw)
let comparison=null
const overlay=$('overlay')
function alignPhoto(){
 if(!comparison)return
 const {width,height,shape}=comparison
 const j=152
 const photoPoint=k=>new T.Vector2(width/2+shape.observed[k*2],height/2-shape.observed[k*2+1])
 const screen=(y,z)=>{
  const pivot=rig.full?new T.Vector3(0,-61,-74):new T.Vector3()
  const v=new T.Vector3(0,y,z).sub(pivot).applyQuaternion(shape.rotation).add(pivot).multiplyScalar(.014)
  v.y+=rig.full?.5:-.22;v.project(camera)
  return new T.Vector2((v.x+1)*host.clientWidth/2,(1-v.y)*host.clientHeight/2)
 }
 const a=shape.indices?photoPoint(168):[33,133,362,263].reduce((v,k)=>v.add(photoPoint(k)),new T.Vector2()).multiplyScalar(.25)
 const b=photoPoint(j),c=shape.indices?screen(32,32):screen(32,19),d=screen(-89,21)
 const scale=c.distanceTo(d)/Math.max(1,a.distanceTo(b))
 const x=(c.x+d.x-scale*(a.x+b.x))/2,y=(c.y+d.y-scale*(a.y+b.y))/2
 Object.assign(overlay.style,{width:width*scale+'px',height:height*scale+'px',left:x+'px',top:y+'px',opacity:$('opacity').value/100})
}
function compare(mode){
 redraw()
 const side=mode==='side'
 comparison=mode==='off'?null:photos[Number($('which').value)]
 $('stage').classList.toggle('split',!!comparison&&side)
 $('original').hidden=!comparison||!side
 overlay.hidden=!comparison||side
 $('mix').hidden=overlay.hidden
 for(const id of ['side','over','off'])$(id).classList.toggle('active',id===mode)
 if(comparison){
  $('original').src=overlay.src=comparison.preview
  $('pause').disabled=true
 }else{
  $('original').removeAttribute('src');overlay.removeAttribute('src')
  $('pause').disabled=false
 }
 controls.enabled=!comparison
 resize();reset();camera.updateMatrixWorld()
 alignPhoto()
}
for(const id of ['off','side','over'])$(id).onclick=()=>compare(id)
$('opacity').oninput=alignPhoto
$('which').onchange=()=>compare($('stage').classList.contains('split')?'side':'over')
new ResizeObserver(()=>{if(comparison){reset();camera.updateMatrixWorld();alignPhoto()}}).observe(host)
function neutral(){
 target={};pose.identity();q.identity();f={}
 paused=false
 $('pause').innerHTML='<i data-lucide="pause"></i>'
 createIcons({icons})
 reset()
}
let trackedMatrix=null
const takes=recorder(renderer.domElement,redraw,()=>!!stream||$('demo').checked,neutral)
function idle(){
 neutral()
 takes.stop();takes.sync();trackedMatrix=null
 $('status').textContent=$('demo').checked?'模拟信号':'静态预览'
 $('tag').textContent=$('demo').checked?'DEMO':'IDLE'
 $('pause').hidden=!$('demo').checked
}
$('demo').onchange=idle
idle()

function stop(msg){
 takes.stop()
 redraw()
 stream?.getTracks().forEach(t=>t.stop());stream=null;video.srcObject=null
 $('demo').disabled=false;$('demo').checked=false;idle();compare('off')
 $('start').lastChild.textContent='开启摄像头'
 $('calNeutral').hidden=true
 neutralBaseline={}
 $('msg').textContent=msg||'仅使用视频，无需麦克风权限'
 lastFrame=-1;target={};pose.identity()
 if(source==='cameraMode'){
  samples=[]
  $('calibration').textContent=captured?'保留已采集的脸型，开启摄像头可继续跟随':'请开启摄像头后采集脸型'
  $('recalibrate').textContent='开启并重新采集'
 }
}
window.addEventListener('pagehide',()=>stop())
$('start').onclick=async()=>{
 if(stream)return stop()
 $('start').disabled=true
 $('msg').textContent='正在初始化面捕…'
 try{
  if(!navigator.mediaDevices)throw Error()
  detector??=await FaceLandmarker.createFromOptions(await visionFiles(FilesetResolver),{
   baseOptions:{modelAssetPath:'./face.dat'},runningMode:'VIDEO',numFaces:1,outputFaceBlendshapes:true,outputFacialTransformationMatrixes:true})
  stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:'user',width:{ideal:480},height:{ideal:360}},audio:false})
  stream.getVideoTracks()[0].onended=()=>stop('摄像头已断开')
  video.srcObject=stream;await video.play();redraw();takes.sync()
  $('demo').disabled=true;$('demo').checked=false;neutral();compare('off');$('pause').hidden=false
  if(source==='cameraMode'&&collecting)beginCapture()
  $('start').lastChild.textContent='关闭摄像头'
  $('calNeutral').hidden=false
  $('msg').textContent='请保持脸部在画面中央；若自然状态微张嘴或眯眼，点上方校准'
  $('tag').textContent='LIVE'
 }catch(e){console.error(e);stop(detector?'请检查摄像头、权限及 HTTPS 连接':'面捕初始化失败，请使用新版 Chrome 和 HTTPS 或 localhost')}
 finally{$('start').disabled=false}
}
function draw(points){
 ctx.clearRect(0,0,640,480)
 if(!$('points').checked||!points)return
 ctx.beginPath()
 for(const {start,end} of FaceLandmarker.FACE_LANDMARKS_TESSELATION){
  const a=points[start],b=points[end];ctx.moveTo(a.x*640,a.y*480);ctx.lineTo(b.x*640,b.y*480)
 }
 ctx.strokeStyle='#55e3cf65';ctx.stroke()
 ctx.fillStyle='#89ffec'
 for(const p of points)ctx.fillRect(p.x*640-1,p.y*480-1,2.5,2.5)
}
function sample(t){
 if(stream){
  if(video.readyState<2||lastFrame===video.currentTime)return
  lastFrame=video.currentTime
  const result=detector.detectForVideo(video,t)
  const face=result.faceLandmarks[0]
  trackedMatrix=face?result.facialTransformationMatrixes[0]?.data:null
  $('status').textContent=face?'追踪中':'寻找人脸'
  draw(face)
  target={};pose.identity()
  captureFrame(result)
  if(!face)return
  for(const c of result.faceBlendshapes[0].categories){
   rawTarget[c.categoryName]=c.score
   const b=c.categoryName==='mouthClose'?0:(neutralBaseline[c.categoryName]||0)
   target[c.categoryName]=b>0.01?Math.max(0,(c.score-b)/Math.max(0.2,1-b)):c.score
  }
  pose.setFromRotationMatrix(new T.Matrix4().fromArray(result.facialTransformationMatrixes[0].data)).normalize()
 }else{
  if(!$('demo').checked){
   if(canonical.length)draw(canonical.map(p=>({x:.5+p.x/29,y:.47-p.y/22})))
   return
  }
  const s=t/1000,sin=Math.sin,blink=Math.max(0,Math.cos(2.5*s))**52
  target={jawOpen:.14+.14*sin(s*4),mouthSmileLeft:.23+.19*sin(s*2),mouthSmileRight:.23+.19*sin(s*2),eyeBlinkLeft:blink,eyeBlinkRight:blink,browInnerUp:.35+.32*sin(s*3)}
  pose.setFromEuler(new T.Euler(.09*sin(s*2),.35*sin(s),.1*sin(s*1.5)))
  if(canonical.length)draw(canonical.map(v=>{const p=v.clone().applyQuaternion(pose);return{x:.5+p.x/29,y:.47-p.y/22}}))
 }
}
$('points').onchange=()=>draw()

function redraw(){
 if(!queued&&!document.hidden){queued=true;requestAnimationFrame(frame)}
}
controls.addEventListener('change',redraw)
new ResizeObserver(redraw).observe(host)
for(const event of ['click','input','change','keydown','visibilitychange'])document.addEventListener(event,redraw,true)
renderer.domElement.addEventListener('webglcontextrestored',redraw)

function frame(t){
 queued=false
 if(document.hidden)return
 const replay=takes.sample(t)
 const active=stream||$('demo').checked||!!replay
 if(!active){$('fps').textContent='静态';count=0;start=t}
 
 const dt=Math.min(.1,(t-prev)/1000);prev=t
 if(active && ++count && t-start>1000){$('fps').textContent=Math.round(count*1000/(t-start))+' FPS';start=t;count=0}
 const flip=$('mirror').checked?'scaleX(-1)':''
 host.style.transform=comparison?'':flip
 $('mesh').style.transform=video.style.transform=flip
 try{if(!replay)sample(t)}catch(e){console.error(e);stop('追踪中断，请重新开启')}
 if(!paused&&!replay){
  const alpha=1-Math.pow(Number($('smooth').value)/100,dt*30)
  for(const k of new Set([...Object.keys(f),...Object.keys(target),'eyeLookOutLeft','eyeLookInLeft',...Object.keys(channels),'mouthSmileRight'])){
   f[k]=T.MathUtils.lerp(f[k]||0,Math.min(1,(target[k]||0)*$('gain').value/100),alpha)
  }
  q.slerp(new T.Quaternion().slerp(pose,$('turn').value/100),alpha)
  for(const k in channels){
   const v=k==='mouthSmileLeft'?(f[k]+f.mouthSmileRight)/2:f[k]
   $(k).value=v;$(k).previousElementSibling.lastChild.textContent=Math.round(v*100)+'%'
  }
 }
 const showHair=groom.active&&(custom||(rig.full&&rig.view==="solid"))&&!!avatar.headMotion
 rig.fitGroom=!!showHair
 const weights=replay?.weights??(comparison?{}:f)
 const rotation=replay?.q??(comparison?comparison.shape.rotation:groom.testPose(q,dt))
 avatar.drive(weights,rotation,dt)
 const settling=groom.update(avatar,showHair,dt,camera)
 if(wire==='splat'&&avatar.surfaces){
  if(!splats){
   splats=createSplats(avatar.surfaces.filter(o=>o.visible),scene)
   $('splatsN').textContent=splats.total.toLocaleString()
  }
  splats.render(renderer,camera,Number($('radiusGS').value)*.0072)
 }else renderer.render(scene,camera)
 takes.capture(t,rotation,weights,stream?trackedMatrix:null,!!flip&&!comparison)
 if(active||settling)setTimeout(redraw,Math.max(0,33-(performance.now()-t)-7))
}
redraw()
loadBuiltInHead()
