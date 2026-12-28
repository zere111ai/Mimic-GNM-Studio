import * as T from 'three'

// A cage of head-local guide chains. Each row starts at a pinned root.
// The scalp shell and ribbon vertices sample the same displacement field.
const sectors=16,steps=14,cols=steps+1,spacing=43
const vec=()=>new T.Vector3()
export function hairDynamics(mesh,base){
 const enabled={value:false}
 const nodes=[],pixels=new Float32Array(cols*sectors*4)
 const map=new T.DataTexture(pixels,cols,sectors,T.RGBAFormat,T.FloatType)
 map.needsUpdate=true
 for(let j=0;j<sectors;j++){
  const angle=2*Math.PI*j/sectors
  for(let i=0;i<=steps;i++){
   const rest=new T.Vector3(108*Math.cos(angle),56-i*spacing,108*Math.sin(angle))
   nodes.push({rest,p:rest.clone(),old:rest.clone(),lambda:0})
  }
 }
 const delta=vec(),v=vec(),d=vec(),q=new T.Quaternion(),last=new T.Quaternion(),inverse=q.clone()
 const center=vec(),prior=vec()
 let ready=false,awake=false
 function reset(){
  enabled.value=ready=awake=false
  for(const n of nodes){n.p.copy(n.rest);n.old.copy(n.rest)}
  pixels.fill(0);map.needsUpdate=true
 }
 function step(dt,amount,damping){
  if(!amount){if(ready)reset();return false}
  mesh.getWorldQuaternion(q);mesh.getWorldPosition(center)
  if(!ready){last.copy(q);prior.copy(center);ready=true;return false}
  inverse.copy(q).invert()
  delta.copy(prior).sub(center).applyQuaternion(inverse).multiplyScalar(1/.014).clampLength(0,32)
  inverse.multiply(last)
  last.copy(q);prior.copy(center)
  const moving=delta.lengthSq()>1e-6||Math.abs(inverse.w)<.99999999
  if(!moving&&!awake)return false
  // Move particles into the new local frame, keeping inertia at the free ends.
  if(moving)for(let k=0;k<nodes.length;k++){
   const i=k%cols
   if(!i)continue
   const n=nodes[k],w=Math.min(1,i/5)*amount
   d.copy(n.p).applyQuaternion(inverse).add(delta).sub(n.p).clampLength(0,55).multiplyScalar(w)
   n.p.add(d);n.old.add(d)
  }
  const elapsed=T.MathUtils.clamp(dt,1/120,1/24),sub=Math.ceil(elapsed*120),h=elapsed/sub
  const decay=Math.exp(-h*(3+damping*13)),compliance=.000015/(h*h)
  let energy=0
  for(let s=0;s<sub;s++){
   for(let k=0;k<nodes.length;k++){
    const i=k%cols
    if(!i)continue
    const n=nodes[k]
    v.subVectors(n.p,n.old).multiplyScalar(decay)
    n.old.copy(n.p)
    // Restoring forces preserve curls, with softer tips.
    n.p.add(v).addScaledVector(d.subVectors(n.rest,n.p),h*h*(85+260/i))
    n.lambda=0
   }
   // XPBD distance constraints. The first node of each guide has zero inverse mass.
   for(let pass=0;pass<4;pass++)for(let k=0;k<nodes.length;k++){
    const i=k%cols
    if(!i)continue
    const a=nodes[k-1],b=nodes[k]
    d.subVectors(b.p,a.p)
    const length=Math.max(.0001,d.length()),weight=i===1?0:1
    const dl=(spacing-length-compliance*b.lambda)/(1+weight+compliance)
    b.lambda+=dl
    b.p.addScaledVector(d,dl/length)
    if(weight)a.p.addScaledVector(d,-dl/length)
   }
  }
  for(let k=0;k<nodes.length;k++){
   const n=nodes[k]
   d.subVectors(n.p,n.rest).clampLength(0,Math.min(k%cols*10,88))
   n.p.copy(n.rest).add(d)
   energy=Math.max(energy,d.lengthSq(),n.old.distanceToSquared(n.p)*100)
   d.toArray(pixels,k*4)
  }
  map.needsUpdate=true
  enabled.value=awake=energy>.01
  if(!awake)reset()
  return awake
 }
 function bind(material){
  const priorCompile=material.onBeforeCompile
  material.onBeforeCompile=shader=>{
   priorCompile.call(material,shader)
   shader.uniforms.gMoving=enabled
   shader.uniforms.gMotion={value:map}
   shader.vertexShader=`
    uniform highp sampler2D gMotion;
    uniform bool gMoving;
    vec3 hairDelta(vec3 p){
     if(!gMoving)return vec3(0.);
     float sector=mod(atan(p.z,p.x+.0001)*2.54647909+16.,16.);
     float reach=clamp((56.-p.y+max(0.,length(p.xz)-110.)*.4)/43.,0.,13.999);
     ivec2 a=ivec2(int(reach),int(sector)),b=ivec2(a.x,(a.y+1)%16);
     ivec2 u=ivec2(1,0);
     vec3 left=mix(texelFetch(gMotion,a,0).xyz,texelFetch(gMotion,a+u,0).xyz,fract(reach));
     vec3 right=mix(texelFetch(gMotion,b,0).xyz,texelFetch(gMotion,b+u,0).xyz,fract(reach));
     return mix(left,right,fract(sector))*smoothstep(0.,2.8,reach);
    }
   `+shader.vertexShader.replace('#include <project_vertex>','transformed+=hairDelta(position);\n#include <project_vertex>')
  }
  material.customProgramCacheKey=()=>material===mesh.material?'groom-strands-v2':'groom-backing-v2'
 }
 bind(mesh.material);bind(base.material)
 mesh.motion={step,reset,dispose:()=>map.dispose()}
}
