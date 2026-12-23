const base='https://cdn.jsdelivr.net/pyodide/v0.29.3/full/'
let boot
async function init(){
  importScripts(base+'pyodide.js')
  const [py,archive]=await Promise.all([loadPyodide({indexURL:base}),fetch('./engine.zip?v=cost1').then(r=>r.arrayBuffer())])
  await py.loadPackage(['pandas','scipy','shapely','pyproj','h5py','requests'],{messageCallback:msg=>postMessage({loading:msg})})
  py.unpackArchive(archive,'zip')
  py.runPython('from browser_engine import run,dumps')
  return py
}
const cancelled=new Set()
let queue=Promise.resolve()
onmessage=({data})=>{
 if(data.abort){cancelled.add(data.abort);return}
 queue=queue.then(()=>processRequest(data))
}
async function processRequest({id,path,payload,bytes}){
 let py
 try{
  py=await (boot??=init())
  py.globals.set('route',path)
  py.globals.set('payload',payload)
  py.globals.set('binary',new Uint8Array(bytes||0))
  py.runPython('answer=run(route,payload,bytes(binary.to_py()))')
  if(path==='/search'){
   while(!cancelled.has(id)){
    const line=py.runPython('dumps(next(answer,None))')
    if(line==='null')break
    postMessage({id,line})
    await new Promise(r=>setTimeout(r,0))
   }
   postMessage({id,done:true})
  }else postMessage({id,line:py.globals.get('answer'),done:true})
 }catch(e){
  console.error(e)
  postMessage({id,error:String(e.message).trim().split('\n').pop()})
 }finally{
  cancelled.delete(id)
  if(py)py.runPython('answer=payload=binary=None')
 }
}
