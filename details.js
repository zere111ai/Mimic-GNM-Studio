import {MathUtils,Quaternion,Vector3} from 'three'
const limit=MathUtils.clamp
const rings=[[133,33,158,159,160,153,145,144,468],[362,263,385,386,387,380,374,373,473]]
export function eyeMeasures(p){
 return rings.map(([inner,outer,a,b,c,d,e,f,i])=>{
  const width=Math.abs(p[outer].x-p[inner].x)
  const height=(p[b].y-p[e].y)/width
  if(width<1||height<.17||height>.65)return null
  const iris=p[i+4] ? (p[i+1].distanceTo(p[i+3])+p[i+2].distanceTo(p[i+4]))/(2*width) : .41
  return [
   limit((width-27)/27,-.1,.13),
   limit((height-.34)*1.45,-.19,.2),
   limit(p[outer].y-p[inner].y-.6,-3,4),
   limit((p[c].y+p[f].y-p[a].y-p[d].y)/2,-2,2),
   limit(iris/.405,.86,1.22)
  ]
 })
}
export function details(shapes){
 const eyes=rings.map((_,side)=>{
  const inputs=shapes.filter(s=>s.eyes?.[side]&&Math.abs(s.yaw)<.69)
  const wt=s=>Math.cos(s.yaw)**6*(s.expressive ? .45:1)
  const sum=inputs.reduce((n,s)=>n+wt(s),0)
  return sum?[0,1,2,3,4].map(j=>inputs.reduce((n,s)=>n+wt(s)*s.eyes[side][j],0)/sum):[0,0,0,0,1]
 })
 return eyes
}
// Apply the same continuous local transform to both lids after expression
// blending, so a blink keeps the opposing rims in contact.
export function eyeWarp(base,eyes){
 const entries=[]
 if(eyes)for(let j=0;j<base.length;j+=3){
  const x=Math.abs(base[j])-31,y=base[j+1]-32,z=base[j+2]
  if(Math.abs(x)>26||Math.abs(y)>19||z<4)continue
  const side=base[j]>0?1:0
  const [width,height,tilt,arc]=eyes[side]
  const w=limit((26-Math.abs(x))/11,0,1)*limit((19-Math.abs(y))/11,0,1)*limit((z-4)/10,0,1)
  entries.push([j,side,width*w*.65,height*w*.7,w*(tilt*x/29+arc*Math.sin(x/7)*.36)])
 }
 return (a,centers,t)=>{
  for(const [j,side,sx,sy,dy] of entries){
   const center=centers[side].position
   a[j]+=(a[j]-center.x)*sx*t
   a[j+1]+=((a[j+1]-center.y)*sy+dy)*t
  }
 }
}

const labels=['鼻根（两眼之间的凹处）','鼻尖','鼻底与上唇交界','上唇最突出点','下唇最突出点','下巴最突出点','下巴最低点']
const indices=[168,1,2,0,17,199,152]
export async function markProfile(canvas,previous){
 const dialog=document.createElement('dialog')
 const guide=[[49,48],[28,83],[49,94],[41,107],[43,119],[46,139],[58,154]]
 dialog.className='mark'
 dialog.innerHTML=`<strong>标记正侧面轮廓</strong>
 <div class="guideBody"><canvas></canvas><div class="guideSide">
 <svg viewBox="0 0 140 172" aria-hidden="true">
 <path d="M103 164 Q94 145 116 120 Q149 39 105 16 Q47 -6 45 34 Q46 40 49 48 Q48 56 28 83 Q26 89 49 94 Q51 99 41 107 Q39 111 46 113 Q39 117 43 119 Q51 124 46 139 Q43 151 58 154 Q74 157 94 140" fill="#e1edff" stroke="#617da9" stroke-width="1.6"/>
 <path d="M55 51 Q65 44 74 49 M56 56 L68 60 L59 61 M51 85 Q46 83 43 86 M46 113 L60 114 M102 66 Q123 54 110 83 Q103 92 99 86" stroke="#617da9" fill="none"/>
 ${guide.map(([x,y],i)=>`<g><path d="M${x} ${y}L16 ${y}" stroke="currentColor"/><circle cx="${x}" cy="${y}" r="3" fill="currentColor"/><text x="5" y="${y+3}" fill="currentColor">${i+1}</text></g>`).join('')}
 </svg>
 <ol>${labels.map(t=>'<li>'+t+'</li>').join('')}</ol></div></div>
 <p></p><small>左右朝向均可。按编号点击照片，点错可撤销。仅用于校正鼻、唇和下巴的深度。</small>
 <div class="actions"><button>取消</button><button>撤销</button><button>应用侧脸</button></div>`
 document.body.append(dialog)
 const view=dialog.querySelector('canvas'),ctx=view.getContext('2d')
 view.width=canvas.width;view.height=canvas.height
 const [cancel,undo,save]=dialog.querySelectorAll('button')
 const pts=previous?indices.map(i=>[previous.observed[2*i]+canvas.width/2,canvas.height/2-previous.observed[2*i+1]]):[]
 function draw(){
  ctx.drawImage(canvas,0,0)
  const scale=view.width/Math.max(1,view.getBoundingClientRect().width)
  ctx.lineWidth=1.5*scale;ctx.strokeStyle='white';ctx.fillStyle='#1955e5'
  ctx.font='bold '+(12*scale)+'px sans-serif'
  ctx.textBaseline='middle';ctx.textAlign='center'
  for(const [i,[x,y]] of pts.entries()){
   ctx.beginPath();ctx.arc(x,y,3.4*scale,0,Math.PI*2);ctx.fill();ctx.stroke()
   const tx=x+(x<22*scale?14:-14)*scale
   ctx.lineWidth=3*scale;ctx.strokeText(i+1,tx,y);ctx.fillText(i+1,tx,y);ctx.lineWidth=1.5*scale
  }
  for(const selector of ['li','svg g'])dialog.querySelectorAll(selector).forEach((item,i)=>{
   item.classList.toggle('current',i===pts.length)
   item.classList.toggle('done',i<pts.length)
  })
  const complete=pts.length===labels.length
  dialog.querySelector('p').textContent=complete?'检查标记后应用，左右朝向自动判断':(pts.length+1)+' / 7 · 点击'+labels[pts.length]
  save.disabled=!complete;undo.disabled=!pts.length
 }
 view.onclick=e=>{
  if(pts.length===labels.length)return
  const rect=view.getBoundingClientRect()
  pts.push([(e.clientX-rect.left)*view.width/rect.width,(e.clientY-rect.top)*view.height/rect.height])
  draw()
 }
 undo.onclick=()=>{pts.pop();draw()}
 cancel.onclick=()=>dialog.close()
 save.onclick=()=>{
  const [root,tip,bottom,,,,chin]=pts
  if(chin[1]-root[1]<60||tip[1]<=root[1]||bottom[1]<=tip[1]||Math.abs(tip[0]-root[0])<5){
   dialog.querySelector('p').textContent='轮廓点顺序或距离异常，请重新标记'
   return
  }
  dialog.close('ok')
 }
 const ready=new Promise(resolve=>dialog.onclose=()=>resolve(dialog.returnValue))
 dialog.showModal();draw()
 const observer=new ResizeObserver(draw)
 observer.observe(view)
 const result=await ready
 observer.disconnect()
 dialog.remove()
 if(result!=='ok')throw Error('已取消侧脸标记')
 const [root,tip]=pts
 const yaw=Math.sign(tip[0]-root[0])*Math.PI/2
 const observed=new Float64Array(936)
 pts.forEach(([x,y],j)=>{observed[2*indices[j]]=x-canvas.width/2;observed[2*indices[j]+1]=canvas.height/2-y})
 return {yaw,rotation:new Quaternion().setFromAxisAngle(new Vector3(0,1,0),yaw),observed,indices,values:Array(22).fill(0)}
}

// Residual correction in the sagittal plane. Remove translation, scale
// and in-plane roll using the nose root and lowest point of the chin.
export function refineProfile(base,delta,profiles){
 if(!profiles?.length)return
 const landmarks=[[32,32],[-5,55],[-18,41],[-32,43],[-44,41],[-71,36],[-89,21]]
 const points=landmarks.map(([y,z])=>{
  let idx=0,dist=Infinity
  for(let i=0;i<base.length;i+=3){
   const d=base[i]**2+(base[i+1]-y)**2+(base[i+2]-z)**2
   if(d<dist){dist=d;idx=i}
  }
  return [base[idx+1]+delta[idx+1],base[idx+2]+delta[idx+2]]
 })
 const [top,bottom]=[points[0],points[6]]
 const corrections=points.map(([y,z],k)=>{
  let sum=0
  for(const side of profiles){
   const [x0,y0]=side[0],[x1,y1]=side[6],[x,yPhoto]=side[k]
   const dx=x1-x0,dy=y1-y0
   const u=((x-x0)*dx+(yPhoto-y0)*dy)/(dx*dx+dy*dy)
   const v=((x-x0)*dy-(yPhoto-y0)*dx)/(dx*dx+dy*dy)
   const depth=top[1]+u*(bottom[1]-top[1])+v*(bottom[0]-top[0])
   sum+=limit(depth-z,-5,5)
  }
  return sum/profiles.length*.7
 })
 for(let i=0;i<base.length;i+=3){
  const x=base[i],y=base[i+1]+delta[i+1],z=base[i+2]
  if(Math.abs(x)>42||y>40||z<5)continue
  let sum=0,w=0
  for(let k=0;k<points.length;k++){
   const size=k===5?16:9
   const weight=Math.exp(-(((y-points[k][0])/size)**2))
   sum+=weight*corrections[k];w+=weight
  }
  delta[i+2]+=sum/(w+.04)*Math.exp(-((x/(y<-26?24:15))**2))*limit((z-5)/17,0,1)
 }
}
