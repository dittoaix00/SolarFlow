import {scene} from './optScene'
import {editCosts} from './costEditor'
import {plan} from './optPlan'
import {graphs} from './optGraphs'
import {goalOptions,explainMetrics,explainFields,graphMoney,compareMoney,explainBudget,describeGoal,goalResult} from './guide'
const $=id=>document.getElementById(id), all=s=>[...document.querySelectorAll(s)]
const n=(x,d=0)=>Number.isFinite(x)?x.toLocaleString('en-US',{maximumFractionDigits:d,minimumFractionDigits:d}):'—'
const cash=x=>n(x/1e6,2), pay=x=>x==null?'ไม่คืนทุน':n(x,2),esc=x=>String(x).replaceAll('&','&amp;').replaceAll('<','&lt;')
const kinds={south:'คงที่ · ใต้',north:'คงที่ · เหนือ',east:'คงที่ · ตะวันออก',west:'คงที่ · ตะวันตก',eastwest:'หลังชนกัน E–W',custom:'คงที่ · กำหนดทิศ',seasonal:'ปรับตามฤดู',single:'แกนเดียวต่อเนื่อง',step3:'แกนเดียว 3 ขั้น',step5:'แกนเดียว 5 ขั้น',step7:'แกนเดียว 7 ขั้น',dual:'สองแกน'}
const objectives={score:'สมดุล',viable:'ไฟสูงสุดที่ผ่านเกณฑ์การเงิน',annual:'ไฟสูงสุด',density:'ไฟต่อไร่สูงสุด',eff:'ไฟต่อบาทสูงสุด',capex:'ลงทุนต่ำสุด',npv:'NPV สูงสุด',irr:'IRR สูงสุด',lcoe:'LCOE ต่ำสุด',payback:'คืนทุนเร็วสุด',conservative:'NPV กรณีระมัดระวังสูงสุด'}
const options=obj=>Object.entries(obj).map(([k,v])=>'<option value="'+k+'">'+v+'</option>').join('')
const tag=x=>kinds[x.kind]+' · '+x.pitch+' ม. · '+(x.kind==='seasonal'?[p.summerTilt,p.rainTilt,p.winterTilt].join('/')+'°':x.motors?'หมุน':x.tilt+'°')+' · '+x.rows+'×'+x.cols
const param=x=>Object.fromEntries(['pitch','tilt','azimuth','kind','rows','cols'].map(k=>[k,x[k]]))
let data,config,p,q,results,choice,dispose,task,timer,delay,version=0,show=false
function tip(t){clearTimeout(timer);$('tip').textContent=t;$('tip').hidden=false;timer=setTimeout(()=>$('tip').hidden=true,4000)}
const drawing=plan($('plan'),tip)
function status(t,bad=false){$('status').textContent=t;$('status').className=bad?'bad':''}
function mode(on){
 if(!data)return
 dispose?.();dispose=null;show=on
 $('three').hidden=!on;$('plan').hidden=on
 for(const k of ['wires','zoom','heat'])$(k).hidden=on
 $('flat').setAttribute('aria-pressed',!on);$('model').setAttribute('aria-pressed',on)
 if(on){
  dispose=scene($('three'),data.p,data.g,data.s)
  if(!$('three').querySelector('canvas')){tip('ต้องเปิด WebGL 2 เพื่อดูภาพ 3D');mode(false)}
 }else drawing.set(data,data.p,true)
 $('context').textContent=show?'ลากหมุน · เลื่อนเวลาเพื่อดูเงา':'เลือกโต๊ะเพื่อดูรายละเอียด'
}
$('flat').onclick=()=>mode(false);$('model').onclick=()=>mode(true)
$('in').onclick=()=>drawing.scale(1.25);$('out').onclick=()=>drawing.scale(.8);$('fit').onclick=drawing.fit
$('heat').onchange=e=>{drawing.layers.heat=e.target.value;drawing.draw()}
$('wires').onclick=()=>{drawing.layers.electric=!drawing.layers.electric;$('wires').setAttribute('aria-pressed',drawing.layers.electric);drawing.draw();if(!data.s.electrical.routingValid)tip('จัดเส้นทางสายไม่ครบ')}
$('screen').onclick=()=>document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen()
$('print').onclick=()=>{let was=show;mode(false);window.print();if(was)mode(true)}
$('close').onclick=()=>$('summary').close()
$('dismiss').onclick=()=>$('settings').close()
const input=(id,label,val,type='number')=>'<label>'+label+'<input id="'+id+'" type="'+type+'" step="any" value="'+val+'"></label>'
const pick=(id,label,values)=>'<label>'+label+'<select id="'+id+'">'+options(values)+'</select></label>'
function controls(){
 $('controls').innerHTML=pick('kind','ระบบติดตั้ง',kinds)+pick('comparison','เปรียบเทียบ',{land:'พื้นที่เดียวกัน',budget:'เพดานงบเดียวกัน',capacity:'กำลังเท่ากัน'})+
 ['pitch','tilt'].map((k,i)=>'<div>'+input(k,i?'มุมเอียงคงที่ °':'ระยะแถว Pitch (ม.)',p[k])+'<input aria-label="'+k+'" type="range" min="'+(i?0:1)+'" max="'+(i?80:15)+'" step="'+(i?1:.1)+'" id="'+k+'Bar" value="'+p[k]+'"></div>').join('')+
 input('azimuth','ทิศ ° จากเหนือ ↻',p.azimuth)+input('gap','ทางซ่อมขั้นต่ำ (ม.)',p.gap)+input('budget','งบบาท · 0 ไม่จำกัด',p.budget)+input('capacityTarget','เป้า kWp · เมื่อเท่ากัน',p.capacity)
 explainBudget(()=>data)
 sync()
 $('controls').oninput=e=>{
  const el=e.target,k=el.id.replace('Bar','').replace('capacityTarget','capacity')
  if(el.value==='')return
  p[k]=el.tagName==='SELECT'?el.value:+el.value
  if(k==='azimuth'&&['south','north','east','west'].includes(p.kind))p.kind='custom'
  if(k==='kind'){p.azimuth=({south:180,north:0,east:90,west:270,eastwest:90})[p.kind]??180}
  if(k==='pitch'||k==='tilt')$(el.id.endsWith('Bar')?k:k+'Bar').value=p[k]
  if(['kind','comparison'].includes(k))sync()
  if(k==='azimuth')$('kind').value=p.kind
  invalidate();delay=setTimeout(()=>detail(),300)
 }
}
function sync(){
 for(let k of ['pitch','tilt','azimuth','gap','budget','kind','comparison'])$(k).value=p[k]
 $('capacityTarget').value=p.capacity
 $('capacityTarget').disabled=p.comparison!=='capacity'
 for(let k of ['pitch','tilt'])$(k+'Bar').value=p[k]
 $('azimuth').disabled=['eastwest','dual'].includes(p.kind)
 $('tilt').disabled=$('tiltBar').disabled=['seasonal','single','step3','step5','step7','dual'].includes(p.kind)
}
function invalidate(){version++;clearTimeout(delay);task?.abort();results=choice=null;$('pick').hidden=true}
const group=(name,body,open=false)=>'<details '+(open?'open':'')+'><summary>'+name+'</summary>'+body+'</details>'
function settings(searchOnly=false){
 const fieldset=obj=>'<div class="fields">'+Object.entries(obj).map(([k,v])=>input('f_'+k,v,p[k],k.endsWith('Start')?'text':'number')).join('')+'</div>'
 const checks=obj=>'<div class="row">'+Object.entries(obj).map(([k,v])=>'<label><input id="f_'+k+'" type="checkbox" '+(p[k]?'checked':'')+'>'+v+'</label>').join('')+'</div>'
 const search='<p>ทดสอบทุกค่าบนกริด สูงสุด 30,000 แบบต่อรอบ · เลือกกำหนดทิศเพื่อไล่มุม Azimuth</p><div class="row">'+Object.entries(kinds).map(([k,v])=>'<label><input type="checkbox" name="kind" value="'+k+'" '+(q.kinds.includes(k)?'checked':'')+'>'+v+'</label>').join('')+'</div>'+
 Object.entries({pitches:'Pitch ม.',tilts:'Tilt °',azimuths:'Azimuth °'}).map(([k,v])=>'<div class="fields">'+['เริ่ม','ถึง','ขั้น'].map((l,i)=>input(k+i,v+' '+l,q[k][i])).join('')+'</div>').join('')+
 input('tables','โต๊ะที่ค้นหา แถว × คอลัมน์ คั่นด้วยจุลภาค',q.tables.map(t=>t.join('x')).join(', '),'text')+
 '<p>คะแนนสมดุลปรับแต่ละด้านเป็น 0–1 ในชุดนี้ ให้ค่าสูงกับไฟและ NPV มาก ต้นทุนต่ำ แล้วเฉลี่ยตามน้ำหนัก</p><div class="fields">'+['ไฟสุทธิ','NPV','LCOE','CAPEX','NPV ระมัดระวัง'].map((l,i)=>input('w'+i,l,q.weights[i])).join('')+'</div>'
 $('settingsBody').innerHTML=group('พิกัดและนำเข้าข้อมูล',fieldset({lat:'ละติจูด',lon:'ลองจิจูด'})+'<p>นำเข้าขอบแปลงแรกพร้อมช่องเว้น แล้วเลือกอากาศที่ตรงพิกัด ใช้เวลาท้องถิ่น UTC+7 ข้อมูลอยู่ในหน่วยความจำเครื่องนี้</p><label>ขอบเขต KML / KMZ / GeoJSON<input type="file" id="land" accept=".kml,.kmz,.geojson,.json"></label><label>ระดับดิน CSV x,y,z (เมตรในระบบเดียวกัน)<input type="file" id="terrain" accept=".csv"></label><label>PVGIS TMY JSON หรือข้อมูลรายปี JSON ตามคู่มือ<input type="file" id="weather" accept=".json"></label>',!searchOnly)+
 group('ช่วงค้นหาและน้ำหนัก',search,searchOnly)+
 group('แปลงและอุปกรณ์',fieldset({rows:'แถวต่อโต๊ะ',cols:'คอลัมน์ต่อโต๊ะ',wp:'แผง Wp',panelWidth:'กว้าง ม.',panelLength:'ยาว ม.',clearance:'ขอบต่ำสุด ม.',tableGap:'ห่างข้างโต๊ะ ม.',mechanicalGap:'เผื่อเคลื่อน ม.',ratio:'DC/AC',setback:'ร่น ม.',road:'ถนน ม.',roadOffset:'เลื่อนถนน ม.',padArea:'ลานไฟฟ้า ตร.ม.',drainWidth:'ระบายข้างละ ม.',maxSlope:'ชันสูงสุด %',floodLevel:'ระดับน้ำ ม.'})+checks({avoidSteep:'กันพื้นที่ชัน',avoidFlood:'กันพื้นที่น้ำท่วม'})+pick('orientation','จัดวาง',{portrait:'แนวตั้ง',landscape:'แนวนอน'}))+
 group('การเงินและเกณฑ์ผ่าน', '<p>Estimated Cost · ราคาฐานรวมบวกค่าเพิ่ม ระวังคิดซ้ำ ยังไม่มีใบเสนอราคา ค่าโครงและแรงงานปรับฤดูเริ่มที่ 0 รอกรอกส่วนเพิ่ม</p>'+fieldset(Object.fromEntries(Object.entries(config.fields).map(([k,v])=>[k,v[0]]))))+
 group('ฤดูและระบบติดตาม',fieldset({summerStart:'เริ่มร้อน MM-DD',rainStart:'เริ่มฝน MM-DD',winterStart:'เริ่มหนาว MM-DD',summerTilt:'เอียงร้อน °',rainTilt:'เอียงฝน °',winterTilt:'เอียงหนาว °',summerWeight:'น้ำหนักร้อน',rainWeight:'น้ำหนักฝน',winterWeight:'น้ำหนักหนาว',maxAngle:'ขีดจำกัดหมุน °',shared:'โต๊ะต่อมอเตอร์',windStow:'พักเมื่อลม m/s',stowAngle:'มุมพัก °',trackingAvailability:'พร้อมหมุน %',downtime:'ขัดข้องเพิ่มเติม %',motorWh:'Wh/มอเตอร์/วัน',auxKw:'โหลดเสริม kW'})+checks({backtrack:'Backtracking'}))+
 group('แสงและการสูญเสีย',fieldset({availability:'ระบบพร้อม %',curtailment:'จำกัดส่งออก %',albedo:'Albedo 0–1',bifaciality:'ตอบสนองด้านหลัง %',iam:'IAM b₀',soiling:'ฝุ่น %',mismatch:'Mismatch %',dcLoss:'สูญเสีย DC %',acLoss:'สูญเสีย AC %',inverterEfficiency:'ประสิทธิภาพอินเวอร์เตอร์ %',powerCoeff:'กำลัง %/°C'}))+'<p id="issue" class="bad"></p>'
 explainFields(data,config.fields)
 $('orientation').value=p.orientation
 $('settings').showModal();$('settings').scrollTop=0
}
$('setup').onclick=()=>settings();$('bounds').onclick=()=>settings(true)
async function api(url,body){
 const r=await fetch(url,body?{method:'POST',body:body instanceof File?body:JSON.stringify(body),headers:body instanceof File?{}:{'Content-Type':'application/json'}}:{})
 const obj=await r.json()
 if(obj.error)throw Error(obj.error)
 return obj
}
$('apply').onclick=async()=>{
 try{
 $('apply').disabled=true
 const a={...p,orientation:$('orientation').value}
 for(const e of all('[id^="f_"]')){
  if(e.type!=='checkbox'&&!e.value.trim())throw Error('กรุณากรอกข้อมูลให้ครบ')
  a[e.id.slice(2)]=e.type==='checkbox'?e.checked:e.type==='number'?+e.value:e.value
 }
 if([a.summerWeight,a.rainWeight,a.winterWeight].some(v=>v<0||v>1))throw Error('ระบุน้ำหนักฤดูในช่วง 0–1')
 let b={kinds:all('input[name=kind]:checked').map(e=>e.value),weights:Array.from({length:5},(_,i)=>+$('w'+i).value),tables:$('tables').value.split(',').map(v=>v.trim().split(/[x×]/i).map(Number))}
 if(!b.kinds.length||b.tables.some(t=>t.length!==2||t.some(x=>!Number.isInteger(x)||x<1)))throw Error('เลือกอย่างน้อยหนึ่งระบบ และใส่ขนาดโต๊ะ เช่น 2x10')
 for(const k of ['pitches','tilts','azimuths'])b[k]=[0,1,2].map(i=>+$(k+i).value)
 for(const k of ['land','terrain','weather']){
  const file=$(k).files[0];if(!file)continue
  if(k==='land'){delete a.terrain;delete a.origin;delete a.weatherId}
  Object.assign(a,await api('/'+k+'?name='+encodeURIComponent(file.name)+'&lat='+a.lat+'&lon='+a.lon,file))
 }
 if((a.rows!==p.rows||a.cols!==p.cols)&&!b.tables.some(([r,c])=>r===a.rows&&c===a.cols))b.tables.push([a.rows,a.cols])
 invalidate();p=a;q=b;$('settings').close();sync();detail()
 }catch(e){$('issue').textContent=e.message;$('issue').scrollIntoView()}finally{$('apply').disabled=false}
}

async function applyCosts(patch){
 const next={...p,...patch}
 const updated=await api('/detail',{p:next})
 const hadSearch=!!results
 invalidate()
 data=updated;p=next;sync();render()
 status('ใช้ต้นทุนใหม่แล้ว'+(hadSearch?' · กด Find Optimal Layout เพื่อจัดอันดับใหม่':''))
}
function render(){
 const {g,s,meta}=data
 $('editCosts').onclick=()=>editCosts(data,applyCosts,!!results?.files)
 $('editCosts').textContent=p.changedCosts?'แก้ไขต้นทุน · ใช้ราคาที่ปรับแล้ว':'แก้ไขต้นทุน / เพิ่มรายการ'
 $('title').textContent=n(s.rai,2)+' ไร่ · '+n(g.area)+' ตร.ม.'
 document.querySelector('.badge').textContent=p.polygon?'แปลงนำเข้า':'แปลงสมมติ'
 $('info').textContent=p.wp+' Wp · '+tag(s)+' · '+(s.kind==='dual'?'ตามดวงอาทิตย์':s.kind==='eastwest'?'90° / 270°':s.motors?'แนวแกน '+((s.azimuth+180)%360)+'°':'ทิศ '+s.azimuth+'°')
 $('capacity').innerHTML=n(s.dc/1000,3)+' <span>MWp</span> <small> / '+n(s.ac)+' kW AC</small>'
 $('count').textContent=n(s.panels)+' แผง · '+s.tables+' โต๊ะ · '+s.rowCount+' แถว · ช่องว่าง '+n(s.clearGap,3)+' ม.'
 $('values').innerHTML=[['ไฟสุทธิปีแรก MWh',n(s.annual/1000,1)],['ลงทุน (ล้านบาท)',cash(s.capex)],['คืนทุน (ปี)',pay(s.payback)],['ผลตอบแทน IRR %',n(s.irr,2)],['NPV (ล้านบาท)',cash(s.npv)],['ต้นทุน บาท/หน่วย',n(s.lcoe,3)],['ขายไฟปีแรก (บาท)',n(s.revenue)],['สุทธิปีแรก (บาท)',n(s.cash)]].map(([l,v])=>'<div><small>'+l+'</small><b>'+v+'</b></div>').join('')
 explainMetrics(data,objectives,q.weights,results,choice)
 $('chart').innerHTML=s.monthly.map((v,i)=>'<div title="'+n(v/1000,2)+' MWh" style="height:'+Math.max(0,100*v/Math.max(...s.monthly))+'%"><span>'+(i+1)+'</span></div>').join('')
 $('facts').innerHTML='<p>GCR '+n(100*s.gcr,1)+'% · ใช้พื้นที่กรอบโต๊ะ '+n(s.utilization,1)+'% · เงาลดไฟ '+n(s.shade,2)+'%</p><p>'+n(s.density)+' kWh/ไร่ · '+n(s.annual/s.panels)+' kWh/แผง · '+n(s.annual/s.dc)+' kWh/kWp · '+n(s.annual/g.area,1)+' kWh/ตร.ม. · '+n(s.eff)+' kWh/ล้านบาท</p><p>ไฟก่อนหักโหลด '+n(s.gross)+' kWh · มอเตอร์ '+n(s.motor)+' · โหลดเสริม '+n(s.aux)+' kWh/ปี</p>'+
 '<p class="muted">Historical Data · '+esc(meta.source)+' '+esc(meta.radiationDb||'')+' · '+meta.lat+'°, '+meta.lon+'° · '+(p.weatherId?esc(meta.sourceYears.join(', ')):'2005–2023 / TMY')+' · '+s.interval+' นาที<br>Simulated Result · pvlib / Faiman / PVWatts DC · '+n(s.hourly.length)+' ชม. · UTC+7</p>'+
 '<p class="muted">'+[...g.warnings,...s.warnings].map(esc).join(' · ')+'</p>'
 if(results){
  $('pick').hidden=false
  const best=results.items[results.winners.annual],base=results.base
  $('goalResult').textContent=goalResult($('goal').value,s,choice)
  const notes=[],delta=best.annual-s.annual
  if(choice?.eligible===false)notes.push('ไม่ผ่านเกณฑ์การเงิน')
  if(choice?.decision&&!choice.decision.go)notes.push(...choice.decision.reasons)
  if(delta>0.5)notes.push('ผลิตไฟน้อยกว่าแบบที่ให้ไฟสูงสุด '+n(delta)+' หน่วยในปีแรก')
  if(base&&Math.abs(s.npv-base.npv)>0.5)notes.push('มูลค่าสุทธิ'+(s.npv>base.npv?'สูง':'ต่ำ')+'กว่าแบบคงที่ที่คุ้มที่สุด '+n(Math.abs(s.npv-base.npv))+' บาท')
  if(s.kind==='seasonal'&&(!p.seasonalLabor||!p.seasonalStructure))notes.push('ตรวจค่าแรงและโครงปรับฤดูที่ยังเป็นศูนย์')
  $('why').textContent=notes.join(' · ')
 }
 mode(show)
}
async function detail(){
 const id=++version
 status('คำนวณผังและผลผลิต…')
 $('resultPanel').hidden=true;$('analysis').disabled=$('compare').disabled=true
 try{
  const d=await api('/detail',{p})
  if(id!==version)return
  data=d;$('resultPanel').hidden=false;$('analysis').disabled=$('compare').disabled=false
  render()
  status(results?'ผ่าน '+n(results.items.length)+' แบบ · ตัดออก '+n(results.rejected)+' แบบ':'คำนวณแล้ว · '+n(d.s.hourly.length)+' ชั่วโมง')
 }catch(e){
  if(id!==version)return
  $('pick').hidden=true;status(e.message+' · ยังไม่อัปเดตผัง',true)
  $('info').textContent='ข้อมูลไม่ผ่าน · ภาพล่าสุดที่คำนวณได้'
  console.warn(e)
 }
}
function select(x){
 clearTimeout(delay)
 choice=x;Object.assign(p,param(x));sync()
 $('summary').close()
 $('goal').value=Object.keys(objectives).find(k=>results?.items[results.winners[k]]===x&&k===$('goal').value)||''
 $('goalDescription').textContent=describeGoal($('goal').value)
 $('goalResult').textContent=$('why').textContent=''
 return detail()
}
$('goal').onchange=()=>{
 const i=results.winners[$('goal').value]
 if(i!=null)select(results.items[i])
}
$('stop').onclick=()=>task?.abort()
$('find').onclick=async()=>{
 invalidate()
 const controller=task=new AbortController(),prog=document.querySelector('progress')
 $('find').hidden=true;$('find').disabled=true;$('stop').hidden=prog.hidden=false;prog.value=0
 status('กำลังเตรียมชุดผัง…')
 try{
 const res=await fetch('/search',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({p,q}),signal:controller.signal})
 const stream=res.body.pipeThrough(new TextDecoderStream()).getReader()
 let buf=''
 while(true){
  const {done,value}=await stream.read()
  buf+=done?'\n':value
  const lines=buf.split('\n');buf=lines.pop()
  for(const line of lines.filter(Boolean)){
   const obj=JSON.parse(line)
   if(obj.error)throw Error(obj.error)
   if(controller.signal.aborted)return
   if(obj.items){
    results=obj
    const k=['score','viable','npv'].find(k=>obj.winners[k]!=null)
    $('goal').innerHTML=goalOptions(objectives,obj.winners)
    $('goal').value=k;await select(obj.items[obj.winners[k]])
    if(obj.winners.score==null)status('ไม่มีแบบผ่านเกณฑ์ลงทุน · แสดง NPV สูงสุดเพื่อเปรียบเทียบ',true)
   }else{prog.max=obj.total;prog.value=obj.done;status(n(obj.done)+' / '+n(obj.total)+' แบบ · ผ่าน '+n(obj.valid))}
  }
  if(done)break
 }
 }catch(e){status(controller.signal.aborted?'ยกเลิกการค้นหาแล้ว':e.message,!controller.signal.aborted)}
 finally{task=null;$('find').hidden=false;$('find').disabled=false;$('stop').hidden=prog.hidden=true}
}
const table=(head,rows)=>'<div class="scroll"><table><thead><tr>'+head.split('|').map(v=>'<th>'+v+'</th>').join('')+'</tr></thead><tbody>'+rows.map(cols=>'<tr>'+cols.map(v=>'<td>'+v+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>'
function compare(){
 const {s}=data,items=results?.items||[],base=results?.base
 const list=[],rows=[]
 function row(name,x){
  if(!x)return
  let j=list.push({x,key:Object.keys(objectives).find(k=>objectives[k]===name)||''})-1
  rows.push(['<button data-id="'+j+'">'+name+'</button>',tag(x),x.motors?'หมุน':x.azimuth+'°',n(x.panels),n(x.annual/1000,1),cash(x.capex),cash(x.npv),n(x.lcoe,3),pay(x.payback),n(x.irr,2),x.decision?(x.decision.go?'GO':'NO-GO'):x.eligible===false?'ไม่ผ่าน':'—'])
 }
 if(!results)row('ผังที่เลือก',s)
 if(results){
  for(const [k,v] of Object.entries(objectives))row(v,items[results.winners[k]])
 }
 $('compareBody').innerHTML='<p><b>กำลังดู '+tag(s)+'</b> · '+n(s.panels)+' แผง · '+n(s.dc,1)+' kWp · ช่องว่าง '+n(s.clearGap,3)+' ม.</p>'+
 (results?'<p>คะแนนเทียบในชุดที่ผ่านทางกายภาพ น้ำหนักไฟ / NPV / LCOE / ทุน / NPV ระมัดระวัง = '+q.weights.join(' / ')+' · เลือกแบบสมดุลและไฟคุ้มทุนเมื่อ NPV ≥ '+n(p.minNPV)+' บาท และ LCOE ≤ '+p.maxLCOE+' บาท/kWh ระบบหมุนต้องผ่านเกณฑ์ส่วนเพิ่มด้วย</p><p>ตัด '+n(results.rejected)+' แบบ · '+results.errors.map(([k,v])=>esc(k)+' ('+v+')').join(' · ')+'</p>':'<p>กด Find Optimal Layout เพื่อเปรียบเทียบแบบสมดุล ไฟสูงสุด และเป้าหมายอื่น ๆ</p>')+
 '<p>กด ⓘ ข้างชื่อแต่ละผังเพื่อดูยอดเงินของผังนั้น · ลบ. หมายถึงล้านบาท</p>'+table('เลือกดู|ระบบ · Pitch · มุม · โต๊ะ|ทิศ|แผง|MWh|ทุน ลบ.|NPV ลบ.|บาท/หน่วย|คืนทุน ปี|IRR %|เกณฑ์',rows)
 $('compareBody').insertAdjacentHTML('afterbegin','<button id="compareGuide" class="criteriaLink">อ่านเกณฑ์การเงินและคำศัพท์ของผังนี้ ⓘ</button>')
 $('compareGuide').onclick=()=>$('criteria').click()
 for(const b of all('[data-id]'))b.onclick=()=>{
  const {x,key}=list[b.dataset.id]
  $('goal').value=key
  select(x)
 }
 const r=choice?.decision
 if(r)$('compareBody').insertAdjacentHTML('beforeend','<p><b>'+(r.go?'GO':'NO-GO')+'</b> · '+r.reasons.join(' · ')+(base?' เทียบ '+tag(base)+' · ลงทุนเพิ่ม '+n(r.incrementalCapex)+' บาท ผลประโยชน์เพิ่ม '+n(r.incrementalBenefit)+' บาท/ปี คืนทุนส่วนเพิ่ม '+pay(r.incrementalPayback)+' ปี':'')+'</p>')
 const selected={...s,pareto:choice?.pareto,goalName:'ผังที่เลือก'}
 const peers=new Map(),snapshot=data
 for(const key of ['score','annual']){
  const x=items[results?.winners[key]]
  if(!x)continue
  if(Object.entries(param(x)).every(([k,v])=>s[k]===v))selected.goalName+=' · '+objectives[key]
  else peers.set(x,[...(peers.get(x)||[]),objectives[key]])
 }
 const plots=$('plots')
 graphs(plots,items,selected)
 const marker=plots.firstChild
 if(peers.size)Promise.all([...peers].map(async ([x,names])=>{
  const d=await api('/detail',{p:{...p,...param(x)}})
  return {...d.s,goalName:names.join(' · ')}
 })).then(series=>{
  if(snapshot!==data||marker!==plots.firstChild)return
  graphs(plots,items,selected,series)
  graphMoney(snapshot)
 }).catch(()=>{if(marker===plots.firstChild)plots.prepend('โหลดกราฟเปรียบเทียบไม่สำเร็จ แสดงเฉพาะผังที่เลือก')})
 let gain=base?.seasonal?s.seasonal.map((v,i)=>v-base.seasonal[i]):null
 const scenarios=arr=>table('สมมติฐาน|MWh|ทุน ลบ.|NPV ลบ.|บาท/หน่วย|IRR %|คืนทุน ปี',arr.map(x=>['<span class="caseMoney">'+x.name.replace('Downside','กรณีแย่').replace('Conservative','ระมัดระวัง').replace('Base','กรณีฐาน').replace('Optimistic','กรณีดี').replace('O&M','อัตราค่าดูแล').replace('CAPEX','เงินลงทุน').replace('OPEX','ค่าดูแล')+'</span>',n(x.annual/1000),cash(x.capex),cash(x.npv),n(x.lcoe,3),n(x.irr,2),pay(x.payback)]))
 $('risk').innerHTML='<hr><h2>ฤดูและการสูญเสีย</h2><p>เทียบ '+(base?tag(base):'ไม่มีฐาน')+' · ผลต่างรวมผลของจำนวนแผงและการจัดวาง</p>'+
 table('ฤดู|ไฟสุทธิ kWh|เงาลดไฟ kWh|ต่างจากฐาน kWh',['ร้อน','ฝน','หนาว'].map((k,i)=>[k,n(s.seasonal[i]),n(s.seasonalShade[i]),n(gain?.[i])]))+
 (gain&&s.motors?'<p>ทดสอบเฉพาะกำไรพลังงานส่วนเพิ่มที่เป็นบวก ไม่หักเมฆซ้ำในแบบหลัก · น้ำหนักร้อน '+p.summerWeight+' หนาว '+p.winterWeight+'</p>'+table('น้ำหนักฝน|ไฟทดสอบ kWh',[...new Set([.3,.5,.7,.9,1,p.rainWeight])].map(w=>[w+(w===p.rainWeight?' ✓':''),n(s.annual+gain.reduce((a,v,i)=>a+Math.max(0,v)*([p.summerWeight,w,p.winterWeight][i]-1),0))])):'')+
 '<h2>กระแสเงินสดและความเสี่ยง</h2><button id="lifeBill" class="criteriaLink">ⓘ รายได้ ค่าใช้จ่าย และเงินที่เหลือตลอดโครงการ</button><p>รายได้ปีแรก '+n(s.revenue)+' บาท · ค่าดูแลปีแรก '+n(s.opex)+' บาท · เหลือเงินสดปีแรก '+n(s.cash)+' บาท · คืนทุนคิดลด '+pay(s.discountedPayback)+' ปี · ROI ตลอดโครงการ '+n(s.roi,1)+'% · พลังงาน '+n(s.lifetimeEnergy/1000)+' MWh · เงินสดสะสมหลังลงทุน '+cash(s.lifetimeCash)+' ล้านบาท</p>'+
 scenarios(s.risk)+group('ทดสอบความไวทีละปัจจัย',scenarios(s.sensitivity))+group('กระแสเงินสดรายปี',table('ปี|kWh|รายได้|OPEX|เปลี่ยนอุปกรณ์|ภาษี|สุทธิ',s.ledger.map(x=>['<span class="cashYear">'+x.year+'</span>',...['energy','revenue','opex','replacement','tax','cash'].map(k=>n(x[k]))])))+
 '<p>Verified Data · ตรวจผลฐานกับไฟล์เดิมแล้วเท่านั้น · User-defined Assumption / Estimated Cost · ราคายังไม่มี Vendor Quotation · Missing Data · ไม่มีข้อมูลหลายปีพร้อมแบบจำลองความไม่แน่นอนสำหรับ P50/P90</p><p>เงาคำนวณจากแนวแถวยาว ภาพสีใช้ค่าเฉลี่ยแปลง แบบสองแกนเป็นเกณฑ์เทียบเบื้องต้น ยังไม่ประเมินเงาต้นไม้หรืออาคาร รายละเอียดจริงของโครงสร้างและค่าแรง</p>'
 compareMoney(data,list,x=>api('/detail',{p:{...p,...param(x)}}))
 $('summary').showModal();$('summary').scrollTop=0
}
$('compare').onclick=$('analysis').onclick=compare
function reset(){
 invalidate()
 p={...config.defaults,maxSlope:15,floodLevel:0,avoidFlood:false,avoidSteep:false}
 q={pitches:[5,9,.1],tilts:[5,30,1],azimuths:[160,200,10],kinds:config.kinds.filter(k=>k!=='custom'),tables:[[2,10],[2,4]],weights:[30,25,15,10,20]}
 controls();detail()
}
$('reset').onclick=reset
api('/config').then(c=>{config=c;reset()}).catch(e=>status(e.message,true))

