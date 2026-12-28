import * as T from 'three'
const $=id=>document.getElementById(id)
const round=x=>Math.round(x*1e5)/1e5
const valid=(a,n)=>Array.isArray(a)&&a.length===n&&a.every(Number.isFinite)
export function recorder(canvas,redraw,live,reset){
 $('msg').insertAdjacentHTML('afterend',`<div id="recBox" class="block">
 <h4>录制与回放 <output id="recClock">00:00</output></h4>
 <div class="recOptions"><label><input id="recVideo" type="checkbox" checked>角色视频</label><label><input id="recData" type="checkbox" checked>3D 动作</label></div>
 <button id="recToggle" disabled>开始录制</button>
 <p id="recNote" role="status">开启摄像头或模拟动画后可录制。视频不含原始画面和声音。</p>
 <div class="recOptions"><a id="getVideo" hidden>下载视频</a><a id="getMotion" hidden>下载动作</a></div>
 <div class="recOptions"><button id="loadTake">导入动作</button><input type="file" accept=".json" id="takeFile" hidden><button disabled id="playTake">回放动作</button></div></div>`)
 let recording=null,clip=null,playing=null,finishing=false
 const note=$('recNote'),toggle=$('recToggle'),play=$('playTake')
 if(!window.MediaRecorder||!canvas.captureStream){$('recVideo').checked=false;$('recVideo').disabled=true}
 function sync(){
  toggle.disabled=!!playing||finishing||(!recording&&(!live()||!($('recVideo').checked||$('recData').checked)))
  toggle.textContent=recording?'停止录制':'开始录制'
  toggle.classList.toggle('running',!!recording)
  for(const id of ['recVideo','recData','loadTake'])$(id).disabled=!!recording||finishing||!!playing||(id==='recVideo'&&(!window.MediaRecorder||!canvas.captureStream))
  play.disabled=!clip||!!recording||finishing
  play.textContent=playing?'停止回放':'回放动作'
 }
 $('recVideo').onchange=$('recData').onchange=sync
 function timer(ms){
  const seconds=Math.floor(ms/1000)
  $('recClock').textContent=[Math.floor(seconds/60),seconds%60].map(n=>String(n).padStart(2,'0')).join(':')
 }
 function link(id,blob,name){
  const a=$(id)
  if(a.href)URL.revokeObjectURL(a.href)
  a.href=URL.createObjectURL(blob);a.download=name;a.hidden=false
 }
 function videoRecorder(take){
  const c=document.createElement('canvas')
  const scale=Math.min(1,1920/Math.max(canvas.width,canvas.height))
  c.width=Math.max(2,Math.round(canvas.width*scale/2)*2);c.height=Math.max(2,Math.round(canvas.height*scale/2)*2)
  take.ctx=c.getContext('2d',{alpha:false})
  const type=['video/webm;codecs=vp9','video/webm;codecs=vp8','video/mp4'].find(t=>MediaRecorder.isTypeSupported(t))
  take.stream=c.captureStream(30)
  const writer=take.writer=new MediaRecorder(take.stream,{...(type?{mimeType:type}:{}),videoBitsPerSecond:8000000})
  const chunks=[]
  writer.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)}
  writer.onerror=()=>{take.failed=true;stop()}
  writer.onstop=()=>{
   take.stream.getTracks().forEach(t=>t.stop())
   const mime=writer.mimeType||type||'video/webm'
   if(chunks.length)link('getVideo',new Blob(chunks,{type:mime}),take.name+(mime.includes('mp4')?'.mp4':'.webm'))
   finishing=false
   note.textContent=take.failed||!chunks.length?'视频录制失败，请尝试仅录制动作':'录制完成，请下载保存'
   sync()
  }
  writer.start(1000)
 }
 function stop(){
  if(!recording)return
  const t=recording;recording=null
  if(t.frames?.length){
   clip={format:'MimicMotion/1',durationMs:Math.round(performance.now()-t.start),rotation:'quaternion XYZW',matrix:'MediaPipe face transform, column-major',frames:t.frames}
   link('getMotion',new Blob([JSON.stringify(clip)],{type:'application/json'}),t.name+'.json')
  }
  note.textContent=t.frames?.length?'录制完成，请下载保存':'未捕获到帧'
  if(t.writer){finishing=true;note.textContent='正在保存视频…';if(t.writer.state!=='inactive')t.writer.stop()}
  sync()
 }
 toggle.onclick=()=>{
  if(recording)return stop()
  if(!live())return
  const t={start:performance.now(),name:'Mimic-'+Date.now(),frames:$('recData').checked?[]:null}
  try{
   if($('recVideo').checked)videoRecorder(t)
   if(t.writer)$('getVideo').hidden=true
   if(t.frames)$('getMotion').hidden=true
   recording=t;note.textContent='录制中，请保持标签页可见'
   timer(0);sync();redraw()
  }catch(e){t.stream?.getTracks().forEach(track=>track.stop());note.textContent='视频录制失败，请尝试仅录制动作'}
 }
 function capture(time,rotation,weights,matrix,mirror){
  const t=recording
  if(!t)return
  const ms=Math.max(0,Math.round(time-t.start))
  timer(ms)
  if(t.frames)t.frames.push({ms,q:rotation.toArray().map(round),weights:Object.fromEntries(Object.entries(weights).map(([k,v])=>[k,round(v)])),matrix:matrix?Array.from(matrix,round):null})
  if(t.ctx){
   const ctx=t.ctx,w=ctx.canvas.width,h=ctx.canvas.height
   ctx.fillStyle='#eaf1fa';ctx.fillRect(0,0,w,h)
   const scale=Math.min(w/canvas.width,h/canvas.height),dw=canvas.width*scale,dh=canvas.height*scale
   ctx.save();ctx.translate(w/2,h/2);if(mirror)ctx.scale(-1,1)
   const draw=img=>ctx.drawImage(img,-dw/2,-dh/2,dw,dh)
   draw(canvas)
   const hair=$('fiberCanvas')
   if(hair&&!hair.hidden)draw(hair)
   ctx.restore()
  }
 }
 function endPlay(){
  playing=null;reset();sync();redraw()
 }
 play.onclick=()=>{
  if(playing)return endPlay()
  playing={start:performance.now(),index:0};sync();redraw()
 }
 $('loadTake').onclick=()=>$('takeFile').click()
 $('takeFile').onchange=async e=>{
  const file=e.target.files[0];e.target.value=''
  if(!file)return
  try{
   if(file.size>128*1024*1024)throw Error()
   const data=JSON.parse(await file.text())
   if(data.format!=='MimicMotion/1'||!Array.isArray(data.frames)||!data.frames.length)throw Error()
   let prev=0
   for(const f of data.frames){
    if(!Number.isFinite(f.ms)||f.ms<prev||!valid(f.q,4)||Math.abs(Math.hypot(...f.q)-1)>.01||!f.weights||typeof f.weights!=='object')throw Error()
    for(const [k,v] of Object.entries(f.weights))if(!/^[a-zA-Z_][a-zA-Z0-9_]{0,60}$/.test(k)||k in Object.prototype||!Number.isFinite(v)||Math.abs(v)>10)throw Error()
    prev=f.ms
   }
   clip=data;timer(prev);note.textContent='动作已载入';sync()
  }catch{note.textContent='请选择有效的 Mimic 动作 JSON'}
 }
 const q=new T.Quaternion(),tmp=q.clone()
 function sample(time){
  if(!playing)return null
  const ms=Math.max(0,time-playing.start),frames=clip.frames
  if(ms>frames.at(-1).ms+100){endPlay();return null}
  timer(ms)
  while(playing.index+1<frames.length&&frames[playing.index+1].ms<=ms)playing.index++
  const a=frames[playing.index],b=frames[playing.index+1]||a
  const alpha=T.MathUtils.clamp((ms-a.ms)/Math.max(1,b.ms-a.ms),0,1)
  q.fromArray(a.q).slerp(tmp.fromArray(b.q),alpha)
  const weights={}
  for(const k of new Set([...Object.keys(a.weights),...Object.keys(b.weights)]))weights[k]=T.MathUtils.lerp(a.weights[k]||0,b.weights[k]||0,alpha)
  return {q,weights}
 }
 document.addEventListener('visibilitychange',()=>{if(document.hidden)stop()})
 sync()
 return {sync,stop,capture,sample,get playing(){return !!playing}}
}
