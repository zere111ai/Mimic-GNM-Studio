import atlas from './atlas.json'

// The neutral atlas mirrors both eyes. Walk from the inner to the outer corner.
const upper=[133,173,157,158,159,160,161,246,33]
const lower=[133,155,154,153,145,144,163,7,33]
const edge=ids=>ids.map(i=>[Math.abs(atlas.points[i][0]),atlas.points[i][1]])
const top=edge(upper),bottom=edge(lower)
function height(points,x){
 let i=1
 while(i<points.length-1&&points[i][0]<x)i++
 const [a,y]=points[i-1],[b,z]=points[i]
 return y+(z-y)*Math.max(0,Math.min(1,(x-a)/(b-a)))
}

// Replace the photographed eye opening with a continuation of the two lids.
// Only sample outside the eye, so moving the iris never exposes a baked pupil.
export function cleanEyes({width:s,data}){
 const scale=s/204.8,mid=s/2
 const row=y=>(mid-y*scale)
 for(const sign of [-1,1]){
  for(let i=Math.floor(top[0][0]*scale);i<=Math.ceil(top.at(-1)[0]*scale);i++){
   const x=i/scale,col=mid+sign*i
   const a=row(height(top,x)),b=row(height(bottom,x))
   const fade=Math.min(.95*scale,Math.max(0,b-a)*.3)
   if(fade<=0)continue
   const pixel=y=>4*(Math.round(y)*s+col)
   for(let k=0;k<3;k++){
    const sample=(y,d)=>.5*data[pixel(y+d*1.65*scale)+k]+
     .25*(data[pixel(y+d*1.25*scale)+k]+data[pixel(y+d*2.05*scale)+k])
    const up=sample(a,-1),down=sample(b,1)
    for(let j=Math.ceil(a-fade);j<=b+fade;j++){
     const t=Math.min(1,Math.max(0,(j-a)/(b-a)))
     const w=Math.min(1,1+Math.min(j-a,b-j)/fade)
     const p=pixel(j)+k
     data[p]+=(up+(down-up)*t-data[p])*w*w*(3-2*w)
    }
   }
  }
 }
}
