// AnyHair web sample manifest order. P2.0 and H3.5 include alternate versions.
export const styles=[
 'p2_blue_hair','p2_blonde_twintails','p2_bun_braid',
 ...['p2','h35'].flatMap(group=>Array.from({length:12},(_,i)=>group+'_ex'+String(i+1).padStart(2,'0')))
]
export async function unpack(id,signal){
 const r=await fetch('./anyhair/styles/'+id+'.mesh',{signal})
 if(!r.ok)throw Error('AnyHair '+r.status)
 const buffer=await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
 const {MeshoptDecoder}=await import('three/addons/libs/meshopt_decoder.module.js')
 await MeshoptDecoder.ready
 const [count,length]=new Uint32Array(buffer,0,2),n=count*3
 const src=new Int16Array(buffer,8,n),points=new Float32Array(n),faces=new Int32Array(length)
 // Restore delta-coded mesh coordinates directly in the solver's Z-up frame.
 let x=0,y=0,z=0
 for(let i=0;i<n;i+=3){
  points[i+1]=-(x+=src[i])/30000
  points[i]=-(z+=src[i+2])/30000
  points[i+2]=(y+=src[i+1])/30000
 }
 MeshoptDecoder.decodeIndexBuffer(new Uint8Array(faces.buffer),length,4,new Uint8Array(buffer,8+n*2))
 return {points,faces}
}

// Sample-specific fit in solver coordinates [x, y, z, skull radius].
import fits from './hair-fit.json'
const colors=['#426ac7','#e7c18b','#76617d','#db92a7','#dfae75','#bfbdc0','#e4b6bc','#c7ad81','#3150aa','#d6b87c','#dca966','#b883c7','#c2bfc8','#b86435','#c86534']
export function preset(id){
 const i=styles.indexOf(id)
 const [x,y,z,radius]=fits[id]||[0,-.09,.21,.18]
 return {id,center:[x,y,z],radius,color:colors[i<15?i:i-12],
  tag:i<15?'P2.0':'H3.5',name:['Blue','Twin','Braid'][i]||id.slice(-2)}
}
export function gallery(select){
 const grid=document.getElementById('ahGallery')
 const filters=document.getElementById('ahFilters')
 for(const id of styles){
  const {tag,name}=preset(id)
  const tile=document.createElement('button')
  tile.dataset.id=id
  tile.dataset.tag=tag
  tile.title=id
  tile.setAttribute('aria-pressed','false')
  tile.innerHTML='<img loading="lazy" src="./anyhair/styles/'+id+'.webp" alt=""><span>'+tag+' · '+name+'</span>'
  tile.onclick=()=>select(id)
  grid.append(tile)
 }
 for(const b of filters.children)b.onclick=()=>{
  for(const btn of filters.children)btn.setAttribute('aria-pressed',String(btn===b))
  for(const tile of grid.children)tile.hidden=!!b.dataset.tag&&tile.dataset.tag!==b.dataset.tag
  grid.scrollTop=0
 }
 return id=>{
  for(const tile of grid.children)tile.setAttribute('aria-pressed',String(tile.dataset.id===id))
 }
}
