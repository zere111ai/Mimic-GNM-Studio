import * as T from 'three'

// Each pair of vertices shares a centre and a signed edge coordinate.
// Adjust ribbons on the GPU without allocating new meshes on slider input.
export function installLook(mesh,width){
 const a=new T.Vector4(),b=new T.Vector3()
 const m=mesh.material,finish=new T.Vector4(),shine=new T.Vector3()
 m.roughness=.35
 mesh.finish=(s)=>{
  mesh.geometry.instanceCount=s.children
  finish.set(s.density,s.clump,s.strays,s.thickness/Math.sqrt(s.children))
  shine.set(s.gloss,s.rough,s.shift)
  m.roughness=s.rough
 }
 m.onBeforeCompile=shader=>{
  shader.uniforms.gFinish={value:finish}
  shader.uniforms.gShine={value:shine}
  shader.uniforms.gShape={value:a}
  shader.uniforms.gTone={value:b}
  shader.vertexShader=`
   attribute vec3 gSide;
   attribute vec3 gTangent;
   uniform vec4 gFinish;
   varying vec3 fiber;
   varying vec3 radial;
   varying float strandSeed;
   attribute vec3 gData;
   uniform vec4 gShape;
   uniform vec3 gTone;
   varying float gShade;
  `+shader.vertexShader.replace('#include <begin_vertex>',`
   float t=gData.x, seed=gData.y;
   float child=float(gl_InstanceID);
   float noise=fract(seed*17.73+child*.618);
   float scatter=step(1.-gFinish.z*.23,noise);
   float fan=(1.-gFinish.y*t)*smoothstep(0.,.28,t);
   float spread=child*(.72+noise*.85)*(mod(child,2.)*2.-1.)*fan;
   strandSeed=noise;
   fiber=normalMatrix*gTangent;
   radial=normalMatrix*normal;
   float wave=sin(t*18.+seed*31.)+0.35*sin(t*38.+seed*11.);
   float drift=gShape.y*t*wave*3.+spread+scatter*(noise-.45)*sin(t*3.14)*8.;
   float edge=step(seed,gFinish.x)*gFinish.w*gShape.z*(1.-gShape.x*t*t)*(2.*gData.z-1.);
   vec3 transformed=position+gSide*(edge+drift);
   float tone=1.+(seed-.5)*gTone.y*1.35+(t-.5)*gTone.x*.45;
   gShade=max(.06,(.6+.68*noise)*tone*(1.-gShape.w*(1.-t)*(1.-t)*.9));
  `)
  shader.fragmentShader=`
   varying float gShade;
   varying vec3 fiber;
   varying vec3 radial;
   varying float strandSeed;
   uniform vec3 gShine;
  `+shader.fragmentShader.replace('#include <color_fragment>','#include <color_fragment>\ndiffuseColor.rgb *= gShade;')
   .replace('#include <opaque_fragment>',`
    // Two shifted longitudinal lobes along the actual curve tangent.
    vec3 T=normalize(fiber+vec3(.00001)),N=normalize(radial+vec3(.00001));
    vec3 V=normalize(vViewPosition);
    vec3 highlights=vec3(0.);
    float rough=gShine.y;
    float scatter=(strandSeed-.5)*.13;
    #if NUM_DIR_LIGHTS > 0
    for(int i=0;i<NUM_DIR_LIGHTS;i++){
     vec3 L=directionalLights[i].direction;
     vec3 H=normalize(L+V+vec3(.00001));
     float th=dot(T,H);
     float bias=gShine.z+scatter;
     float k1=th-bias,k2=th+bias*1.8;
     float lobe=exp(-k1*k1/(.003+rough*rough*.16));
     float secondary=exp(-k2*k2/(.01+rough*rough*.48));
     float facing=.17+.83*smoothstep(-.45,.82,dot(N,L));
     vec3 tint=mix(vec3(1.),sqrt(diffuseColor.rgb),.37);
     highlights+=directionalLights[i].color*facing*(lobe*.62*tint+secondary*.52*sqrt(diffuseColor.rgb));
    }
    #endif
    outgoingLight=totalDiffuse*.87+totalSpecular*.35+gShine.x*highlights*(.55+strandSeed*.65);
    #include <opaque_fragment>
   `)
 }
 mesh.setLook=(s,color)=>{
  a.set(s.taper,s.wave,width,s.shadow)
  b.set(s.contrast,s.variation,0)
  m.color.set(color)
  const {r,g,b:blue}=m.color,gray=.2126*r+.7152*g+.0722*blue
  m.color.lerp(new T.Color(gray,gray,gray),1-s.saturation)
  m.color.r=Math.max(0,m.color.r);m.color.g=Math.max(0,m.color.g);m.color.b=Math.max(0,m.color.b)
 }
 // GLB viewers do not run the Three.js shader. Bake its displacement and tint.
 mesh.bakeGroom=(geometry,material)=>{
  const {position,gSide,gData}=geometry.attributes
  const rgb=new Float32Array(position.count*3)
  for(let i=0;i<position.count;i+=2){
   const t=gData.getX(i),seed=gData.getY(i)
   const noise=(seed*17.73)%1
   const fly=noise>=1-finish.z*.23?(noise-.45)*Math.sin(t*3.14)*8:0
   const drift=fly+a.y*t*(Math.sin(t*18+seed*31)+.35*Math.sin(t*38+seed*11))*3
   const edge=(seed<=finish.x?finish.w:0)*a.z*(1-a.x*t*t)
   const tone=1+(seed-.5)*b.y*1.35+(t-.5)*b.x*.45
   rgb.fill(Math.max(.06,(.6+.68*noise)*tone*(1-a.w*(1-t)**2*.9)),i*3,i*3+6)
   for(let j=i;j<=i+1;j++){
    const d=drift+(j===i?edge:-edge)
    position.setXYZ(j,position.getX(j)+gSide.getX(j)*d,position.getY(j)+gSide.getY(j)*d,position.getZ(j)+gSide.getZ(j)*d)
   }
  }
  if(geometry.attributes.color){const c=geometry.attributes.color;for(let i=0;i<c.count;i++){rgb[3*i]*=c.getX(i);rgb[3*i+1]*=c.getY(i);rgb[3*i+2]*=c.getZ(i)}}
  // glTF COLOR_0 uses normalized linear values, unlike the live shader.
  for(let i=0;i<rgb.length;i++)rgb[i]=T.MathUtils.clamp(rgb[i],0,1)
  geometry.setAttribute('color',new T.BufferAttribute(rgb,3))
  geometry.computeBoundingBox()
  material.vertexColors=true
 }
}
