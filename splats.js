import * as T from 'three'

// Each animated GNM triangle carries a thin 3D Gaussian. The two tangent
// axes factor its vertex covariance. The third axis gives grazing views
// finite thickness. Project all three using the perspective Jacobian.
const vertexShader=`
attribute vec3 corners;
uniform sampler2D poseData, traits, albedo;
uniform vec2 viewport;
uniform float radius;
uniform vec3 body,ambient,key,rim,keyDir,rimDir;
varying vec3 tint;
varying vec2 delta;
varying vec3 sampleUV;
vec4 readAt(sampler2D data,int i){
 return texelFetch(data,ivec2(i%512,i/512),0);
}
void main(){
 ivec3 ids=ivec3(corners);
 vec4 a=readAt(poseData,2*ids.x), b=readAt(poseData,2*ids.y), c=readAt(poseData,2*ids.z);
 vec3 mid=(a.xyz+b.xyz+c.xyz)/3.;
 vec3 p=(modelViewMatrix*vec4(mid,1.)).xyz;
 mat3 mv=mat3(modelViewMatrix);
 vec3 ab=mv*(b.xyz-a.xyz), ac=mv*(c.xyz-a.xyz);
 vec3 n=cross(ab,ac);
 if(dot(n,p)>=0.0||p.z>=-0.01){
  gl_Position=vec4(2.,2.,2.,1.);return;
 }
 vec4 na=readAt(poseData,2*ids.x+1),nb=readAt(poseData,2*ids.y+1),nc=readAt(poseData,2*ids.z+1);
 vec3 normal=normalize(normalMatrix*(na.xyz+nb.xyz+nc.xyz));
 vec4 base=(readAt(traits,ids.x)+readAt(traits,ids.y)+readAt(traits,ids.z))/3.;
 vec2 st=vec2(a.w+b.w+c.w,na.w+nb.w+nc.w)/3.;
 vec3 pigment=base.a>.5?vec3(1.):body;
 vec3 lit=ambient+key*max(0.,dot(normal,mat3(viewMatrix)*keyDir))+rim*max(0.,dot(normal,mat3(viewMatrix)*rimDir));
 tint=pigment*base.rgb*lit/3.14159265;

 mat3 axes=mat3(.707107*ab,.408248*(2.*ac-ab),normalize(n)*.115*sqrt(length(n)))*radius;
 vec2 focal=.5*viewport*vec2(projectionMatrix[0][0],projectionMatrix[1][1])/(-p.z);
 vec3 u=(vec3(1.,0.,-p.x/p.z)*axes)*focal.x;
 vec3 v=(vec3(0.,1.,-p.y/p.z)*axes)*focal.y;
 // Cholesky factor of screen covariance with a subpixel low-pass term.
 float xx=sqrt(dot(u,u)+.16), yx=dot(u,v)/xx;
 float yy=sqrt(max(.16,dot(v,v)+.16-yx*yx));
 delta=position.xy*2.8;
 vec2 offset=mat2(xx,yx,0.,yy)*delta;
 // Reconstruct a local texture footprint from the same projected axes.
 // This keeps fine lip and eyelash details when zoomed in.
 vec2 w=vec2((delta.x-yx*delta.y/yy)/xx,delta.y/yy);
 vec3 local=(u*w.x+v*w.y)*radius;
 vec2 uvAB=vec2(b.w-a.w,nb.w-na.w),uvAC=vec2(c.w-a.w,nc.w-na.w);
 vec2 shift=.707107*local.x*uvAB+.408248*local.y*(2.*uvAC-uvAB);
 sampleUV=vec3(st+shift,base.a);
 gl_Position=projectionMatrix*vec4(p,1.);
 // Move only the depth toward the camera by a small tolerance for the
 // difference between the splat center and the underlying surface.
 float dz=dot(vec3(axes[0].z,axes[1].z,axes[2].z),local/radius);
 float bias=length(mv[0])*1.35+.25*sqrt(length(n));
 gl_Position.z=gl_Position.w*(projectionMatrix[2][2]*(-1.)-projectionMatrix[3][2]/min(-.011,p.z+dz+bias));
 gl_Position.xy+=2.*offset/viewport*gl_Position.w;
}`
const fragmentShader=`
uniform sampler2D albedo;
varying vec3 tint;
varying vec2 delta;
varying vec3 sampleUV;
void main(){
 float d=dot(delta,delta);
 if(d>7.84)discard;
 vec3 detail=sampleUV.z>.5?texture2D(albedo,sampleUV.xy).rgb:vec3(1.);
 gl_FragColor=vec4(tint*detail,.995*exp(-.5*d));
 #include <colorspace_fragment>
}`

function buffer(count){
 const h=Math.ceil(count/512)
 const tex=new T.DataTexture(new Float32Array(512*h*4),512,h,T.RGBAFormat,T.FloatType)
 tex.needsUpdate=true
 return tex
}
export function createSplats(surfaces,scene){
 const count=surfaces.reduce((a,o)=>a+o.geometry.attributes.position.count,0)
 const pose=buffer(count*2),traits=buffer(count)
 const state=pose.image.data,attrs=traits.image.data
 const total=surfaces.reduce((a,o)=>a+o.geometry.index.count/3,0)
 const triangles=new Uint32Array(total*3)
 let start=0,at=0
 for(const o of surfaces){
  const g=o.geometry,col=g.attributes.color.array
  for(const i of g.index.array)triangles[at++]=i+start
  for(let k=0;k<col.length;k+=3){
   const j=start++*4
   attrs[j]=col[k];attrs[j+1]=col[k+1];attrs[j+2]=col[k+2];attrs[j+3]=g.attributes.uv?1:0
  }
 }
 const geometry=new T.InstancedBufferGeometry()
 geometry.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,1,-1,0,1,1,0,-1,1,0],3))
 geometry.setIndex([0,1,2,0,2,3])
 const order=new T.InstancedBufferAttribute(new Float32Array(total*3),3).setUsage(T.DynamicDrawUsage)
 geometry.setAttribute('corners',order);geometry.instanceCount=total
 const [key,rim]=scene.children.filter(o=>o.isDirectionalLight)
 const fill=scene.children.find(o=>o.isAmbientLight)
 const uniforms={poseData:{value:pose},traits:{value:traits},albedo:{value:null},
  viewport:{value:new T.Vector2()},radius:{value:1},body:{value:new T.Color()},
  ambient:{value:new T.Color()},key:{value:new T.Color()},rim:{value:new T.Color()},
  keyDir:{value:new T.Vector3()},rimDir:{value:new T.Vector3()}}
 const material=new T.ShaderMaterial({uniforms,vertexShader,fragmentShader,transparent:true,depthWrite:false})
 const mesh=new T.Mesh(geometry,material)
 mesh.frustumCulled=false
 const matrix=new T.Matrix4(),depth=new Float32Array(count)
 const bins=new Uint32Array(2048),bucket=new Uint16Array(total)
 function render(renderer,camera,radius){
  const root=surfaces[0].parent
  root.updateMatrixWorld(true);camera.updateMatrixWorld()
  const m=matrix.multiplyMatrices(camera.matrixWorldInverse,root.matrixWorld).elements
  let i=0,lo=Infinity,hi=-Infinity
  for(const o of surfaces){
   const {position,normal,uv}=o.geometry.attributes
   const p=position.array,n=normal.array,u=uv?.array
   for(let k=0,j=0;k<p.length;k+=3,j+=2,i++){
    const z=p[k]*m[2]+p[k+1]*m[6]+p[k+2]*m[10]
    depth[i]=z;lo=Math.min(lo,z);hi=Math.max(hi,z)
    const t=i*8
    state[t]=p[k];state[t+1]=p[k+1];state[t+2]=p[k+2];state[t+3]=u?u[j]:0
    state[t+4]=n[k];state[t+5]=n[k+1];state[t+6]=n[k+2];state[t+7]=u?u[j+1]:0
   }
  }
  pose.needsUpdate=true
  // Stable far-to-near bucket sort across both surfaces, without frame allocations.
  bins.fill(0)
  const scale=(bins.length-1)/(3*Math.max(hi-lo,1e-6))
  for(let k=0,j=0;k<total;k++,j+=3){
   const b=(depth[triangles[j]]+depth[triangles[j+1]]+depth[triangles[j+2]]-3*lo)*scale
   bucket[k]=Math.min(2047,Math.max(0,b|0));bins[bucket[k]]++
  }
  for(let k=0,s=0;k<bins.length;k++){const size=bins[k];bins[k]=s;s+=size*3}
  for(let k=0,j=0;k<total;k++,j+=3){
   const b=bucket[k],t=bins[b]
   order.array[t]=triangles[j];order.array[t+1]=triangles[j+1];order.array[t+2]=triangles[j+2]
   bins[b]+=3
  }
  order.needsUpdate=true
  uniforms.radius.value=radius
  renderer.getDrawingBufferSize(uniforms.viewport.value)
  uniforms.albedo.value=surfaces[0].material.map
  if(surfaces[1])uniforms.body.value.copy(surfaces[1].material.color)
  uniforms.key.value.copy(key.color).multiplyScalar(key.intensity)
  uniforms.rim.value.copy(rim.color).multiplyScalar(rim.intensity)
  uniforms.ambient.value.copy(fill.color).multiplyScalar(fill.intensity)
  uniforms.keyDir.value.copy(key.position).normalize()
  uniforms.rimDir.value.copy(rim.position).normalize()
  // Only substitute the surfaces during the draw. GLB always sees the original meshes.
  for(const o of surfaces){o.material.colorWrite=false;o.renderOrder=-10}
  root.add(mesh)
  try{
   renderer.render(scene,camera)
  }
  finally{root.remove(mesh);for(const o of surfaces){o.material.colorWrite=true;o.renderOrder=0}}
 }
 return {total,render,dispose(){pose.dispose();traits.dispose();geometry.dispose();material.dispose()}}
}
