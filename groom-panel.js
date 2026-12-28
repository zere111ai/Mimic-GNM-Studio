// AnyHair Web HEAD_STYLES defaults. Radius values are in millimetres.
const styles=[
 [.108,.028,.50,0,.50,.50,1,.25],
 [.055,.012,.60,.12,.58,.56,1.06,.35],
 [.060,.013,.68,.38,.68,.68,1.12,.55]
]
const $=id=>document.getElementById(id)
const presets=[[20000,24],[42000,28],[64000,32]]
const fields=['taper','wave','shadow','contrast','saturation','variation']
const labels=['发梢收细','毛躁与波浪','发根阴影','颜色对比','饱和度','发束变化']
const maxThreads=Math.min(8,Math.max(1,navigator.hardwareConcurrency||2))
const auto=Math.min(3,Math.max(1,maxThreads-1))
function slider(key,label,min,max,step,value){
 return '<label><span>'+label+'</span><output></output><input type="range" id="'+key+'" min="'+min+'" max="'+max+'" step="'+step+'" value="'+value+'"></label>'
}
function list(key,label,items){
 return '<label><span>'+label+'</span><select id="'+key+'">'+items.map(([v,name])=>'<option value="'+v+'">'+name+'</option>').join('')+'</select></label>'
}
export function groomPanel(refresh,generate){
 const root=$('groomPanel')
 root.innerHTML=`<div class="gCard">
 <h5>头发风格</h5>
 ${list('gStyle','',[[0,'风格化 / 默认'],[1,'写实细发'],[2,'蓬松凌乱']])}
 <h5>外观 · 实时调整</h5>
 <div class="gGrid">${fields.map((key,i)=>slider(key,labels[i],0,i===4?2:1,.01,styles[0][i+2])).join('')}</div></div>
 <fieldset class="gCard" id="gSettings"><h5>WASM C++20 Solver</h5>
 <div class="choices" id="gBudget"><button>Light 20k</button><button>Standard 42k</button><button>Hero 64k</button></div>
 <div class="gGrid">
 ${slider('ahCount','发丝数',3000,64000,100,20000)}
 ${slider('gPoints','每根点数',8,32,1,24)}
 ${list('ahFront','正面方向',[[0,'自动'],[4,'+Z'],[3,'−Z'],[1,'+X'],[2,'−X']])}
 ${list('gPart','分缝',[[0,'自动'],[1,'中分'],[2,'左分'],[3,'右分'],[4,'发旋']])}
 ${list('gFlow','流向网格',[[2,'标准 (10 mm)'],[0,'自动'],[1,'粗略'],[3,'精细']])}
 ${list('gThreads','CPU 线程',[[auto,'自动 ('+auto+'T)'],...Array.from({length:maxThreads},(_,i)=>[i+1,(i+1)+'T'])])}
 </div>${slider('gLoft','蓬松度',.3,2,.01,1)}
 <p id="gWarn" hidden>高密度会增加内存占用和导出体积。</p></fieldset>
 <button id="gGenerate" disabled>Generate Groom · 生成发丝</button>`
 const val=k=>Number($(k).value)
 function sync(){
  for(const input of root.querySelectorAll('input')){
   input.previousElementSibling.textContent=input.step==='1'||input.step==='100'?Number(input.value).toLocaleString('en-US'):Number(input.value).toFixed(2)
  }
  presets.forEach(([n,p],i)=>$('gBudget').children[i].setAttribute('aria-pressed',String(val('ahCount')===n&&val('gPoints')===p)))
  $('gWarn').hidden=val('ahCount')*val('gPoints')<1000000
 }
 const live=()=>Object.fromEntries(fields.map(key=>[key,val(key)]))
 for(const key of fields)$(key).oninput=()=>refresh(live())
 $('gStyle').onchange=()=>{
  fields.forEach((key,i)=>$(key).value=styles[val('gStyle')][i+2])
  sync();refresh(live())
 }
 root.oninput=sync
 presets.forEach(([n,p],i)=>$('gBudget').children[i].onclick=()=>{
  $('ahCount').value=n;$('gPoints').value=p;sync()
 })
 $('gGenerate').onclick=generate
 sync()
 return {live,settings(){
  const [rootRadius,tipRadius]=styles[val('gStyle')]
  return {count:val('ahCount'),samples:val('gPoints'),front:val('ahFront'),part:val('gPart'),flow:val('gFlow'),
   threads:val('gThreads'),loft:val('gLoft'),rootRadius,tipRadius}
 }}
}
