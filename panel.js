import {snapshotLook,restoreLook} from './look'
import {rig} from './head'
const $=id=>document.getElementById(id)
const fields=[]
export function panel(reset,setStyle,redraw){
 const source=document.querySelector('.source'),settings=document.querySelector('.settings'),stage=$('stage')
 const header=document.querySelector('header')
 header.querySelector('span').textContent='GNM Head'
 header.querySelector('small').remove()
 $('help').insertAdjacentHTML('beforebegin',`<div class="seg" id="scope"><button class="active" id="headMode">全头</button><button id="faceMode">面具</button></div>
 <nav><button data-pane="capture"><i data-lucide="video"></i>面捕</button><button data-pane="model"><i data-lucide="user-round"></i>参考图</button><button data-pane="paint"><i data-lucide="sliders-horizontal"></i>贴图与预设</button><button data-pane="look">发型·灯光·导出</button></nav>
 <button id="lang">EN</button>`)
 document.querySelector('main').append(stage)
 stage.insertAdjacentHTML('afterend',`<aside><div id="tabs"><button data-pane="identity">形态<small>10</small></button><button data-pane="expression">表情<small>21</small></button><button data-pane="pose">姿态<small>10</small></button></div>
 <div id="panes"><div id="identity"></div><div id="expression"></div><div id="pose"></div><div id="capture"></div><div id="model"></div><div id="paint"></div><div id="look"></div></div>
 <div id="tip">双击滑杆恢复默认值</div></aside>`)
 $('capture').append(source)
 while($('feedback').nextElementSibling)source.append($('feedback').nextElementSibling)
 $('model').append(settings)
 $('identity').append($('sliders').parentElement)
 $('paint').append($('studio'),$('saves'),$('feedback'))
 $('materials').open=true
 stage.insertAdjacentHTML('afterbegin',`<div id="bars"><div id="render" class="seg"><button id="blue" class="active">拓扑</button></div><div id="views" class="seg"><button id="solid" class="active">实体</button><button id="xray">透视</button><button id="cut">剖切</button></div></div>`)
 $('render').append($('wire'),$('silver'),$('skinMode'))
 $('render').insertAdjacentHTML('beforeend','<button id="splat" aria-pressed="false">高斯</button>')
 $('modes').remove()
 document.querySelector('footer').prepend($('reset'))
 $('reset').textContent='重置视角'
 $('reset').insertAdjacentHTML('afterend','<button id="resetRig">重置全部</button>')
 document.querySelector('footer').append($('full'))
 $('full').insertAdjacentHTML('beforebegin','<button id="clean" title="按 Esc 或双击画面退出">纯净输出</button>')
 function clean(active){
  if(active&&(!$('overlay').hidden||!$('original').hidden))$('off').click()
  document.body.classList.toggle('clean',active)
  redraw()
 }
 $('clean').onclick=()=>clean(true)
 window.addEventListener('keydown',e=>{
  if(e.key==='Escape'&&document.body.classList.contains('clean'))clean(false)
 })
 stage.addEventListener('dblclick',()=>{if(document.body.classList.contains('clean'))clean(false)})
 const tabs=document.querySelectorAll('[data-pane]')
 function open(id){
  for(const el of $('panes').children)el.hidden=el.id!==id
  for(const b of tabs)b.classList.toggle('active',b.dataset.pane===id)
  $('panes').scrollTop=0
  $('tip').textContent=({capture:'摄像头仅在本机处理',model:'支持 1–5 张同一人的照片',paint:'预设保存在当前浏览器',look:'灯光随预设保存'})[id]||'双击滑杆恢复默认值'
 }
 tabs.forEach(el=>el.onclick=()=>open(el.dataset.pane))
 open('pose')
 for(const id of ['headMode','faceMode'])$(id).onclick=()=>{
  rig.full=id==='headMode'
  $('headMode').classList.toggle('active',rig.full);$('faceMode').classList.toggle('active',!rig.full)
  setStyle();reset();redraw();$('opacity').oninput()
 }
 for(const el of $('views').children)el.onclick=()=>{
  rig.view=el.id
  for(const b of $('views').children)b.classList.toggle('active',b===el)
  setStyle()
 }
 $('blue').onclick=()=>setStyle('blue')
 function group(tab,title,badge,items){
  const box=document.createElement('div')
  box.className='block'
  box.innerHTML='<h4>'+title+'<small>'+badge+'</small></h4>'
  $(tab).append(box)
  for(const [label,key,min,max,step] of items){
   const l=document.createElement('label')
   l.innerHTML='<span>'+label+'</span><input type="range" min="'+min+'" max="'+max+'" step="'+step+'" value="0"><output></output>'
   const el=l.querySelector('input')
   const field={el,tab,key,update(value){
    el.value=value
    rig[tab==='identity'?'pc':tab==='expression'?'expr':'pose'][key]=Number(el.value)
    l.lastChild.textContent=Number(el.value).toFixed(tab==='pose'?1:2)+(tab==='pose'?'°':'')
   }}
   el.id=tab+'-'+key;fields.push(field)
   el.oninput=()=>{
    field.update(el.value)
    if(tab==='pose'&&key>=6&&$('couple').checked)fields.find(f=>f.tab===tab&&f.key===(key<8?key+2:key-2)).update(el.value)
   }
   el.ondblclick=()=>{el.value=0;el.oninput();redraw()}
   field.update(0);box.append(l)
  }
  return box
 }
 for(const [tab,text,button] of [['pose','调整颈部、头部和双眼的旋转角度','重置姿态'],['identity','GNM 头部形态主成分','重置形态'],['expression','手动调节表情和舌形','重置表情']]){
  $(tab).insertAdjacentHTML('afterbegin','<div class="intro"><span>'+text+'</span><button>'+button+'</button></div>')
  $(tab).querySelector('button').onclick=()=>fields.filter(f=>f.tab===tab).forEach(f=>f.update(0))
 }
 group('identity','头部形态','10 PC',rig.pc.map((_,i)=>['头部 PC '+(i+1),i,-3,3,.05]))
 $('identity').append($('sliders').parentElement)
 for(const [title,start,max] of [['颈部关节',0,[25,35,20]],['头部关节',3,[30,45,30]]])
  group('pose',title,'3 DOF',['俯仰','左右转动','侧倾'].map((name,i)=>[name,start+i,-max[i],max[i],.5]))
 const gaze=group('pose','视线','2 × 2 DOF',['左眼俯仰','左眼水平','右眼俯仰','右眼水平'].map((s,i)=>[s,6+i,-25,25,.5]))
 gaze.firstChild.insertAdjacentHTML('beforeend','<label><input id="couple" type="checkbox" checked>双眼联动</label>')
 $('couple').onchange=()=>{if($('couple').checked)for(const i of [6,7])$('pose-'+i).oninput()}
 const expressions=(labels,keys)=>keys.split(' ').map((k,i)=>[labels.split(' ')[i],k,0,1,.01])
 group('expression','口部','6',expressions('张嘴 嘟嘴 圆唇 抿唇 左侧微笑 右侧微笑','jawOpen mouthPucker mouthFunnel mouthClose mouthSmileLeft mouthSmileRight'))
 const tongue=group('expression','舌头','5 PC',['舌头均值','伸舌','舌形 PC 2','舌形 PC 3','舌形 PC 4'].map((s,i)=>[s,'tongue'+i,i?-3:-.5,i?3:1.5,.05]))
 tongue.firstChild.insertAdjacentHTML('beforeend','<button id="stick">试试伸舌</button>')
 $('stick').onclick=()=>{
  for(const f of fields)if(f.tab==='expression')f.update(({jawOpen:.74,tongue0:1,tongue1:2.75})[f.key]||0)
 }
 group('expression','眼部与眉毛','10',[...expressions('左眼眨眼 右眼眨眼 左眼睁大 右眼睁大 抬眉 左眉下压 右眉下压 左眼眯起 右眼眯起','eyeBlinkLeft eyeBlinkRight eyeWideLeft eyeWideRight browInnerUp browDownLeft browDownRight eyeSquintLeft eyeSquintRight'),['瞳孔大小','pupil',-1,1,.01]])
 $('resetRig').onclick=()=>{
  restoreLook();fields.forEach(f=>f.update(0));$('resetShape').click();$('defaults').click()
  $('couple').checked=true;$('solid').click();$('blue').click();reset()
 }
}
export function snapshotRig(){return {look:snapshotLook(),pc:rig.pc,pose:rig.pose,expr:rig.expr,full:rig.full,blue:rig.blue,couple:$('couple').checked}}
export function restoreRig(state={}){
 restoreLook(state.look)
 for(const f of fields)f.update(state[f.tab==='identity'?'pc':f.tab==='expression'?'expr':'pose']?.[f.key]||0)
 $('couple').checked=state.couple??true
 $(state.full?'headMode':'faceMode').click()
}
