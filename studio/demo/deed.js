// Coordinates are image pixels until the final area calibration. Never upload or persist scans.
const distance=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1])
const cross=([x,y],[u,v],[i,j])=>(u-x)*(j-y)-(v-y)*(i-x)
function intersects(a,b,c,d){
  for(const k of [0,1]){
    if(Math.max(a[k],b[k])<Math.min(c[k],d[k])||Math.max(c[k],d[k])<Math.min(a[k],b[k]))return false
  }
  return cross(a,b,c)*cross(a,b,d)<=0&&cross(c,d,a)*cross(c,d,b)<=0
}
function parcel(points,area,north){
  const n=points.length
  if(n<3)throw Error('แตะมุมแปลงอย่างน้อย 3 จุดตามลำดับรอบแนวเขต')
  let twice=0
  for(let i=0;i<n;i++){
    const a=points[i],b=points[(i+1)%n],c=points[(i+2)%n]
    if(distance(a,b)<.01)throw Error('มีจุดซ้ำกัน กรุณาย้อนจุด')
    if(Math.abs(cross(a,b,c))<1e-6&&distance(a,c)<Math.max(distance(a,b),distance(b,c))){
      throw Error('เส้นแนวเขตย้อนทับกัน กรุณาตรวจจุด')
    }
    for(let j=i+2;j<n;j++){
      if(!i&&j===n-1)continue
      if(intersects(a,b,points[j],points[(j+1)%n]))throw Error('แนวเขตตัดกัน กรุณาย้อนจุดแล้วลากตามขอบแปลง')
    }
    twice+=a[0]*b[1]-a[1]*b[0]
  }
  if(Math.abs(twice)<2)throw Error('แนวเขตไม่มีพื้นที่ กรุณาตรวจตำแหน่งจุด')
  if(!(area>1&&area<=5e7))throw Error('กรอกเนื้อที่รวมมากกว่า 1 ถึง 50,000,000 ตร.ม.')
  const scale=Math.sqrt(2*area/Math.abs(twice))
  const t=north*Math.PI/180,s=Math.sin(t),c=Math.cos(t),[x,y]=points[0]
  const polygon=points.map(([u,v])=>[scale*((u-x)*c+(v-y)*s),scale*((u-x)*s-(v-y)*c)])
  return {polygon,exclusions:[],area}
}

export async function traceDeed(file){
  if(!file||!file.size||file.size>32*1024**2)throw Error('เลือกไฟล์ภาพหรือ PDF ไม่เกิน 32 MB')
  const isPDF=file.type==='application/pdf'||/\.pdf$/i.test(file.name)
  if(!isPDF&&!/^image\/(png|jpeg)$/i.test(file.type)&&!/[.](png|jpe?g)$/i.test(file.name)){
    throw Error('รองรับ JPG, PNG และ PDF')
  }
  const dialog=document.createElement('dialog')
  dialog.className='sf-deed'
  dialog.setAttribute('aria-label','วาดแปลงจากโฉนด')
  dialog.innerHTML=`<style>
    dialog.sf-deed{box-sizing:border-box;width:min(1080px,96vw);max-height:94dvh;padding:16px;color:#193d34;font-size:14px;overflow:auto}
    .sf-deed *{box-sizing:border-box}
    .sf-deed .dd-line{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
    .sf-deed .dd-line b{flex:1;white-space:nowrap}
    .sf-deed button{padding:7px 10px;font-size:13px}
    .sf-deed button:disabled{cursor:default;opacity:.5}
    .sf-deed .dd-grid{display:grid;grid-template-columns:minmax(0,1fr) 275px;gap:16px;margin-top:12px}
    .sf-deed .dd-window{height:clamp(300px,60dvh,780px);overflow:auto;overscroll-behavior:contain;border-radius:12px;background:#e2e9e5;margin:8px 0;display:grid;place-items:safe center}
    .sf-deed canvas{display:block;position:static;background:white;touch-action:pan-x pan-y;cursor:crosshair;max-width:none}
    .sf-deed .dd-area{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px;margin:8px 0}
    .sf-deed input[type=number]{width:100%;min-width:0;padding:7px;font-size:16px}
    .sf-deed .dd-metric{display:block;color:#126553;background:#ecf5f0;font-size:17px;font-weight:700;border-radius:10px;padding:8px}
    .sf-deed .dd-hint{font-size:12px;color:#537064;line-height:1.6;margin:8px 0}
    .sf-deed [role=status]{color:#9b4819;font-size:13px;min-height:22px;margin:10px 0}
    .sf-deed .dd-save{width:100%;padding:10px}
    .sf-deed .dd-arrow{display:inline-block;color:#ab4b14;font-size:24px;line-height:1}
    .sf-deed .dd-cal{display:grid;grid-template-columns:1fr auto auto;align-items:center;gap:10px}
    @media(max-width:730px){
      dialog.sf-deed{padding:10px}
      .sf-deed .dd-grid{grid-template-columns:minmax(0,1fr);gap:6px}
      .sf-deed .dd-window{height:clamp(225px,38dvh,430px)}
      .sf-deed button{padding:6px 8px}
    }
  </style>
  <div class="dd-line"><b>วาดแปลงจากโฉนด</b><button data-cancel>ยกเลิก</button></div>
  <div class="dd-grid">
    <div>
      <div class="dd-line">
        <button data-minus aria-label="ย่อภาพ">−</button><button data-fit>พอดี</button><button data-plus aria-label="ขยายภาพ">＋</button>
        <button data-undo>ย้อนจุด</button><button data-clear>ล้างจุด</button>
        <span data-pages hidden><button data-prev aria-label="หน้าก่อนหน้า">‹</button> <span data-index></span> <button data-next aria-label="หน้าถัดไป">›</button></span>
      </div>
      <div class="dd-window"><canvas hidden aria-label="แตะมุมแปลงตามลำดับ"></canvas></div>
      <div class="dd-line"><b data-count></b><span data-hint>กำลังอ่านไฟล์…</span></div>
    </div>
    <div>
      <b>เนื้อที่ตามโฉนด</b>
      <div class="dd-area">
        <label>ไร่<input type="number" min="0" step="any" placeholder="0"></label>
        <label>งาน<input type="number" min="0" step="any" placeholder="0"></label>
        <label>ตร.ว.<input type="number" min="0" step="any" placeholder="0"></label>
      </div>
      <output class="dd-metric"></output>
      <p class="dd-hint">ภาพต้องได้สัดส่วน สแกนตรง ไม่เอียงจากมุมกล้อง สเกลจะคำนวณจากพื้นที่ที่ระบุ</p>
      <label>ทิศเหนือ วัดตามเข็มจากด้านบนภาพ (°)
        <span class="dd-cal"><input type="number" min="0" max="360" step="any" value="0"><span class="dd-arrow">↑</span><button type="button" data-north>ชี้ทิศเหนือ</button></span>
      </label>
      <p class="dd-hint">ถ้าด้านบนภาพเป็นทิศเหนือ ใช้ 0° หรือกดชี้ทิศเหนือ แล้วแตะโคนและปลายลูกศรเหนือในภาพ</p>
      <div role="status"></div>
      <button class="main dd-save" disabled>ใช้ขอบแปลงนี้</button>
      <p class="dd-hint">อ่านไฟล์ในเบราว์เซอร์เท่านั้น ใช้เฉพาะแนวเขตที่วาด ไม่มีพิกัดภูมิศาสตร์ ต้องตรวจเทียบกับงานรังวัดก่อนใช้งานจริง</p>
    </div>
  </div>`
  const $=selector=>dialog.querySelector(selector)
  const view=$('.dd-window'),canvas=$('canvas'),ctx=canvas.getContext('2d')
  const [rai,ngan,wah,north]=dialog.querySelectorAll('input')
  const status=$('[role=status]'),apply=$('.dd-save')
  const image=document.createElement('canvas')
  let task,pdf,page=1,ready=false,zoom=1,points=[],axis=null,result
  const closed=new Promise(resolve=>dialog.onclose=resolve)
  $('button[data-cancel]').onclick=()=>dialog.close()
  document.body.append(dialog)
  dialog.showModal()

  function draw(){
    if(!ready)return
    const w=canvas.width,h=canvas.height
    const ratio=Math.min(view.clientWidth/w,view.clientHeight/h)*zoom
    if(!ratio)return
    canvas.style.width=w*ratio+'px';canvas.style.height=h*ratio+'px'
    ctx.clearRect(0,0,w,h);ctx.drawImage(image,0,0)
    ctx.lineWidth=2.4/ratio;ctx.lineJoin='round'
    ctx.strokeStyle='#007650';ctx.fillStyle='#00ad8138'
    ctx.beginPath()
    for(const [x,y] of points)ctx.lineTo(x,y)
    if(points.length>=3){ctx.closePath();ctx.fill()}
    ctx.stroke()
    for(const [i,[x,y]] of points.entries()){
      ctx.fillStyle=i?'#04664b':'#c6520e';ctx.strokeStyle='white'
      ctx.beginPath();ctx.arc(x,y,5/ratio,0,Math.PI*2);ctx.fill();ctx.stroke()
    }
    if(axis?.length){
      ctx.fillStyle='#b44013';ctx.beginPath();ctx.arc(...axis[0],7/ratio,0,Math.PI*2);ctx.fill()
    }
  }
  function update(){
    const inputs=[rai,ngan,wah],area=1600*Number(rai.value)+400*Number(ngan.value)+4*Number(wah.value)
    $('output').textContent=area.toLocaleString('th-TH',{maximumFractionDigits:3})+' ตร.ม.'
    $('.dd-arrow').style.transform='rotate('+(Number(north.value)||0)+'deg)'
    $('[data-count]').textContent=points.length+' จุด'
    $('[data-undo]').disabled=!points.length||!!axis
    $('[data-clear]').disabled=!points.length||!!axis
    $('[data-north]').setAttribute('aria-pressed',String(!!axis))
    $('[data-north]').disabled=!ready
    $('[data-hint]').textContent=!ready?'กำลังอ่านไฟล์…':axis?(axis.length?'แตะปลายลูกศรเหนือ':'แตะโคนลูกศรเหนือ'):'แตะตามแนวเขต ระบบปิดรูปให้อัตโนมัติ'
    $('[data-prev]').disabled=!ready||!!points.length||page<=1
    $('[data-next]').disabled=!ready||!!points.length||page>=pdf?.numPages
    apply.disabled=true;result=null
    status.textContent=''
    if(!ready||axis)return
    try{
      if(north.value===''||!north.validity.valid)throw Error('กรอกทิศเหนือ 0–360°')
      if(inputs.some(el=>!el.validity.valid))throw Error('กรอกเนื้อที่เป็นตัวเลขไม่ติดลบ')
      result=parcel(points,area,+north.value)
      apply.disabled=false
    }catch(e){status.textContent=e.message}
  }
  function redraw(){draw();update()}
  function magnify(factor){
    if(!ready)return
    const x=(view.scrollLeft+view.clientWidth/2)/Math.max(view.clientWidth,canvas.clientWidth)
    const y=(view.scrollTop+view.clientHeight/2)/Math.max(view.clientHeight,canvas.clientHeight)
    zoom=Math.min(10,Math.max(1,zoom*factor));draw()
    view.scrollLeft=x*canvas.clientWidth-view.clientWidth/2
    view.scrollTop=y*canvas.clientHeight-view.clientHeight/2
  }
  $('[data-plus]').onclick=()=>magnify(1.5)
  $('[data-minus]').onclick=()=>magnify(1/1.5)
  $('[data-fit]').onclick=()=>magnify(0)
  $('[data-undo]').onclick=()=>{points.pop();redraw()}
  $('[data-clear]').onclick=()=>{points=[];redraw()}
  $('[data-north]').onclick=()=>{axis=axis?null:[];redraw()}
  for(const el of [rai,ngan,wah,north])el.oninput=update
  canvas.onclick=e=>{
    if(!ready||e.detail>1)return
    const r=canvas.getBoundingClientRect()
    const p=[(e.clientX-r.left)*canvas.width/r.width,(e.clientY-r.top)*canvas.height/r.height]
    if(axis){
      if(!axis.length)axis.push(p)
      else{
        if(distance(p,axis[0])*r.width/canvas.width<5){status.textContent='สองจุดใกล้กันเกินไป เลือกปลายลูกศรให้ไกลขึ้น';return}
        const [x,y]=axis[0]
        north.value=((Math.atan2(p[0]-x,y-p[1])*180/Math.PI+360)%360).toFixed(2)
        axis=null
      }
    }else{
      if(points.length>=1500){status.textContent='รองรับสูงสุด 1,500 จุด';return}
      if(points.length>=3&&distance(p,points[0])*r.width/canvas.width<4)return
      points.push(p)
    }
    redraw()
  }
  let accepted
  apply.onclick=()=>{if(result){accepted=result;dialog.close()}}
  const observer=new ResizeObserver(draw)
  observer.observe(view)
  function size(w,h){
    image.width=canvas.width=Math.max(1,Math.ceil(w))
    image.height=canvas.height=Math.max(1,Math.ceil(h))
  }
  async function renderPage(number){
    ready=false;axis=null;update()
    const sheet=await pdf.getPage(number)
    const original=sheet.getViewport({scale:1})
    const viewport=sheet.getViewport({scale:Math.min(4,4096/Math.max(original.width,original.height))})
    size(viewport.width,viewport.height)
    await sheet.render({canvasContext:image.getContext('2d'),viewport}).promise
    sheet.cleanup()
    page=number;zoom=1;ready=true;canvas.hidden=false
    $('[data-index]').textContent=page+' / '+pdf.numPages
    redraw()
  }
  const failed=()=>{if(dialog.open){ready=false;update();status.textContent='เปิดไฟล์ไม่ได้ โปรดใช้ JPG, PNG หรือ PDF ที่ไม่ใส่รหัสผ่าน'}}
  $('[data-prev]').onclick=()=>renderPage(page-1).catch(failed)
  $('[data-next]').onclick=()=>renderPage(page+1).catch(failed)
  async function load(){
    update()
    if(isPDF){
      const path='./pdf.mjs'
      const lib=await import(path)
      lib.GlobalWorkerOptions.workerSrc='./pdf.worker.min.mjs'
      const data=await file.arrayBuffer()
      if(!dialog.open)return
      task=lib.getDocument({data,isEvalSupported:false,enableXfa:false,disableAutoFetch:true})
      pdf=await task.promise
      $('[data-pages]').hidden=pdf.numPages<2
      await renderPage(1)
    }else{
      const bitmap=await createImageBitmap(file)
      try{
        if(!dialog.open)return
        const scale=Math.min(1,4096/Math.max(bitmap.width,bitmap.height))
        size(bitmap.width*scale,bitmap.height*scale)
        image.getContext('2d').drawImage(bitmap,0,0,image.width,image.height)
      }finally{bitmap.close()}
      ready=true;canvas.hidden=false;redraw()
    }
  }
  load().catch(failed)
  await closed
  observer.disconnect()
  dialog.remove()
  task?.destroy().catch(()=>{})
  if(!accepted)throw Error('ยกเลิกการวาดแปลง')
  return accepted
}
