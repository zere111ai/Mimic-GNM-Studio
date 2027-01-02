import files from './full-models.json'
import {preset} from './groom-library'
const $=id=>document.getElementById(id)
const local=new Map()
async function cache(method,...args){
 const db=await new Promise((resolve,reject)=>{
  const req=indexedDB.open('mimic-hair-v1',1)
  req.onupgradeneeded=()=>req.result.createObjectStore('models')
  req.onsuccess=()=>resolve(req.result)
  req.onerror=()=>reject(req.error)
 })
 try{return await new Promise((resolve,reject)=>{
  const tx=db.transaction('models',method.startsWith('get')?'readonly':'readwrite')
  const r=tx.objectStore('models')[method](...args)
  tx.oncomplete=()=>resolve(r.result)
  tx.onabort=()=>reject(tx.error)
 })}finally{db.close()}
}
async function verify(id,bytes){
 const [,size,sha]=files[id]
 if(bytes.byteLength!==size)throw Error('文件大小与官方版本不符')
 const hash=await crypto.subtle.digest('SHA-256',bytes)
 if(Array.from(new Uint8Array(hash),x=>x.toString(16).padStart(2,'0')).join('')!==sha)throw Error('模型内容校验失败')
}
export function fullLibrary(run){
 const grid=$('ahGallery'),known=new Set()
 let chosen
 grid.insertAdjacentHTML('afterend',`<div id="qualityLegend"><span>简化版</span><span>完整版</span></div>
 <div class="choices" id="qualityActions"><button id="loadHD">上传完整版</button><input id="fullFile" type="file" accept=".glb" hidden><button id="getHD" hidden disabled>下载当前原版</button><button id="dropHD" hidden>移除缓存</button></div>
 <p id="fullName"></p>`)
 function mark(id,hd){
  const button=grid.querySelector('[data-id="'+id+'"]')
  if(!button)return
  if(hd)known.add(id);else known.delete(id)
  button.classList.toggle('hd',hd)
  button.title=files[id][0]
  button.setAttribute('aria-label',files[id][0]+' · '+(hd?'HD':'Lite'))
  if(chosen===id)select(id)
 }
 function select(id){
  chosen=id
  $('getHD').disabled=!id||known.has(id)
  $('dropHD').hidden=!known.has(id)
  $('getHD').hidden=known.has(id)
  $('fullName').textContent=id?files[id][0]+' · '+(files[id][1]/1e6).toFixed(1)+' MB':''
 }
 for(const id in files)mark(id,false)
 cache('getAllKeys').then(ids=>{for(const id of ids)mark(id,true)}).catch(()=>{})
 // Auto-detect bundled offline HD hair pack (present in Full HD release, absent in Toy Lite release)
 fetch('./anyhair/full/manifest.json').then(r=>r.ok?r.json():null).then(list=>{
  if(Array.isArray(list))for(const id of list)mark(id,true)
 }).catch(()=>{})
 $('loadHD').onclick=()=>$('fullFile').click()
 $('fullFile').onchange=e=>{
  const file=e.target.files[0];e.target.value=''
  if(!file)return
  const id=Object.keys(files).find(k=>files[k][0]===file.name)
  if(!id){$('ahNote').textContent='请选择原始文件名对应的官方 GLB';return}
  run('upload',id,file)
 }
 $('getHD').onclick=()=>{if(chosen)run('download',chosen)}
 $('dropHD').onclick=()=>{if(chosen)run('remove',chosen)}
 return {select,lookup:name=>Object.keys(files).find(k=>files[k][0]===name),async read(mode,id,file,signal){
  if(mode==='remove'){
   local.delete(id)
   await cache('delete',id).catch(()=>{})
   mark(id,false)
   return null
  }
  if(mode==='preview'&&!known.has(id))return null
  const [name,size]=files[id]
  let bytes
  if(file){
   if(file.size!==size)throw Error('文件大小与官方版本不符')
   bytes=await file.arrayBuffer()
  }else if(mode==='download'){
   throw Error('在线版不支持拉取站外高清包，请使用内置 27 款发型或下载完整高清版')
  }else{
   bytes=local.get(id)||await cache('get',id)
   if(!bytes){
    const localRes=await fetch('./anyhair/full/'+name,{signal}).catch(()=>null)
    if(localRes?.ok)bytes=await localRes.arrayBuffer()
   }
  }
  if(!bytes){mark(id,false);return null}
  await verify(id,bytes)
  signal.throwIfAborted()
  const {loadMeshFromArrayBuffer}=await import('./upstream/meshLoader.ts')
  const original=await loadMeshFromArrayBuffer(bytes,name,false)
  signal.throwIfAborted()
  // Sample GLBs face +X. Rotate solver Z-up coordinates to face -Y.
  for(const a of [original.positions,original.normals])if(a)for(let i=0;i<a.length;i+=3){
   const x=a[i];a[i]=a[i+1];a[i+1]=-x
  }
  let temporary=local.has(id)
  if(mode!=='preview'){
   try{await cache('put',bytes,id);local.delete(id);temporary=false}
   catch{for(const key of local.keys())mark(key,false);local.clear();local.set(id,bytes);temporary=true}
  }
  mark(id,true)
  if(grid.querySelector('[data-id="'+id+'"]').hidden)$('ahFilters').firstElementChild.click()
  return {...preset(id),points:original.positions,faces:original.indices,original,temporary}
 }}
}
