import {readFileSync,writeFileSync,unlinkSync} from 'node:fs'
import {gzipSync} from 'node:zlib'
import {join} from 'node:path'

// Keep raw inputs for development and repack only the release copies.
const headers={'Cross-Origin-Opener-Policy':'same-origin','Cross-Origin-Embedder-Policy':'require-corp'}
export default {server:{headers},preview:{headers},base:'./',build:{target:'esnext'},plugins:[{
 name:'compress-head-assets',apply:'build',
 writeBundle({dir}){
  for(const name of ['identity.bin','face.bin','head.bin','dense.bin',
   'wasm/vision_wasm_internal.wasm','wasm/vision_wasm_nosimd_internal.wasm']){
   const file=join(dir,name)
   let src=readFileSync(file)
   if(name==='face.bin'){
    // Delta code sorted sparse expression indices before gzip.
    const [n,m,lengths]=JSON.parse(readFileSync('face.json','utf8'))
    let offset=n*16+m*9
    for(const length of lengths){
     for(let i=offset+4*(length-1);i>offset;i-=4)
      src.writeUInt32LE(src.readUInt32LE(i)-src.readUInt32LE(i-4),i)
     offset+=length*6
    }
    if(offset!==src.length)throw Error('Face layout mismatch')
   }
   if(name==='identity.bin'){
    const values=new Float32Array(src.buffer,src.byteOffset,src.length/4)
    src=Buffer.from(Int16Array.from(values,v=>{
     if(!(Math.abs(v)<1.9999))throw Error('Identity coefficient out of range')
     return Math.round(v*16384)
    }).buffer)
   }
   writeFileSync(file+'.pack',gzipSync(src,{level:9}))
   unlinkSync(file)
  }
 }
}]}
