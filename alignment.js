// UV space uses neutral millimetres. Feather each transform into surrounding skin.
export const zones={
 brow:['眉毛',32,49,23,7],
 lash:['睫毛与眼周',31,31,17,6],
 nose:['鼻孔',8,-12,10,8],
 lip:['嘴唇',0,-39,25,10]
}
const options={x:'水平位置',y:'垂直位置',width:'宽度',height:'高度',opacity:'纹理强度',feather:'鼻底羽化'}
export const initial=(key,k)=>k==="feather"?55:k==='opacity'?({brow:100,lash:76,nose:0,lip:100})[key]:0
function fade(v){
 const t=Math.max(0,Math.min(1,1-v))
 return t*t*(3-2*t)
}
export function mapping(base,outer,geo,material,T){
 const uv=geo.attributes.uv
 const records=[]
 for(let j=0;j<outer.length;j++){
  if(!outer[j])continue
  const x=base[j*3],y=base[j*3+1]
  for(const [key,[,cx,cy,w,h]] of Object.entries(zones)){
   const sign=cx===0?1:Math.sign(x)
   const dx=x-sign*cx,dy=y-cy
   const r=Math.hypot(dx/w,dy/h)
   const weight=fade((r-.88)/.86)
   if(weight>0)records.push({j,key,sign,dx,dy,weight})
  }
 }
 const original=uv.array.slice()
 return (settings,photo,custom)=>{
  uv.array.set(original)
  const values={}
  for(const key in zones){
   const row=settings[key]||{}
   values[key]=[row.x||0,row.y||0,1+(row.width||0)/100,1+(row.height||0)/100]
  }
  for(const {j,key,sign,dx,dy,weight} of records){
   const [x,y,w,h]=values[key]
   uv.array[j*2]+=weight*((dx-sign*x/5)/w-dx)/204.8
   uv.array[j*2+1]+=weight*((dy-y/5)/h-dy)/204.8
  }
  uv.needsUpdate=true
 }
}

export function alignmentPanel(colors,images,update){
 const el=document.getElementById('alignment')
 const pick=el.querySelector('select')
 const controls={}
 for(const [key,[label]] of Object.entries(zones))pick.add(new Option(label,key))
 for(const [key,label] of Object.entries(options)){
  const line=document.createElement('label'),out=document.createElement('output')
  line.textContent=label;line.append(out)
  const slider=document.createElement('input')
  slider.type='range';slider.id='align-'+key;line.htmlFor=slider.id
  const limit=key==='x'||key==='y'?28:35
  slider.min=['opacity','feather'].includes(key)?0:-limit
  slider.max=['opacity','feather'].includes(key)?100:limit
  controls[key]={slider,line,out}
  slider.oninput=()=>{
   const groups=colors().alignment??={}
   const row=groups[pick.value]??={}
   row[key]=Number(slider.value)
   sync();update(key)
  }
  el.querySelector('.tweaks').append(line,slider)
 }
 function sync(){
  const id=pick.value
  for(const [k,{slider,line,out}] of Object.entries(controls)){
   line.hidden=slider.hidden=k==='feather'&&id!=='nose'
   const value=colors().alignment?.[id]?.[k]??(k==='feather'||images().skin&&!images()[id]?initial(id,k):k==='opacity'?100:0)
   slider.value=value
   if(k==='x')line.firstChild.textContent=id==='lip'?'水平位置':'间距（向外为正）'
   out.textContent=(k==='width'||k==='height'?100+value:value)+(k==='x'||k==='y'?' px':'%')
  }
 }
 pick.onchange=sync
 el.querySelector('button').onclick=()=>{
  if(colors().alignment)delete colors().alignment[pick.value]
  sync();update('reset')
 }
 sync()
 return sync
}

// Close the two open nostril boundary loops with a dark, moving inner surface.
export function lining(T,base,faces,pos){
 const counts=new Map()
 for(let i=0;i<faces.length;i+=4)for(let k=0;k<4;k++){
  const a=faces[i+k],b=faces[i+(k+1)%4]
  if(Math.abs(base[3*a])>15||base[3*a+1]<-17||base[3*a+1]>-6||base[3*a+2]<33)continue
  const id=Math.min(a,b)*65536+Math.max(a,b)
  if(counts.has(id))counts.delete(id)
  else counts.set(id,[a,b])
 }
 const rim=[...counts.values()].filter(([a,b])=>Math.abs(base[3*b])<15&&base[3*b+1]>-17&&base[3*b+1]<-6&&base[3*b+2]>33)
 // Use the actual open edges as anchors, so edits follow the fitted face.
 const sides=[-1,1].map(sign=>{
  const edges=rim.filter(([a])=>base[3*a]*sign>0)
  const ids=[...new Set(edges.flat())]
  const adj=ids.map(i=>edges.filter(e=>e.includes(i)).map(([a,b])=>i===a?b:a))
  const nearby=[]
  for(let j=0;j<base.length;j+=3){
   if(base[j]*sign<=0||base[j]*sign>22||Math.abs(base[j+1]+12)>13||base[j+2]<26)continue
   let dist=Infinity
   for(const id of ids){
    const k=id*3
    dist=Math.min(dist,(base[j]-base[k])**2+(base[j+1]-base[k+1])**2+(base[j+2]-base[k+2])**2)
   }
   if(dist<49)nearby.push([j,fade(Math.sqrt(dist)/7)*Math.min(1,Math.abs(base[j])/3)])
  }
  return {ids,adj,nearby,sign,smooth:new Float32Array(ids.length*3)}
 })
 function shape(params){
  const a=pos.array
  const width=-.18+.29*(params.nostrilWidth||0)/100
  const height=-.24+.31*(params.nostrilHeight||0)/100
  const spacing=1.5*(params.nostrilGap||0)/100
  const lift=.35+1.5*(params.nostrilLift||0)/100
  for(const {ids,adj,nearby,sign,smooth} of sides){
   let x=0,y=0,z=0
   for(const id of ids){x+=a[id*3];y+=a[id*3+1];z+=a[id*3+2]}
   x/=ids.length;y/=ids.length;z/=ids.length
   for(const [j,w] of nearby){
    a[j]+=w*((a[j]-x)*width+sign*spacing)
    a[j+1]+=w*((a[j+1]-y)*height+lift)
    a[j+2]+=w*(a[j+2]-z)*height
   }
   for(let step=0;step<3;step++){
    for(let i=0;i<ids.length;i++){
     const [u,v]=adj[i]
     for(let k=0;k<3;k++)smooth[i*3+k]=.5*a[ids[i]*3+k]+.25*(a[u*3+k]+a[v*3+k])
    }
    for(let i=0;i<ids.length;i++)for(let k=0;k<3;k++)a[ids[i]*3+k]=smooth[i*3+k]
   }
  }
 }
 // Recessed rings darken towards the centre instead of a flat black cap.
 const geometry=new T.BufferGeometry()
 const rings=[1,.87,.56,0],depth=[0,.24,1.1,3.1]
 const colors=[0x825246,0x56312b,0x301817,0x180d0e].map(c=>new T.Color(c))
 const attr=new T.BufferAttribute(new Float32Array(rim.length*24),3)
 const tint=[],indices=[]
 rim.forEach((_,i)=>{
  for(let j=0;j<4;j++){
   const k=i*8+j*2
   tint.push(...colors[j].toArray(),...colors[j].toArray())
   if(j<3)indices.push(k,k+1,k+2,k+1,k+3,k+2)
  }
 })
 geometry.setAttribute('position',attr)
 geometry.setAttribute('color',new T.Float32BufferAttribute(tint,3))
 geometry.setIndex(indices)
 const mesh=new T.Mesh(geometry,new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide}))
 mesh.frustumCulled=false
 const centers=[new T.Vector3(),new T.Vector3()]
 const vec=new T.Vector3()
 return {mesh,shape,update(){
  sides.forEach(({ids},s)=>{
   const c=centers[s].set(0,0,0)
   for(const a of ids)c.add(vec.fromBufferAttribute(pos,a))
   c.divideScalar(ids.length)
  })
  rim.forEach((edge,i)=>{
   const c=centers[Number(base[3*edge[0]]>0)]
   for(let k=0;k<2;k++){
    vec.fromBufferAttribute(pos,edge[k]).sub(c)
    for(let j=0;j<4;j++){
     const r=rings[j]
     attr.setXYZ(i*8+j*2+k,c.x+vec.x*r,c.y+vec.y*r+depth[j],c.z+vec.z*r-.65*depth[j])
    }
   }
  })
  attr.needsUpdate=true
 }}
}
