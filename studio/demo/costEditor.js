// Initial project costs. The quantity of installed equipment follows the layout.
const catalog=[
 ['cost','ราคาเหมาระบบพร้อมติดตั้ง','panel',22],
 ['panelCost','ค่าแผงเพิ่ม','panel',0],['mountCost','โครงยึดแผงเพิ่ม','panel',0],
 ['inverterCost','เครื่องแปลงไฟเพิ่ม','panel',0],['installCost','ค่าติดตั้งเพิ่ม','panel',0],
 ['trackerCost','โครงหมุนเพิ่ม','tracker',3],['motorCost','มอเตอร์','motor',10000],
 ['seasonalStructure','โครงปรับฤดูเพิ่ม','season',0],['landCost','ที่ดิน','once',0],
 ['civilFixed','งานโยธาและถนน','once',0],['electricalCost','ระบบไฟฟ้า','once',0],
 ['gridCost','เชื่อมต่อระบบไฟ','once',0],['financePct','ค่าจัดหาเงิน','percent',0]
]
const money=x=>x.toLocaleString('en-US',{maximumFractionDigits:2})+' บาท'
export function editCosts(data,save,demo){
 const {p,s}=data
 const fields=catalog.filter(([,label,type])=>type==='season'?s.kind==='seasonal':['tracker','motor'].includes(type)?s.motors>0:true)
 const dialog=document.createElement('dialog')
 dialog.id='costEditor';dialog.setAttribute('aria-labelledby','costTitle')
 dialog.innerHTML=`<form>
 <div class="sticky row"><h2 id="costTitle">แก้ไขต้นทุน</h2><em></em><button type="button" id="cancelCosts">ยกเลิก</button></div>
 <fieldset><p>ผังนี้มี <b>${s.panels.toLocaleString('en-US')} แผง</b> แผงละ ${p.wp} วัตต์${s.motors?' · มอเตอร์ '+s.motors+' ตัว':''} จำนวนอุปกรณ์คำนวณจากผัง</p>
 <small>ราคาเหมารวมค่าติดตั้งแล้ว บวกเฉพาะรายการที่อยู่นอกราคาเหมา หากแยกราคาทุกส่วนให้ลบราคาเหมาออกก่อน</small>
 <div id="costLines"></div>
 <div class="row costAdd"><select id="costType" aria-label="ประเภทรายการ"></select><button type="button" id="addCost">＋ เพิ่มรายการ</button></div>
 <p><button type="button" id="restoreCost">คืนราคาตั้งต้น</button></p>
 <small>รายการเพิ่มเองคิดครั้งเดียวทั้งโครงการ ใช้ราคาเดียวกันทุกผังจนกว่าจะรีเฟรช รายการที่ลบจะไม่รวมในยอดใหม่</small>
 </fieldset>
 <div class="costFooter"><div class="row"><div><small>ลงทุนรวมตามผังนี้</small><output id="previewTotal"></output></div><em></em><button id="saveCosts" class="main">บันทึกและคำนวณ</button></div>
 <small id="costDelta"></small><p role="status" id="costError"></p></div></form>`
 document.body.append(dialog)
 const $=id=>dialog.querySelector('#'+id),form=dialog.querySelector('form'),box=$('costLines'),select=$('costType')
 const panel=t=>['panel','tracker','season'].includes(t)
 let busy=false,restore=false
 function refreshOptions(){
  select.replaceChildren(new Option('กำหนดชื่อเอง','custom'))
  for(const [k,label] of fields)if(!box.querySelector('[data-key="'+k+'"]'))select.add(new Option(label,k))
 }
 function add(key,item,customFocus=false){
  const custom=key==='custom'
  const [,label,type]=fields.find(f=>f[0]===key)||['','','custom']
  const r=document.createElement('div')
  r.className='costRow';r.dataset.key=key;r.dataset.type=type
  const qty=panel(type)?s.panels:type==='motor'?s.motors:1
  const unit=panel(type)?'บาท/แผง':type==='motor'?'บาท/ตัว':type==='percent'?'% ของยอดก่อนจัดหาเงิน':custom?'บาท/หน่วย':'บาททั้งโครงการ'
  r.innerHTML=`<div class="row costName">${custom?'<input class="itemName" required maxlength="80" aria-label="ชื่อรายการ" placeholder="เช่น ค่ารั้วรอบแปลง">':'<b>'+label+'</b>'}<em></em><button type="button" class="deleteCost">ลบ</button></div>
   <div class="costCalc">${custom?'<label>จำนวน<input class="quantity" type="number" inputmode="decimal" min="0.000001" max="1000000000" step="any" required></label>':'<span>'+ (qty!==1||panel(type)||type==='motor'?qty.toLocaleString('en-US')+(type==='motor'?' ตัว':' แผง'):type==='percent'?'อัตรา':'1 รายการ')+'</span>'}
   <span>${type==='percent'?'':'×'}</span><label>${unit}<input class="unitPrice" type="number" inputmode="decimal" min="0" max="${type==='percent'?100:type==='motor'?1e9:panel(type)?10000*p.wp:1e13}" step="any" required></label>
   <b class="lineTotal"></b></div>`
  if(custom){r.querySelector('.itemName').value=item.name;r.querySelector('.quantity').value=item.quantity}
  const input=r.querySelector('.unitPrice')
  input.value=custom?item.price:panel(type)?Number((item*p.wp).toFixed(8)):item
  input.setAttribute('aria-label',(custom?'รายการเพิ่ม':label)+' '+unit)
  r.querySelector('.deleteCost').onclick=()=>{r.remove();refreshOptions();preview()}
  box.append(r)
  if(customFocus){refreshOptions();preview();r.scrollIntoView({block:'center'});r.querySelector('input').focus({preventScroll:true})}
 }
 function fill(defaults){
  restore=defaults
  box.replaceChildren()
  for(const [key,,type,base] of fields){
   const v=defaults?base:p[key]
   if(v||(!defaults&&key==='cost'&&p.cost===0&&!p.changedCosts))add(key,v)
  }
  if(!defaults)for(const x of p.extraCosts||[])add('custom',x)
  refreshOptions();preview()
 }
 function preview(){
  const patch={extraCosts:[],changedCosts:true}
  if(restore)for(const [key,,,base] of catalog)patch[key]=base
  for(const [key] of fields)patch[key]=0
  let before=0,shared=0,fee
  for(const row of box.children){
   const {type,key}=row.dataset
   const val=+row.querySelector('.unitPrice').value
   const qty=panel(type)?s.panels:type==='motor'?s.motors:type==='custom'?+row.querySelector('.quantity').value:1
   if(type==='custom'){
    const name=row.querySelector('.itemName')
    name.setCustomValidity(name.value.trim()?'':'กรุณาใส่ชื่อรายการ')
    patch.extraCosts.push({name:name.value.trim(),quantity:qty,price:val})
   }else patch[key]=panel(type)?val/p.wp:val
   if(type==='percent'){fee=row;continue}
   before+=val*qty
   if(['panel','once','custom'].includes(type))shared+=val*qty
   row.querySelector('.lineTotal').textContent=money(val*qty)
  }
  const amount=before*(1+patch.financePct/100)
  if(fee)fee.querySelector('.lineTotal').textContent=money(before*patch.financePct/100)
  $('previewTotal').textContent=money(amount)
  const delta=amount-s.capex
  $('costDelta').textContent='เดิม '+money(s.capex)+(Math.abs(delta)<.005?' · ยอดเท่าเดิม':(delta>0?' · เพิ่ม ':' · ลด ')+money(Math.abs(delta)))+(p.budget&&amount>p.budget?' · เกินงบ ระบบจะลองลดจำนวนโต๊ะ':'')
  $('costError').textContent=''
  return {patch,amount,shared}
 }
 function lock(value){
  busy=value
  dialog.querySelector('fieldset').disabled=$('saveCosts').disabled=$('cancelCosts').disabled=value
 }
 form.oninput=preview
 $('addCost').onclick=()=>add(select.value,select.value==='custom'?{name:'',quantity:1,price:0}:0,true)
 $('restoreCost').onclick=()=>fill(true)
 $('cancelCosts').onclick=()=>dialog.close()
 dialog.oncancel=e=>{if(busy)e.preventDefault()}
 dialog.onclose=()=>dialog.remove()
 form.onsubmit=async e=>{
  e.preventDefault()
  if(busy)return
  const {patch,amount,shared}=preview()
  if(!form.reportValidity())return
  if(!(amount>0)){$('costError').textContent='กรุณาใส่ต้นทุนรวมมากกว่า 0 บาท';return}
  if(demo&&!shared){
   $('costError').textContent='เพิ่มต้นทุนที่ใช้ร่วมกันทุกผัง เช่น ค่าแผง เพื่อให้เปรียบเทียบกับแบบคงที่ได้';return
  }
  lock(true)
  $('costError').textContent=demo?'กำลังคำนวณผลตอบแทนและจัดอันดับใหม่ ครั้งแรกอาจใช้เวลาสักครู่…':'กำลังปรับผังและคำนวณผลตอบแทน…'
  try{await save(patch);dialog.close()}catch(err){lock(false);$('costError').textContent=err.message}
 }
 fill(false)
 dialog.showModal()
}
