import {binary} from './assets'
import {attach,headData,rig} from './head'
import {mapping,lining} from './alignment'
import {sculpt} from './sculpt'
import {eyeWarp} from './details'
import {reshape} from './reference'
import * as T from 'three'
import layout from './face.json'

const keys=`browDownLeft browDownRight cheekPuff cheekPuff cheekSquintLeft cheekSquintRight - - mouthShrugLower mouthShrugUpper mouthDimpleLeft mouthDimpleRight
eyeBlinkLeft eyeBlinkRight eyeLookDownLeft eyeLookDownRight eyeLookOutLeft eyeLookInRight eyeLookInLeft eyeLookOutRight eyeLookUpLeft eyeLookUpRight
browInnerUp browInnerUp jawOpen jawLeft jawRight jawForward eyeSquintLeft eyeSquintRight mouthFrownLeft mouthFrownRight mouthSmileLeft mouthSmileRight
mouthFunnel mouthFunnel mouthFunnel mouthFunnel mouthPressLeft mouthPressRight mouthPucker mouthPucker mouthStretchLeft mouthStretchRight
mouthRollLower mouthRollUpper mouthRollLower mouthRollUpper - - mouthClose mouthLowerDownLeft mouthLowerDownRight mouthLeft mouthRight
noseSneerLeft noseSneerRight browOuterUpLeft browOuterUpRight eyeWideLeft eyeWideRight mouthUpperUpLeft mouthUpperUpRight`.split(/\s+/)

export async function loadMask(){
 const [raw,buffer,data]=await Promise.all([binary('./identity.bin'),binary('./face.bin'),headData(layout[0])])
 const identity=import.meta.env.PROD?Float32Array.from(new Int16Array(raw),v=>v/16384):new Float32Array(raw)
 let offset=0
 function read(type,count){
  const end=offset+count*type.BYTES_PER_ELEMENT
  const array=offset%type.BYTES_PER_ELEMENT?new type(buffer.slice(offset,end)):new type(buffer,offset,count)
  offset=end
  return array
 }
 const [n,m,lengths]=layout
 const base=read(Float32Array,n*3),ao=read(Float32Array,n)
 const faces=read(Uint16Array,m*4),visible=read(Uint8Array,m)
 const basis=lengths.map((len,i)=>({key:keys[i],index:read(Uint32Array,len),value:read(Int16Array,len)}))
 if(import.meta.env.PROD)for(const {index} of basis){
  for(let i=1;i<index.length;i++)index[i]+=index[i-1]
 }
 const triangles=[],lines=[]
 for(let j=0;j<m;j++){
  const [a,b,c,d]=faces.subarray(j*4,j*4+4)
  triangles.push(a,b,c,a,c,d)
  if(visible[j]) for(const [u,v] of [[a,b],[b,c],[c,d],[d,a]])if(u<v)lines.push(u,v)
 }
 return function mask(profile){
  const warp=eyeWarp(base,profile?.eyes)
  let amount=0
  let edits=null,params={}
  const neutral=base.slice()
  const delta=profile ? reshape(base,profile,identity) : null
  const root=new T.Group()
  root.scale.setScalar(.014)
  root.position.y=-.22
  const geo=new T.BufferGeometry(),pos=new T.BufferAttribute(base.slice(),3)
  geo.setAttribute('position',pos)
  geo.setIndex(triangles)
  const uv=new Float32Array(n*2)
  const outer=new Uint8Array(n)
  for(const v of lines)outer[v]=1
  for(let j=0;j<n;j++){
   uv[j*2]=outer[j] ? .5+base[j*3]/204.8:0
   uv[j*2+1]=outer[j] ? .5+base[j*3+1]/204.8:0
  }
  geo.setAttribute('uv',new T.BufferAttribute(uv,2))
  // Bake soft brow and lip accents in rest coordinates so they travel with expressions.
  const shades=new Float32Array(n*3)
  for(let j=0;j<n;j++){
   const x=Math.abs(base[3*j]),y=base[3*j+1],z=base[3*j+2]
   let shade=ao[j]
   if((profile?.style||profile?.eyes) && z>0){
    const soft=profile.style==='female'||!!profile.eyes
    const t=(x-11)/43
    if(t>0&&t<1){
     const arc=(soft?48:46)+(soft?5:3)*Math.sin(t*3.6)-3*t
     const d=(y-arc)/((soft?3:4.1)*(1.2-.6*t))
     shade*=1-.85*Math.sin(Math.PI*t)**.38*Math.exp(-d*d)
    }
    if(profile.eyes && Math.abs(x-31)<17){
     const u=(x-31)/16
     const arc=32+Math.sqrt(1-u*u>0?1-u*u:0)*5.4
     shade*=1-Math.max(0,1-u*u)*(.52*Math.exp(-((y-arc)**2)/1.25)+.29*Math.exp(-((y-arc-3.3)**2)/2))
    }
    const lip=(x/23)**2+((y+39)/8)**2
    shade*=1-(soft ? .36:.17)*Math.exp(-lip*lip)
   }
   shades.fill(shade,j*3,j*3+3)
  }
  geo.setAttribute('color',new T.BufferAttribute(shades,3))
  const silver=new T.MeshStandardMaterial({vertexColors:true,roughness:.63,metalness:.19,polygonOffset:true,polygonOffsetFactor:1,polygonOffsetUnits:1})
  const plain=new T.BufferAttribute(Float32Array.from(shades,(_,i)=>{const j=Math.floor(i/3);return outer[j]?1-(1-ao[j])*.5*T.MathUtils.smoothstep(data.edgeDistance[j],0,14):ao[j]}),3)
  const accented=geo.attributes.color
  const align=mapping(base,outer,geo,silver,T)
  const inner=lining(T,base,faces,pos)
  root.add(inner.mesh)
  const surface=new T.Mesh(geo,silver)
  const grid=new T.BufferGeometry()
  grid.setAttribute('position',pos)
  grid.setIndex(lines)
  const ink=new T.LineBasicMaterial({transparent:true,depthWrite:false})
  const edges=new T.LineSegments(grid,ink)
  edges.frustumCulled=surface.frustumCulled=false
  root.add(surface,edges)
  const eyes=[-1,1].map(side=>{
   const eye=new T.Group()
   eye.position.set(side*30.85,32.1,6.95)
   root.add(eye)
   const iris=new T.Group();eye.add(iris)
   const sphere=(r,z,color,depth)=>{
    const o=new T.Mesh(new T.SphereGeometry(r,40,32),new T.MeshStandardMaterial({color,roughness:.26}))
    o.position.z=z;o.scale.z=depth;const parent=z?iris:eye;parent.add(o)
   }
   sphere(14.45,0,0xadacaa,1)
   sphere(5.7,13.1,0x11171c,.35)
   sphere(5.25,13.65,0x45464a,.32)
   sphere(4.55,14.05,0x625748,.30)
   sphere(3.65,14.4,0x494338,.29)
   sphere(2.25,15.08,0x030508,.23)
   const glint=new T.Mesh(new T.SphereGeometry(.72),new T.MeshBasicMaterial())
   glint.position.set(1.8,2.25,15.55);iris.add(glint)
   const disk=new T.Mesh(new T.CircleGeometry(5.7,64),new T.MeshBasicMaterial())
   disk.position.z=14.55
   iris.add(disk)
   return eye
  })
  const head=attach(data,root,base,geo,grid,faces,eyes,ink,silver,inner)
  return {root,profile,align,parts:{eyes,basis,lining:inner.mesh},surfaces:[surface,head.scalp],headMotion:head,
  snapshot(){
   const geometry=new Float32Array(base.length+6)
   if(delta){
    geometry.set(delta)
    if(!profile.geometry){
     const [x,y,z]=delta.slice(-3)
     geometry.set([-x,y,z,x,y,z],base.length)
    }
   }
   return {geometry,gnm:profile?.gnm,style:profile?.style,eyes:profile?.eyes,amount}
  },
  edit(values){
   params=values
   edits=sculpt(base,params)
   this.strength(amount)
  },
  strength(t){
   amount=t

   for(let i=0;i<neutral.length;i++)neutral[i]=base[i]+(delta?t*delta[i]:0)+(edits?.[i]||0)
   eyes.forEach((eye,i)=>{
    const factor=1+t*((profile?.eyes?.[i][4]??1)-1)
    const radius=factor*(1+(params.radius||0)*.002)
    eye.children[0].scale.set(radius,radius,1)
    const offset=base.length+3*i
    if(!delta)eye.position.set((i?1:-1)*30.85,32.1,6.95)
    else if(profile.geometry)eye.position.set((i?1:-1)*30.85+t*delta[offset],32.1+t*delta[offset+1],6.95+t*delta[offset+2])
    else eye.position.set((i?1:-1)*(30.85+t*delta.at(-3)),32.1+t*delta.at(-2),6.95+t*delta.at(-1))
    eye.position.x+=(i?1:-1)*.04*(params.spacing||0)
    eye.position.y+=.04*(params.level||0)
   })
   head.saveEyes()
  },style(wire,maps){
   edges.visible=!maps
   inner.mesh.visible=!!maps
   geo.setAttribute('color',maps?plain:accented)
   silver.map=maps?.[0]||null
   silver.needsUpdate=true
   silver.metalness=maps?0:.19
   silver.roughness=maps ? .82:.63
   for(const eye of eyes){
    const parts=eye.children[0].children
    parts.forEach((part,j)=>part.visible=j===5||(j===6?!!maps:!maps))
    parts[6].material.map=maps?.[1]||null
    parts[6].material.needsUpdate=true
   }
   silver.color.set(maps?0xffffff:wire?0x1d2732:0xbab9b5)
   ink.color.set(wire?0xc4def6:0x171a20)
   ink.opacity=wire ? .43 : .16
   head.style(wire,maps)
  },drive(f,q){
   f={...f}
   for(const [k,v] of Object.entries(rig.expr))if(v)f[k]=v
   const a=pos.array
   a.set(neutral)
   for(const {key,index,value} of basis){
    const w=f[key]||0
    if(w<.012)continue
    for(let j=0;j<index.length;j++)a[index[j]]+=value[j]*w*.01
   }
   warp(a,eyes,amount)
   inner.shape(params)

   for(const [i,eye] of eyes.entries()){
    const side=i?'Left':'Right'
    const get=k=>f['eyeLook'+k+side]||0
    eye.rotation.set(.52*(get('Down')-get('Up')),.56*(get('Out')-get('In'))*(i?1:-1),0)
   }
   head.apply(q,f,profile?.gnm,amount)
   if(inner.mesh.visible)inner.update()
   pos.needsUpdate=true
   geo.computeVertexNormals()
   head.normals()
  }}
 }
}
