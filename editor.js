import {tr} from './translate'
import {snapshotRig,restoreRig} from './panel'
import {alignmentPanel} from './alignment'
import {paint,bitmap,projectPhoto} from './paint'
const $=id=>document.getElementById(id)
const defaults={size:1024,skin:'#e6b39b',iris:'#785134',brow:'#543932',lip:'#bb5c60',blend:100}
const layers={skin:'皮肤',iris:'虹膜',brow:'眉毛',lip:'嘴唇'}
const controls={width:'脸宽',jaw:'下颌宽度',chin:'下巴长度',depth:'下巴前突',spacing:'眼距',level:'眼睛高度',size:'眼睛大小',slant:'眼尾倾斜',radius:'虹膜大小',nose:'鼻翼宽度',bridge:'鼻尖前突',nostrilWidth:'鼻孔宽度',nostrilHeight:'鼻孔开口大小',nostrilGap:'鼻孔间距',nostrilLift:'鼻孔上下位置',mouth:'嘴宽',fullness:'嘴唇厚度',mouthY:'嘴部高度'}
const help={skin:'方形正面 UV 贴图，普通照片请用上方提取',iris:'正方形虹膜图，瞳孔居中',brow:'单侧眉毛，眉头朝左，透明 PNG',lip:'正面嘴唇，透明 PNG'}
const report=msg=>$('feedback').textContent=msg
function store(mode,fn){
 return new Promise((resolve,reject)=>{
  const open=indexedDB.open('mimic-face-1',1)
  open.onupgradeneeded=()=>open.result.createObjectStore('faces',{keyPath:'name'})
  open.onerror=()=>reject(open.error)
  open.onsuccess=()=>{
   const db=open.result,tx=db.transaction('faces',mode)
   const req=fn(tx.objectStore('faces'))
   tx.oncomplete=()=>{db.close();resolve(req.result)}
   tx.onabort=()=>{db.close();reject(tx.error)}
  }
 })
}
export function editor(current,select,restore,photo,redraw){
 let extractedFrom=null
 let params={},colors={...defaults},urls={},images={},maps=null
 function align(){
  current().align?.(colors.alignment||{},!!images.skin,images)
 }
 let repaint
 const syncPanel=alignmentPanel(()=>colors,()=>images,key=>{
  if(['opacity','feather','reset'].includes(key)){
   clearTimeout(repaint)
   repaint=setTimeout(refresh,90)
   return
  }
  select('skin',true);align();redraw()
 })
 function refresh(){
  clearTimeout(repaint)
  $('mapSize').value=colors.size||1024
  syncPanel()
  align()
  maps?.forEach(tex=>tex.dispose())
  maps=null
  select('skin',true)
  for(const key in layers){
   $('color'+key).value=colors[key]
   $('remove'+key).disabled=!urls[key]
   $('pick'+key).textContent=urls[key]?'更换':'上传'
  }
  $('blend').value=colors.blend
  $('blend').previousElementSibling.lastChild.textContent=colors.blend+'%'
  redraw()
 }
 async function setImage(key,url,projected=false){
  images[key]=await bitmap(url)
  if(key==="skin"){extractedFrom=null;colors.projected=projected;colors.eyesCleaned=projected;delete colors.alignment}
  urls[key]=url;refresh()
 }
 $('mapSize').onchange=()=>{
  colors.size=Number($('mapSize').value)
  refresh()
  if(images.skin&&images.skin.width<colors.size)report('请重新提取或上传高清贴图以增加细节')
  else report('皮肤贴图 · '+colors.size+' × '+colors.size)
 }
 $('template').onclick=()=>{
  const link=document.createElement('a')
  const pair=paint(colors,{})
  link.href=pair[0].image.toDataURL();link.download='Mimic-UV.png';link.click()
  pair.forEach(texture=>texture.dispose())
 }
 $('skinPhoto').onclick=()=>$('skinPhotoFile').click()
 $('skinPhotoFile').onchange=async e=>{
  const file=e.target.files[0];e.target.value=''
  if(!file)return
  const target=current(),status=$('skinStatus')
  $('skinPhoto').disabled=true
  status.textContent='正在提取面部贴图…'
  let detector
  try{
   const {extract,createPhotoDetector}=await import('./reference')
   detector=await createPhotoDetector()
   const p=await extract(file,detector,false,Math.max(2048,colors.size))
   if(Math.abs(p.shape.yaw)>.45)throw Error('请使用正面照片')
   const image=await projectPhoto(p,colors.size)
   if(current()!==target)throw Error('角色已更换，请重新选择照片')
   await setImage('skin',image,true)
   status.textContent='已应用贴图 · 脸型保持不变'
  }catch(err){status.textContent=err.message||'提取失败，请更换照片'}
  finally{detector?.close();$('skinPhoto').disabled=false}
 }
 $('fromPhoto').onclick=async()=>{
  const p=photo()
  if(!p||Math.abs(p.shape.yaw)>.45)return report('请先在参考图中添加一张正面照')
  try{
   const image=await projectPhoto(p,colors.size)
   if(images.brow||images.lip){
    if(!confirm(tr('使用照片中的眉毛和嘴唇并清除当前独立眉唇贴图？取消将保留当前材质。')))return
    for(const k of ['brow','lip']){delete images[k];delete urls[k]}
   }
   await setImage('skin',image,true)
   extractedFrom=p.thumbnail
   report('已应用参考贴图，可调整皮肤贴图强度')
  }catch{report('提取失败，请更换照片')}
 }
 for(const [key,label] of Object.entries(layers)){
  $('layers').insertAdjacentHTML('beforeend','<div class="row">'+label+'<input type="color" aria-label="'+label+'颜色" id="color'+key+'"><button id="pick'+key+'">上传</button><button disabled id="remove'+key+'">移除</button></div><p>'+help[key]+'</p>')
  const color=$('color'+key)
  color.value=colors[key]
  color.onchange=()=>{colors[key]=color.value;refresh()}
  $('remove'+key).onclick=()=>{if(key==='skin')extractedFrom=null;delete urls[key];delete images[key];refresh()}
  $('pick'+key).onclick=()=>{
   const input=document.createElement('input')
   input.type='file';input.accept='image/png,image/jpeg,image/webp'
   input.onchange=async()=>{
    const file=input.files[0]
    if(!file)return
    if(file.size>20*1024*1024)return report('图片不能超过 20 MB')
    try{
     const img=await createImageBitmap(file),canvas=document.createElement('canvas')
     const f=Math.min(1,(key==='skin'?(colors.size||1024):512)/Math.max(img.width,img.height))
     canvas.width=Math.max(1,img.width*f);canvas.height=Math.max(1,img.height*f)
     canvas.getContext('2d').drawImage(img,0,0,canvas.width,canvas.height)
     img.close()
     await setImage(key,canvas.toDataURL())
    }catch{report('图片无法读取')}
   }
   input.click()
  }
 }
 $('blend').oninput=()=>{$('blend').previousElementSibling.lastChild.textContent=$('blend').value+'%'}
 $('blend').onchange=()=>{colors.blend=Number($('blend').value);refresh()}
 $('resetPaint').onclick=()=>{extractedFrom=null;colors={...defaults};images={};urls={};refresh()}
 function sync(){
  for(const k in controls){
   const input=$('edit'+k)
   input.value=params[k]||0
   input.previousElementSibling.lastChild.textContent=input.value
  }
  current().edit?.(params);redraw()
 }
 for(const [k,label] of Object.entries(controls)){
  $('sliders').insertAdjacentHTML('beforeend','<label for="edit'+k+'">'+label+'<output>0</output></label><input id="edit'+k+'" type="range" min="-100" max="100" value="0">')
  const el=$('edit'+k)
  el.oninput=()=>{params[k]=Number(el.value);sync()}
  el.ondblclick=()=>{params[k]=0;sync()}
 }
 $('resetShape').onclick=()=>{params={};sync()}
 async function list(){
  const keys=await store('readonly',s=>s.getAllKeys())
  $('list').replaceChildren()
  for(const key of keys){
   const row=document.createElement('div'),load=document.createElement('button'),remove=document.createElement('button')
   row.className='row';load.textContent=key;remove.textContent='删除'
   row.append(load,remove);$('list').append(row)
   load.onclick=async()=>{
    try{
     const data=await store('readonly',s=>s.get(key))
     const decoded={}
     for(const [k,url] of Object.entries(data.urls))decoded[k]=await bitmap(url)
     extractedFrom=null;params=data.params;colors={...defaults,...data.colors};urls=data.urls;images=decoded
     $('radiusGS').value=data.radiusGS||100;$('radiusGS').oninput()
     restoreRig(data.rig);restore(data.face,key)
     sync();refresh();select(data.mode??false);redraw()
     $('presetName').value=key;report('已载入 '+key)
    }catch{report('无法读取预设')}
   }
   remove.onclick=async()=>{
    if(!confirm(tr('删除本机预设「'+key+'」？')))return
    await store('readwrite',s=>s.delete(key));await list();report('已删除预设')
   }
  }
 }
 $('savePreset').onclick=async()=>{
  const name=$('presetName').value.trim()
  if(!name)return report('请先输入预设名称')
  const data={name,rig:snapshotRig(),face:current().snapshot(),params,colors,urls,radiusGS:$('radiusGS').value,mode:$('blue').classList.contains('active')?'blue':$('splat').ariaPressed==='true'?'splat':$('skinMode').ariaPressed==='true'?'skin':$('wire').ariaPressed==='true'}
  try{
   if(await store('readonly',s=>s.count(name))&&!confirm(tr('覆盖已有预设「'+name+'」？')))return
   await store('readwrite',s=>s.put(data));await list();report('已保存到本机 · '+name)
  }catch{report('无法保存，请检查浏览器存储权限和剩余空间')}
 }
 list().catch(()=>report('当前浏览器无法读取本地预设'))
 return {
  clearRemoved(next){
   if(extractedFrom&&!next.some(p=>p.thumbnail===extractedFrom)){
    extractedFrom=null;delete images.skin;delete urls.skin;refresh()
   }
  },
  maps:()=>maps??=paint(colors,images),
  bind(){
   $('studio').hidden=!current().edit
   $('savePreset').disabled=!current().edit
   sync();align()
  }
 }
}
