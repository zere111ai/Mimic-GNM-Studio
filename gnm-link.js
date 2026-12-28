// Mimic Studio v1 splits vertices at UV seams. Validate connectivity before
// recovering the shared GNM vertex domain. Keep unrelated GLBs on the VRM path.
const count=17821,total=(count+4)*3
async function unpack(file){
 const response=await fetch('./'+file)
 if(!response.ok)throw Error('缺少 NPZ 解码数据，请使用完整包或导入 character.glb')
 return new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
}
async function layout(){
 const buf=await unpack('gnm-link.gz')
 const size=new Uint32Array(buf,0,1)[0],base=new Float32Array(buf,4,total)
 let at=4+total*4
 const take=n=>{const v=new Uint16Array(buf,at,n);at+=n*2;return v}
 return {size,base,split:take(size),index:take(35324*3),maps:[32891,28894,3689].map(n=>take(4*n))}
}
function project({base,maps},raw){
 const d=new Float32Array(total)
 // GLB has been recentered by the exporter. Use one common head-local frame.
 for(let k=0;k<3;k++){
  let lo=Infinity,hi=-Infinity
  for(let i=k;i<count*3;i+=3){lo=Math.min(lo,raw[i]);hi=Math.max(hi,raw[i])}
  const origin=(lo+hi)*.5
  if(!Number.isFinite(origin)||hi-lo<.08||hi-lo>.7)throw Error('头模尺寸异常')
  const shift=origin-[-.000069,.236335,.02715][k]
  for(let i=k;i<total;i+=3){
   d[i]=(raw[i]-base[i]-shift)*1000
   if(!Number.isFinite(d[i])||Math.abs(d[i])>125)throw Error('头模参数异常')
  }
 }
 const [geometry,shell,tongue]=maps.map((map,m)=>{
  const out=new Float32Array(map.length/4*3+(m?0:6))
  for(let i=0,j=0;i<map.length;i+=4,j+=3)for(let k=0;k<3;k++)
   out[j+k]=(d[3*map[i]+k]+d[3*map[i+1]+k]+d[3*map[i+2]+k]+d[3*map[i+3]+k])*.25
  return out
 })
 geometry.set(d.subarray(total-3),geometry.length-6)
 geometry.set(d.subarray(total-6,total-3),geometry.length-3)
 return {geometry,gnm:{shell,tongue,joints:d.slice(-12)}}
}
export async function fromRig(gltf){
 if(gltf.parser.json.asset.generator!=='Mimic Studio GNM 1.0')return
 let mesh
 gltf.scene.traverse(o=>{if(o.isSkinnedMesh)mesh=o})
 if(!mesh)return
 const l=await layout(),geo=mesh.geometry
 if(geo.attributes.position.count!==l.size||geo.index?.count!==l.index.length||
    !l.index.every((id,i)=>geo.index.getX(i)===id)||mesh.skeleton.bones.length!==4)return
 const raw=new Float32Array(total)
 for(let i=0;i<l.size;i++)for(let k=0;k<3;k++)raw[l.split[i]*3+k]=geo.attributes.position.array[3*i+k]
 gltf.scene.updateMatrixWorld(true)
 mesh.skeleton.bones.forEach((b,i)=>b.getWorldPosition(b.position.clone()).toArray(raw,(count+i)*3))
 return project(l,raw)
}
export async function fromIdentity(file){
 if(file.size>1024*1024)throw Error('请选择工作流输出的 identity.npz')
 const {unzipSync}=await import('three/addons/libs/fflate.module.js')
 const data=unzipSync(new Uint8Array(await file.arrayBuffer()),{filter:e=>e.name==='identity.npy'&&e.originalSize<4096})['identity.npy']
 const fail=()=>{throw Error('请选择工作流输出的 identity.npz')}
 if(!data||data.length<1022||data[0]!==147||data[6]!==1)fail()
 const offset=10+data[8]+256*data[9],header=new TextDecoder().decode(data.subarray(10,offset))
 const stride=header.includes('<f4')?4:header.includes('<f8')?8:0
 if(!stride||offset+stride*253!==data.length||!header.includes('(253,)'))fail()
 const co=new DataView(data.buffer,data.byteOffset+offset)
 const l=await layout(),raw=l.base.slice(),buf=await unpack('gnm-identity.gz')
 const scale=new Float32Array(buf,0,253),basis=new Int16Array(buf,253*4)
 for(let j=0;j<253;j++){
  const c=stride===4?co.getFloat32(j*4,true):co.getFloat64(j*8,true)
  if(!Number.isFinite(c))fail()
  const w=scale[j]*c
  for(let i=0;i<total;i++)raw[i]+=basis[j*total+i]*w
 }
 return project(l,raw)
}
