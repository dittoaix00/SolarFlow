const num=(x,d=2)=>Number.isFinite(x)?x.toLocaleString('en-US',{maximumFractionDigits:d}):'—'
const baht=x=>num(x)+' บาท'
const price=x=>x.toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:6})
const row=(label,x,formula='')=>'<div class="billRow"><div>'+label+(formula?'<small>'+formula+'</small>':'')+'</div><b>'+baht(x)+'</b></div>'
const total=(label,x)=>'<div class="guideTotal"><small>'+label+'</small><b>'+baht(x)+'</b><small>ประมาณ '+num(x/1e6,3)+' ล้านบาท</small></div>'
const hint=t=>'<p class="guideNote">'+t+'</p>'
const fold=(label,html)=>'<details><summary>'+label+'</summary>'+html+'</details>'
export function capital(p,s){
 const count=s.panels, seasonal=s.kind==='seasonal',adjust=s.adjustments?.build??1
 const byPanel=(label,rate)=>row(label,count*p.wp*rate,num(count)+' แผง × '+num(rate*p.wp,4)+' บาท/แผง')
 const extras=[['แผงที่คิดเพิ่มจากราคาเหมา',p.panelCost],['โครงยึดแผง',p.mountCost],['เครื่องแปลงไฟ',p.inverterCost],['ค่าติดตั้ง',p.installCost]]
 const base=count*p.wp*(p.cost+p.panelCost+p.mountCost+p.inverterCost+p.installCost)
 const tracker=count*p.wp*(s.motors?p.trackerCost:seasonal?p.seasonalStructure:0)+s.motors*p.motorCost
 const site=[['ที่ดิน',p.landCost],['ปรับพื้นที่ ถนน และงานโยธา',p.civilFixed],['สายไฟและระบบไฟฟ้า',p.electricalCost],['เชื่อมต่อระบบผู้รับซื้อ',p.gridCost]]
 for(const item of p.extraCosts||[]){
  const safe=item.name.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
  site.push([safe,item.quantity*item.price,num(item.quantity,6)+' × '+price(item.price)+' บาท'])
 }
 const before=base+tracker+site.reduce((a,[,x])=>a+x,0)
 const financed=before*(1+p.financePct/100)
 const each=s.kind==='dual'?2:1
 return '<h3>1. แผงและค่าติดตั้งทั้งแปลง</h3><p>พื้นที่ '+num(s.rai)+' ไร่ วางได้ '+num(s.tables)+' โต๊ะ × '+num(p.rows*p.cols)+' แผง = <b>'+num(count)+' แผง</b></p>'+
 (p.cost?row('ราคาเหมารวมเฉลี่ยต่อแผง',p.wp*p.cost,num(p.wp)+' วัตต์ × '+price(p.cost)+' บาท/วัตต์')+
 byPanel('ราคาเหมารวมทั้งแปลง',p.cost):'')+
 extras.filter(([,v])=>v).map(([k,v])=>byPanel('บวก '+k,v)).join('')+
 (p.cost?'<p class="billNote">ราคาเหมาเป็นค่าระบบติดตั้งเฉลี่ยต่อแผง ยังไม่มีราคาแผงเปล่าแยกในยอดนี้ รายการเพิ่มเติมคิดเฉพาะส่วนที่อยู่นอกราคาเหมา</p>':'')+
 '<h3>2. อุปกรณ์ปรับมุมแผง</h3>'+
 (s.motors?
 byPanel('ค่าโครงหมุนเพิ่ม ('+num(p.trackerCost,4)+' บาท/วัตต์)',p.trackerCost)+
 '<p class="billNote">'+num(s.tables)+' โต๊ะ จัดกลุ่มละไม่เกิน '+num(p.shared)+' โต๊ะ ได้ '+num(Math.ceil(s.tables/p.shared))+' กลุ่ม ใช้กลุ่มละ '+each+' มอเตอร์</p>'+
 row('มอเตอร์ทั้งหมด',s.motors*p.motorCost,num(s.motors)+' ตัว × '+num(p.motorCost)+' บาท/ตัว')+
 row('รวมเฉพาะระบบหมุน',tracker):
 seasonal?byPanel('ค่าโครงปรับมุมเพิ่ม',p.seasonalStructure)+'<p>ใช้คนปรับตามฤดู จึงใช้มอเตอร์ 0 ตัว ค่าแรง '+baht(p.seasonalLabor)+' ต่อปีคิดเป็นค่าใช้จ่ายระหว่างใช้งาน</p>':
 row('โครงแบบคงที่ · ไม่มีมอเตอร์',0))+
 '<h3>3. ค่าใช้จ่ายอื่นทั้งโครงการ</h3>'+site.filter(([,v])=>v||!p.changedCosts).map(([k,v,formula])=>row(k,v,formula)).join('')+
 row('ค่าจัดหาเงินครั้งแรก',before*p.financePct/100,num(before)+' บาท × '+num(p.financePct)+'%')+
 '<h3>4. รวมยอดทั้งแปลง</h3>'+
 row('แผงและติดตั้ง',base)+row('อุปกรณ์ปรับมุม',tracker)+row('ค่าอื่นและค่าจัดหาเงิน',financed-base-tracker)+
 (adjust!==1?row('ปรับทุนในกรณีนี้ '+num((adjust-1)*100)+'%',s.capex-financed):'')+
 total('เงินลงทุนเริ่มต้นทั้งหมด',s.capex)+
 row('เฉลี่ยต่อไร่',s.capex/s.rai,'ทุนทั้งหมด ÷ '+num(s.rai,4)+' ไร่')+
 (p.budget?row('งบประมาณที่เหลือ',p.budget-s.capex,baht(p.budget)+' − '+baht(s.capex)):'')+
 hint('รายการ 0 บาทหมายถึงยังไม่ได้บวกแยก อาจรวมในราคาเหมาหรือยังไม่มีราคา กรุณาตรวจใบเสนอราคาก่อนใช้จริง')
}
export function sales(p,s){
 const tariff=p.price*(s.adjustments?.tariff??1)
 return '<h3>ไฟที่ขายได้ในปีแรก</h3>'+
 '<p>ผลิตได้ '+num(s.annual+s.motor+s.aux)+' หน่วย หักไฟมอเตอร์ '+num(s.motor)+' หน่วย และอุปกรณ์อื่น '+num(s.aux)+' หน่วย</p>'+
 '<div class="billCalc"><b>'+num(s.annual)+' หน่วย</b><span>× '+price(tariff)+' บาทต่อหน่วย</span><strong>= '+baht(s.revenue)+'</strong><small>รายได้ขายไฟปีแรก ก่อนหักค่าใช้จ่าย</small></div>'
}
export function yearCash(p,s,y){
 const a=s.adjustments||{},om=a.om??1,tariff=p.price*(a.tariff??1)
 const inverter=y.year===p.inverterYear?s.capex*p.replacementPct/100:0
 const motor=y.year%p.motorYear===0&&y.year<p.lifetime&&s.motors
 const labor=s.kind==='seasonal'?p.seasonalLabor*om:0
 const taxBase=Math.max(0,y.revenue-y.opex-y.replacement)
 return row('ขายไฟปีที่ '+y.year,y.revenue,num(y.energy)+' หน่วย × '+price(tariff)+' บาท')+
 row('หักค่าดูแล',y.opex-labor,baht(s.capex)+' × '+num(p.opexPct*om,5)+'%')+
 (s.kind==='seasonal'?row('หักค่าแรงปรับมุม',labor):'')+
 (inverter?row('หักค่าเปลี่ยนเครื่องแปลงไฟ',inverter,baht(s.capex)+' × '+num(p.replacementPct)+'%'):'')+
 (motor?row('หักค่าเปลี่ยนมอเตอร์',y.replacement-inverter,num(s.motors)+' ตัว × '+baht(p.motorReplacement*(a.replace??1))):'')+
 row('หักภาษี',y.tax,p.taxPct?baht(taxBase)+' × '+num(p.taxPct)+'%':'กำหนดภาษีไว้ที่ 0%')+
 row('เหลือเงินสดปีที่ '+y.year,y.cash)+
 row('เทียบเป็นมูลค่าวันนี้',y.discounted,'คิดลด '+num(p.discount)+'% ต่อปี เป็นเวลา '+y.year+' ปี')
}
export function energy(p,s){
 return sales(p,s)+'<p class="billNote">1 หน่วย = 1 kWh · 1,000 หน่วย = 1 MWh คิดจากไฟสุทธิที่ขายได้ทั้งหมดตามสมมติฐาน ราคาขายคงที่ ตัวเลขที่แสดงปัดเศษหลังคำนวณ</p>'+
 '<h3>หลังหักค่าใช้จ่าย</h3>'+yearCash(p,s,s.ledger[0])+
 total('เงินสดสุทธิปีแรก',s.cash)
}
export function lifetime(p,s){
 const sum=k=>s.ledger.reduce((acc,y)=>acc+y[k],0)
 return '<h3>รวมตลอด '+p.lifetime+' ปี</h3>'+
 row('ขายไฟทั้งหมด',sum('revenue'),num(s.lifetimeEnergy)+' หน่วย × '+price(p.price*(s.adjustments?.tariff??1))+' บาท')+
 row('หักค่าดูแลและค่าแรง',sum('opex'),baht(s.opex)+' × '+p.lifetime+' ปี')+
 row('หักค่าเปลี่ยนอุปกรณ์',sum('replacement'))+row('หักภาษี',sum('tax'))+
 row('หักเงินลงทุนครั้งแรก',s.capex)+total('เงินสดสะสมหลังหักทุน ยังไม่คิดลด',s.lifetimeCash)+
 hint('ผลตอบแทนรวม (ROI) = '+num(s.lifetimeCash)+' ÷ '+num(s.capex)+' × 100 = '+num(s.roi)+'% ตลอด '+p.lifetime+' ปี')+
 fold('ดูรายจ่ายในปีที่เปลี่ยนอุปกรณ์',s.ledger.filter(y=>y.replacement).map(y=>yearCash(p,s,y)).join('')||'ไม่มีค่าเปลี่ยนอุปกรณ์ในช่วงนี้')
}
export function inputMoney(key,p,s,v){
 const watt=['cost','panelCost','mountCost','inverterCost','installCost','trackerCost','seasonalStructure']
 if(watt.includes(key)){
  const applies=key==='trackerCost'?s.motors>0:key==='seasonalStructure'?s.kind==='seasonal':true
  return row('เฉลี่ยต่อแผง',v*p.wp,num(p.wp)+' วัตต์ × '+price(v)+' บาท')+row('รวมตามจำนวนแผงในผังล่าสุด',applies?v*p.wp*s.panels:0,applies?num(s.panels)+' แผง × '+baht(v*p.wp):'รายการนี้ไม่ใช้กับผังล่าสุด')
 }
 if(key==='motorCost'||key==='motorReplacement')return row('รวมต่อครั้ง',s.motors*v,num(s.motors)+' ตัว × '+baht(v))
 if(key==='price')return row('รายได้ปีแรก',v*s.annual,num(s.annual)+' หน่วย × '+baht(v))
 if(key==='opexPct'||key==='replacementPct')return row('ยอดตามอัตรานี้',v*s.capex/100,baht(s.capex)+' × '+num(v)+'%')
 if(key==='discount')return row('เงิน 100 บาทในอีกหนึ่งปีมีค่าในวันนี้',100/(1+v/100),'100 ÷ (1 + '+num(v)+'%)')
 if(key==='financePct')return row('ค่าจัดหาเงิน',v*s.capex/(100+p.financePct),baht(s.capex/(1+p.financePct/100))+' × '+num(v)+'%')
 if(key==='taxPct')return row('ภาษีปีแรก',Math.max(0,s.revenue-s.opex-s.ledger[0].replacement)*v/100,'เงินสดก่อนภาษีเฉพาะส่วนที่เป็นบวก × '+num(v)+'%')
 if(key==='degradation')return '<p>ไฟปีที่สองก่อนหักไฟใช้เองประมาณ '+num(s.gross*(1-v/100))+' หน่วย จาก '+num(s.gross)+' หน่วยในปีแรก</p>'
 if(key==='maxPayback'||key==='minGain')return '<p>ใช้เฉพาะระบบหมุนเมื่อเทียบกับผังคงที่ที่ให้มูลค่าสุทธิสูงสุดในชุดค้นหา</p>'
 if(key==='maxLCOE')return row('ต้นทุนต่อหน่วยในผังล่าสุด',s.lcoe)
 if(key==='minNPV')return row('มูลค่าสุทธิในผังล่าสุด',s.npv)
 if(['gridCost','landCost','civilFixed','electricalCost'].includes(key))return row('บวกครั้งเดียวทั้งโครงการ',v)
 if(key==='seasonalLabor')return row('ค่าแรงตลอดโครงการสำหรับผังปรับฤดู',v*p.lifetime,baht(v)+' × '+p.lifetime+' ปี')
 return ''
}
