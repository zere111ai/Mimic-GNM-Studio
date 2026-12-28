export async function binary(path){
 const response=await fetch(import.meta.env.PROD?path+'.pack':path)
 if(!response.ok)throw Error('Failed to load '+path)
 if(!import.meta.env.PROD)return response.arrayBuffer()
 return new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
}

// Share one selected SIMD or fallback binary across both detector instances.
let vision
export async function visionFiles(resolver){
 if(!vision)vision=resolver.forVisionTasks('./wasm').then(async files=>{
  if(!import.meta.env.PROD)return files
  const data=await binary(files.wasmBinaryPath)
  const wasmBinaryPath=URL.createObjectURL(new Blob([data],{type:'application/wasm'}))
  return {...files,wasmBinaryPath}
 }).catch(error=>{vision=null;throw error})
 return vision
}
