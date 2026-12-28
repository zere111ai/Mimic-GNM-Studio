import * as T from 'three'
const $=id=>document.getElementById(id)
export function finishPanel(current,redraw){
 const root=document.createElement('div')
 root.id='gFinish';root.hidden=true
 $('ahFit').before(root)
 const sliders=[
  ['children','发丝倍数',1,3,2,1],['density','密度',.1,1,1],
  ['thickness','发丝粗细',.3,2,1],['clump','聚束',0,1,.35],['strays','碎发',0,1,.25],
  ['gloss','发丝光泽',0,2,.94],['rough','粗糙度',.12,.8,.28],['shift','高光偏移',-.35,.35,.1],
  ['amount','摆动强度',0,1.6,1],['damping','阻尼',0,1,.42]
 ]
 function group(title,from,to){
  return '<h5>'+title+'</h5><div class="gGrid">'+sliders.slice(from,to).map(([id,label,min,max,value,step=.01])=>
   '<label><span>'+label+'</span><output></output><input type="range" id="fin-'+id+'" min="'+min+'" max="'+max+'" value="'+value+'" step="'+step+'"></label>').join('')+'</div>'
 }
 root.innerHTML='<div class="gCard">'+group('发丝修饰',0,5)+group('发丝着色',5,8)+group('发丝动态',8,10)+
  '<div class="choices"><label><input id="gPhysics" type="checkbox" checked>启用动态</label><button id="gSwing">测试转头</button><button id="gReset">重置</button></div></div>'
 const config={}
 function update(){
  for(const [key] of sliders){
   const input=$('fin-'+key)
   config[key]=input.valueAsNumber
   input.previousElementSibling.textContent=key==='children'?'×'+input.value:config[key].toFixed(2)
  }
  current()?.finish?.(config)
  redraw()
 }
 for(const [key] of sliders){
  const input=$('fin-'+key)
  input.oninput=update
  input.ondblclick=()=>{input.value=input.defaultValue;update()}
 }
 $('gReset').onclick=()=>{
  for(const [key] of sliders)$('fin-'+key).value=$('fin-'+key).defaultValue
  $('gPhysics').checked=true;current()?.motion?.reset();update()
 }
 let elapsed=null
 const pose=new T.Quaternion(),up=new T.Vector3(0,1,0)
 $('gSwing').onclick=()=>{elapsed=0;redraw()}
 return {
  bind(mesh){
   elapsed=null;root.hidden=!mesh?.motion
   if(mesh?.motion)update()
  },
  amount:()=>$('gPhysics').checked?config.amount:0,
  damping:()=>config.damping,
  testPose(q,dt){
   if(elapsed===null)return q
   elapsed+=dt
   const s=elapsed/2.3
   if(s>=1){elapsed=null;return q}
   redraw()
   return pose.setFromAxisAngle(up,.66*Math.sin(2*Math.PI*s)*Math.sin(Math.PI*s)).premultiply(q)
  }
 }
}
