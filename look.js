import * as T from 'three'
const $=id=>document.getElementById(id)
const setups={
 soft:{azimuth:-22,elevation:22,key:110,fill:218,rim:42,color:'#ffffff'},
 studio:{azimuth:45,elevation:34,key:235,fill:115,rim:130,color:'#fff4e8'},
 sunset:{azimuth:-65,elevation:15,key:265,fill:100,rim:175,color:'#ffca96'}
}
const light={...setups.soft}
const list=[]
let update
export function snapshotLook(){return {light:{...light}}}
export function restoreLook(saved){
 Object.assign(light,setups.soft,saved?.light)
 update()
}
export function setupLook(scene,current,redraw){
 const main=new T.DirectionalLight(),fill=new T.AmbientLight(),rim=new T.DirectionalLight(0xf3f7ff)
 scene.add(main,fill,rim)
 $('look').innerHTML=`<div class="block"><h4>光源<button id="resetLight">恢复默认</button></h4>
 <div class="choices"><button id="soft">柔光</button><button id="studioLight">摄影棚</button><button id="sunset">暖阳</button></div>
 <div id="lightSliders"></div><label>主光颜色<input id="lamp" type="color"></label></div>
 <div class="block"><h4>导出模型</h4><p>保存当前姿态和材质。静态网格不含绑定、灯光和辅助线。</p>
 <button id="exportRigged">导出带绑定 GLB</button>
 <p>中性姿态、表情绑定和当前材质，发型随头骨运动。</p>
 <button id="exportGLB">导出 GLB</button><p id="exportNote" role="status"></p></div>`
 function control(key,title,min,max,unit){
  const l=document.createElement('label')
  l.innerHTML=title+'<input type="range" id="'+key+'" min="'+min+'" max="'+max+'"><output></output>'
  $('lightSliders').append(l)
  const input=$(key)
  input.oninput=()=>{light[key]=Number(input.value);update()}
  input.ondblclick=()=>{light[key]=setups.soft[key];update()}
  list.push(()=>{input.value=light[key];l.lastChild.textContent=light[key]+unit})
 }
 control('azimuth','主光方向',-180,180,'°')
 control('elevation','主光高度',-75,90,'°')
 control('key','主光强度',0,400,'%')
 control('fill','环境补光',0,350,'%')
 control('rim','轮廓光',0,300,'%')
 const buttons={soft:'soft',studioLight:'studio',sunset:'sunset'}
 for(const [id,k] of Object.entries(buttons))$(id).onclick=()=>{Object.assign(light,setups[k]);update()}
 $('resetLight').onclick=$('soft').onclick
 $('lamp').oninput=e=>{light.color=e.target.value;update()}
 update=()=>{
  for(const render of list)render()
  for(const [id,k] of Object.entries(buttons))$(id).classList.toggle('active',Object.keys(light).every(p=>light[p]===setups[k][p]))
  $('lamp').value=light.color
  const a=light.azimuth*Math.PI/180,e=light.elevation*Math.PI/180
  main.position.set(Math.sin(a)*Math.cos(e),Math.sin(e),Math.cos(a)*Math.cos(e))
  main.color.set(light.color);main.intensity=light.key/100
  fill.intensity=light.fill/100
  rim.position.set(-Math.sin(a),.45,-1);rim.intensity=light.rim/100
  redraw()
 }
 update()
 $('exportRigged').onclick=async()=>{
  const note=$('exportNote'),action=$('exportRigged')
  if(!$('solid').classList.contains('active')||!$('headMode').classList.contains('active')){
   note.textContent='请切换到全头实体模式';return
  }
  action.disabled=true;note.textContent='正在导出…'
  try{
   const {saveRig}=await import('./rig-export')
   await saveRig(current(),redraw)
   note.textContent='已导出绑定角色'
  }catch(err){console.error(err);note.textContent='导出失败，请检查模型或降低贴图分辨率'}
  finally{action.disabled=false}
 }
 $('exportGLB').onclick=async()=>{
  const note=$('exportNote')
  if(!current().style){note.textContent='请先选择内置或参考脸型';return}
  if(!$('solid').classList.contains('active')){note.textContent='请先切换至实体模式';return}
  $('exportGLB').disabled=true;note.textContent='正在导出…'
  try{
   const {saveGLB}=await import('./export')
   if(!current().style||!$('solid').classList.contains('active'))throw Error()
   await saveGLB(current().root)
   note.textContent='已生成 GLB 文件'
  }catch(err){console.error(err);note.textContent='导出失败，请检查模型或降低贴图分辨率'}
  finally{$('exportGLB').disabled=false}
 }
}
