const worker=new Worker('./engine.js?v=cost1')
let nextId=0
const pending=new Map()
const state=document.getElementById('engineStatus')||document.createElement('span')
worker.onmessage=({data})=>{
 if(data.loading){state.textContent='กำลังโหลดชุดคำนวณ Python และข้อมูลสาธิต… ครั้งแรกอาจใช้เวลาหลายนาที';return}
 const call=pending.get(data.id)
 if(!call)return
 if(data.error){
   const err=Error(data.error.replace(/^ValueError: /,''))
   if(!ready)state.textContent='โหลดตัวคำนวณไม่สำเร็จ ตรวจการเชื่อมต่อแล้วรีเฟรช · '+err.message
   call.reject(err);pending.delete(data.id);return
 }
 if(data.line)call.send(data.line)
 if(data.done){call.close?.();pending.delete(data.id)}
}
worker.onerror=()=>{
 state.textContent='ไม่สามารถเริ่มตัวคำนวณได้ กรุณาเปิดเว็บใหม่'
 for(const call of pending.values())call.reject(Error(state.textContent))
 pending.clear()
}
let ready=false
export async function localApi(url,body){
 const [path,query]=url.split('?')
 let bytes
 if(body instanceof File){
   if(!body.size||body.size>32*1024**2)throw Error('ขนาดไฟล์ต้องไม่เกิน 32 MB')
   bytes=await body.arrayBuffer()
   body=Object.fromEntries(new URLSearchParams(query))
 }
 const id=++nextId
 return new Promise((resolve,reject)=>{
   pending.set(id,{send:x=>resolve(JSON.parse(x)),reject})
   worker.postMessage({id,path,payload:JSON.stringify(body||{}),bytes},bytes?[bytes]:[])
 })
}
export function localSearch(path,{body,signal}){
 const id=++nextId, enc=new TextEncoder()
 return new Response(new ReadableStream({
   start(controller){
    pending.set(id,{send:x=>controller.enqueue(enc.encode(x+'\n')),reject:e=>controller.error(e),close:()=>controller.close()})
    signal.addEventListener('abort',()=>{
     if(!pending.delete(id))return
     worker.postMessage({abort:id})
     controller.error(new DOMException('Cancelled','AbortError'))
    },{once:true})
    worker.postMessage({id,path,payload:body})
   }
 }))
}
localApi('/config').then(()=>{
 ready=true
 state.textContent='พร้อมคำนวณในเบราว์เซอร์ · ไฟล์ที่เลือกอยู่ในอุปกรณ์นี้'
}).catch(()=>{})

