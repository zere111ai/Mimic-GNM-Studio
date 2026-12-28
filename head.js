import {binary} from './assets'
import * as T from 'three'
import layout from './head.json'
const [n,m,nt,mt]=layout
const vec=()=>new T.Vector3()
export const rig={full:true,blue:true,view:'solid',pose:Array(10).fill(0),expr:{},pc:Array(10).fill(0)}
export async function headData(size){
 const buffer=await binary('./head.bin')
 let at=0
 function read(len,type=Float32Array){
  const start=at
  at+=len*type.BYTES_PER_ELEMENT
  return start%type.BYTES_PER_ELEMENT?new type(buffer.slice(start,at)):new type(buffer,start,len)
 }
 const base=read(n*3),faces=read(m*4,Uint16Array),fw=read(size),sw=read(n)
 const near=read(n*6,Uint16Array),weights=read(n*6),dist=read(n),teeth=read(size,Uint8Array)
 const tongue=read(nt*3),tq=read(mt*4,Uint16Array)
 const tonguePC=Array.from({length:5},()=>read(nt*3))
 const pc=rig.pc.map(()=>[read((size+n+nt)*3,Int16Array),read(12)])
 const joints=read(12),edgeDistance=read(size),exterior=read(n,Uint8Array)
 if(at!==buffer.byteLength)throw Error('Invalid head data')
 return {base,faces,fw,sw,near,weights,dist,teeth,tongue,tq,tonguePC,pc,joints,edgeDistance,exterior}
}
function topology(q,base,teeth){
 const all=[],half=[],inside=[],lines=[],cutLines=[]
 for(let j=0;j<q.length;j+=4){
  const [a,b,c,d]=q.subarray(j,j+4),internal=teeth?.[a]
  all.push(a,b,c,a,c,d)
  const show=(base[a*3]+base[b*3]+base[c*3]+base[d*3])>=0
  if(internal)inside.push(a,b,c,a,c,d)
  else if(show)half.push(a,b,c,a,c,d)
  if(!teeth)for(const [x,y] of [[a,b],[b,c],[c,d],[d,a]])if(x<y){
   lines.push(x,y)
   if(show)cutLines.push(x,y)
  }
 }
 return [all,half,inside,lines,cutLines].map(a=>new T.Uint16BufferAttribute(a,1))
}
function part(root,base,mat){
 const geo=new T.BufferGeometry()
 geo.setAttribute('position',new T.BufferAttribute(base.slice(),3))
 const obj=new T.Mesh(geo,mat)
 obj.frustumCulled=false;root.add(obj)
 return obj
}
function turn(q,x,y,z){
 return q.setFromEuler(new T.Euler(x*Math.PI/180,y*Math.PI/180,z*Math.PI/180,'YXZ'))
}
export function attach(data,root,face,geo,grid,faces,eyes,ink,silver,inner){
 const {base,fw,sw,near,weights,dist,tongue,tq,tonguePC,pc,joints,teeth}=data
 const [all,half,,lines,cutLines]=topology(data.faces,base)
 const [normal,cut,dental]=topology(faces,face,teeth)
 const faceLines=grid.index
 const sliced=[]
 for(let i=0;i<faceLines.count;i+=2){
  const a=faceLines.array[i],b=faceLines.array[i+1]
  if(face[a*3]+face[b*3]>=0)sliced.push(a,b)
 }
 const halfLines=new T.Uint16BufferAttribute(sliced,1)
 const skin=new T.MeshStandardMaterial({roughness:.7,polygonOffset:true,polygonOffsetFactor:1,polygonOffsetUnits:1})
 const scalp=part(root,base,skin),shell=scalp.geometry
 const net=new T.BufferGeometry()
 net.setAttribute('position',shell.attributes.position)
 const edges=new T.LineSegments(net,ink)
 edges.frustumCulled=false;root.add(edges)
 const mouth=part(root,tongue,new T.MeshStandardMaterial({color:0xd86677,roughness:.55,side:T.DoubleSide}))
 mouth.geometry.setIndex(topology(tq,tongue)[0])
 const toothGeo=new T.BufferGeometry()
 toothGeo.setAttribute('position',geo.attributes.position)
 toothGeo.setIndex(dental)
 const enamel=new T.Mesh(toothGeo,new T.MeshStandardMaterial({color:0xfff3dd,side:T.DoubleSide}))
 enamel.frustumCulled=false;root.add(enamel)
 const pcOffset=new Float32Array(face.length+base.length+tongue.length),axes=joints.slice()
 const saved=eyes.map(()=>vec()),temp=vec(),center=vec(),neck=vec()
 const fit=new T.Vector3(1,1,1)
 const headQ=new T.Quaternion(),neckQ=new T.Quaternion()
 let stamp=''
 function edit(){
  const key=rig.pc.join()
  if(stamp===key)return
  stamp=key;pcOffset.fill(0);axes.set(joints)
  rig.pc.forEach((v,k)=>{
   if(!v)return
   const [mesh,joint]=pc[k]
   for(let i=0;i<mesh.length;i++)pcOffset[i]+=mesh[i]*v*.01
   for(let i=0;i<12;i++)axes[i]+=joint[i]*v
  })
 }
 const seams=[]
 for(let i=0;i<n;i++)if(dist[i]===0)seams.push([3*i,near[6*i]*3])
 const skinTint=new T.Color()
 const liningColor=new Float32Array(n*3).fill(1)
 for(let i=0;i<n;i++)if(!data.exterior[i]){
  liningColor.set(base[i*3+1]<-25?[.25,.065,.075]:[.07,.033,.035],i*3)
 }
 shell.setAttribute('color',new T.BufferAttribute(liningColor,3))
 skin.vertexColors=true
 function style(wire,maps){
  const xray=rig.view==='xray',slice=rig.view==='cut'
  scalp.visible=rig.full;edges.visible=rig.full&&!maps
  enamel.visible=slice||xray
  if(enamel.visible)inner.mesh.visible=false
  shell.setIndex(slice?half:all);net.setIndex(slice?cutLines:lines)
  geo.setIndex(slice?cut:normal);grid.setIndex(slice?halfLines:faceLines)
  if(rig.blue&&!maps&&!wire){
   silver.color.set(0x7dd4ff);silver.metalness=.04
   ink.color.set(0x07548a);ink.opacity=.38
  }
  skin.color.copy(silver.color)
  skin.metalness=silver.metalness;skin.roughness=silver.roughness
  if(maps){
   const [r,g,b]=maps[0].userData.tone
   skin.color.multiply(skinTint.setRGB(r/255,g/255,b/255,T.SRGBColorSpace))
  }
  if(xray)ink.opacity=.12
  for(const mat of [silver,skin]){
   mat.transparent=xray;mat.opacity=xray?.2:1;mat.depthWrite=!xray
   mat.side=slice?T.DoubleSide:T.FrontSide;mat.needsUpdate=true
  }
 }
 function saveEyes(){eyes.forEach((e,i)=>saved[i].copy(e.position))}
 function bend(a,w){
  for(let j=0;j<a.length;j+=3){
   temp.fromArray(a,j).sub(center).applyQuaternion(headQ).add(center)
   const t=w?w[j/3]:0
   a[j]=temp.x*(1-t)+a[j]*t;a[j+1]=temp.y*(1-t)+a[j+1]*t;a[j+2]=temp.z*(1-t)+a[j+2]*t
  }
 }
 function apply(q,f,native,amount){
  edit()
  const a=geo.attributes.position.array,b=shell.attributes.position.array,p=rig.pose
  if(rig.full){
   b.set(base)
   if(native){
    for(let j=0;j<b.length;j++)b[j]+=native.shell[j]*amount
   }
   if(!native)for(let i=0;i<n;i++){
    if(dist[i]>100)continue
    for(let k=6*i;k<6*i+6;k++){
     const l=near[k]*3,w=weights[k]
     for(let c=0;c<3;c++)b[3*i+c]+=(a[l+c]-face[l+c])*w
    }
   }
   for(let j=0;j<b.length;j++)b[j]+=pcOffset[face.length+j]
  }
  for(let j=0;j<a.length;j++)a[j]+=pcOffset[j]
  const t=mouth.geometry.attributes.position
  const jaw=f.jawOpen||0
  for(let j=0;j<t.array.length;j++){
   let val=tongue[j]+(native?native.tongue[j]*amount:0)+pcOffset[face.length+base.length+j]
   for(let k=0;k<5;k++)val+=(f['tongue'+k]||0)*tonguePC[k][j]
   if(j%3===1)val-=jaw*10
   if(j%3===2)val-=jaw*2
   t.array[j]=val
  }
  center.fromArray(axes,3);neck.fromArray(axes)
  if(native){
   center.addScaledVector(temp.fromArray(native.joints,3),amount)
   neck.addScaledVector(temp.fromArray(native.joints),amount)
  }
  turn(neckQ,p[0],p[1],p[2])
  turn(headQ,p[3],p[4],p[5]).premultiply(q)
  if(!rig.full)center.set(0,0,0)
  root.quaternion.copy(neckQ)
  root.position.copy(neck).sub(temp.copy(neck).applyQuaternion(neckQ)).multiplyScalar(.014)
  root.position.y+=rig.full?.5:-.22
  if(headQ.w!==1){bend(a,rig.full?fw:null);bend(t.array)}
  t.needsUpdate=true;mouth.geometry.computeVertexNormals()
  if(rig.full){
   if(rig.fitGroom){
    let x=0,y=0,z=0
    for(let k=0;k<b.length;k+=3)if(b[k+1]>42){
     x=Math.max(x,Math.abs(b[k]));y=Math.max(y,b[k+1]);z=Math.max(z,-b[k+2])
    }
    fit.set(x/78,(y-34)/102,(z-64)/97).clampScalar(.8,1.25)
   }
   if(headQ.w!==1)bend(b,sw)
   for(const [j,k] of seams){b[j]=a[k];b[j+1]=a[k+1];b[j+2]=a[k+2]}
   shell.attributes.position.needsUpdate=true;shell.computeVertexNormals()
  }
  eyes.forEach((eye,i)=>{
   const j=(3-i)*3,h=i?6:8
   eye.position.copy(saved[i]).add(temp.fromArray(axes,j).sub(vec().fromArray(joints,j)))
   eye.position.sub(center).applyQuaternion(headQ).add(center)
   eye.rotateX(p[h]*Math.PI/180);eye.rotateY(p[h+1]*Math.PI/180)
   eye.quaternion.premultiply(headQ)
   const scale=1+(f.pupil||0)*.45
   eye.children[0].children[4].scale.set(scale,scale,.23)
  })
 }
 function normals(){
  if(enamel.visible)toothGeo.computeVertexNormals()
  if(!rig.full||rig.view==='cut')return
  const a=geo.attributes.normal.array,b=shell.attributes.normal.array
  for(const [j,k] of seams){
   temp.set(a[k]+b[j],a[k+1]+b[j+1],a[k+2]+b[j+2]).normalize()
   temp.toArray(a,k);temp.toArray(b,j)
  }
 }
 return {mouth,neck,fw,sw,tonguePC,apply,normals,saveEyes,style,scalp,headQ,center,fit}
}
