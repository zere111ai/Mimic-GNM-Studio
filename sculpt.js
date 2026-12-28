// Cache local corrections in rest space, independent of the live expression stream.
export function sculpt(base,params){
 const result=new Float32Array(base.length)
 const p=k=>(params[k]||0)/100
 for(let i=0;i<base.length;i+=3){
  const x=base[i],y=base[i+1],z=base[i+2],a=Math.abs(x)
  const zone=(cx,cy,w,h)=>Math.exp(-1*(((a-cx)/w)**2+((y-cy)/h)**2)**2)
  const eye=zone(31,32,24,17)*Math.min(1,Math.max(0,(z+6)/14))
  const nose=zone(0,-9,22,24)*Math.min(1,Math.max(0,(z-10)/22))
  const lips=zone(0,-39,34,17)
  const jaw=zone(53,-55,31,30),chin=zone(0,-78,32,22)
  result[i]=x*(p('width')*.11*Math.min(1,a/57)**2+p('jaw')*.13*jaw+p('nose')*.18*nose+p('mouth')*.16*lips)*(1-eye)+Math.sign(x)*eye*(4*p('spacing')+.12*(a-31)*p('size'))
  result[i+1]=eye*(4*p('level')+.19*(y-32)*p('size')+.16*(a-31)*p('slant'))-chin*7*p('chin')+lips*(3*p('mouthY')+.22*(y+39)*p('fullness'))
  result[i+2]=nose*6*p('bridge')+chin*5*p('depth')
 }
 return result
}
