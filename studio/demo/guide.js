const $=id=>document.getElementById(id)
const fmt=(x,d=2)=>x==null?'—':x.toLocaleString('en-US',{maximumFractionDigits:d})
const money=x=>fmt(x)+' บาท'
const line=(label,value)=>'<div class="guideLine"><span>'+label+'</span><strong>'+value+'</strong></div>'
const result=(label,value)=>'<div class="guideTotal"><small>'+label+'</small><b>'+value+'</b></div>'
const note=t=>'<p class="guideNote">'+t+'</p>'
const descriptions={
 score:'เริ่มที่นี่ถ้ายังไม่แน่ใจ เลือกผังที่ผ่านเกณฑ์การเงินและได้คะแนนรวมดีที่สุด โดยชั่งน้ำหนักปริมาณไฟ เงินลงทุน ต้นทุนต่อหน่วย และผลตอบแทนทั้งกรณีปกติและกรณีระมัดระวัง',
 viable:'อยากขายไฟให้ได้มากที่สุดโดยยังคุมความคุ้มค่า เลือกผังที่ผลิตไฟสุทธิปีแรกมากที่สุดในกลุ่มที่ผ่านเกณฑ์การเงิน',
 annual:'เน้นจำนวนหน่วยไฟสุทธิในปีแรกทั้งแปลง ผังที่ผลิตได้มากที่สุดอาจต้องลงทุนเพิ่มจนไม่คุ้ม',
 density:'ดูว่าแต่ละไร่ให้ไฟกี่หน่วยต่อปี คิดจากไฟสุทธิปีแรกหารด้วยเนื้อที่ทั้งแปลง ถ้าใช้ที่ดินแปลงเดียวกันมักได้คำตอบเดียวกับไฟสูงสุด',
 eff:'เทียบว่าเงินลงทุนเริ่มต้นเท่ากันทุก 1 บาท ให้ไฟสุทธิปีแรกกี่หน่วย เหมาะเมื่ออยากใช้เงินให้ได้ไฟมาก ผังนี้อาจให้ไฟรวมน้อยกว่า',
 capex:'เลือกผังที่ใช้เงินเริ่มโครงการน้อยที่สุดในชุดที่ลอง เหมาะเมื่ออยากลดเงินก้อนแรก แต่ต้องดูค่าใช้จ่ายปีต่อ ๆ ไปด้วย',
 npv:'เลือกผังที่เหลือเงินมากที่สุดเมื่อแปลงเงินรับและจ่ายในอนาคตกลับมาเป็นมูลค่าวันนี้ แล้วหักเงินลงทุนเริ่มต้น เหมาะเมื่อสนใจผลตอบแทนรวมเป็นบาท',
 irr:'เน้นผลตอบแทนเป็นเปอร์เซ็นต์ต่อปีจากกระแสเงินสดทั้งโครงการ ผังขนาดเล็กอาจให้เปอร์เซ็นต์สูงกว่า แต่เหลือเงินรวมน้อยกว่า',
 lcoe:'เลือกผังที่มีต้นทุนเฉลี่ยต่อไฟ 1 หน่วยต่ำที่สุดตลอดโครงการ รวมเงินลงทุน ค่าดูแล และค่าเปลี่ยนอุปกรณ์ โดยคิดลดตามเวลา',
 payback:'เลือกผังที่ได้เงินลงทุนเริ่มต้นกลับมาครบเร็วที่สุดจากเงินสดสุทธิสะสม เหมาะเมื่ออยากลดเวลาที่เงินจม ผลตอบแทนหลังคืนทุนอาจน้อยกว่าผังอื่น',
 conservative:'เลือกผังที่ผ่านเกณฑ์การเงินกรณีฐานและมี NPV สูงสุดเมื่อลองลดไฟก่อนหักโหลด 7% ลดราคาขาย 5% เพิ่มทุน 10% และเพิ่มอัตราค่าดูแล 10% เป็นการลองกรณีเสียเปรียบ'
}
export function describeGoal(key){
 return descriptions[key]||'กำลังดูผังที่เลือกเองจากตัวอย่างหรือตารางเปรียบเทียบ เลือกเป้าหมายด้านบนเพื่อดูผังที่ได้อันดับแรกในด้านนั้น'
}
export function goalResult(key,s,choice){
 const power='ผลิตไฟสุทธิปีแรก '+fmt(s.annual,0)+' หน่วย'
 return ({
  score:'คะแนนรวม '+fmt(choice?.score,1)+' จาก 100 คะแนน',
  viable:power+' และผ่านเกณฑ์การเงิน',
  annual:power,
  density:'ปีแรกได้ไฟ '+fmt(s.density,0)+' หน่วยต่อไร่',
  eff:'ลงทุนทุก 1 ล้านบาท ได้ไฟปีแรก '+fmt(s.eff,0)+' หน่วย',
  capex:'ใช้เงินเริ่มต้น '+money(s.capex),
  npv:'มูลค่าสุทธิในวันนี้ '+money(s.npv),
  irr:'อัตราผลตอบแทน '+fmt(s.irr)+'% ต่อปี',
  lcoe:'ต้นทุนเฉลี่ย '+fmt(s.lcoe,3)+' บาทต่อหน่วย',
  payback:'ได้เงินลงทุนคืนครบใน '+fmt(s.payback)+' ปี',
  conservative:'มูลค่าสุทธิในกรณีระมัดระวัง '+money(s.conservative)
 })[key]||power
}
export function goalOptions(names,winners){
 return '<option value="" disabled>เลือกเอง</option>'+Object.entries(names).filter(([k])=>winners[k]!=null)
  .map(([k,v])=>'<option value="'+k+'">'+(k==='score'?'★ '+v+' · แนะนำ':v)+'</option>').join('')
}
function dictionary(names,weights,winners,p){
 const active=$('goal').value
 const total=weights.reduce((a,b)=>a+b,0)
 const mix=['ไฟสุทธิ','NPV','ต้นทุนต่อหน่วย','เงินลงทุน','NPV กรณีระมัดระวัง'].map((name,i)=>name+' '+fmt(100*weights[i]/total,1)+'%').join(' · ')
 return note(winners?.score!=null?'★ แนะนำให้เริ่มจาก “สมดุล” แล้วลองเปลี่ยนเป้าหมายเพื่อดูว่าต้องแลกอะไรบ้าง':'ยังไม่มีผังผ่านเกณฑ์การเงิน จึงไม่มีตัวเลือกติดดาวในรอบนี้')+
 Object.entries(names).map(([k,title])=>'<section class="term '+(k===active?'current':'')+'"><h3>'+
 (k==='score'&&winners?.score!=null?'<span class="guideStar">★</span> ':'')+title+
 (k===active?' <small>กำลังเลือก</small>':winners?.[k]==null?' <small>ไม่มีผลรอบนี้</small>':'')+
 '</h3><p>'+descriptions[k]+'</p>'+(k==='score'?'<small>น้ำหนักรอบนี้ · '+mix+'</small>':'')+'</section>').join('')+
 note('เกณฑ์การเงินรอบนี้ใช้ NPV อย่างน้อย '+money(p.minNPV)+' และต้นทุนต่อหน่วยไม่เกิน '+fmt(p.maxLCOE)+' บาท ระบบหมุนต้องผ่านเกณฑ์เทียบกับแบบคงที่ด้วย ดาวช่วยเลือกเป้าหมายสำหรับสำรวจผังเท่านั้น')
}
function capital(p,s){
 const watts=s.dc*1000
 const rates=[['ราคาฐานรวม',p.cost],['ค่าแผงเพิ่ม',p.panelCost],['ค่าโครงเพิ่ม',p.mountCost],['อินเวอร์เตอร์เพิ่ม',p.inverterCost],['ติดตั้งเพิ่ม',p.installCost]]
 if(s.motors)rates.push(['โครงติดตาม',p.trackerCost])
 if(s.kind==='seasonal')rates.push(['โครงปรับฤดู',p.seasonalStructure])
 const rate=rates.reduce((sum,[,x])=>sum+(x||0),0)
 const other=[['มอเตอร์ '+fmt(s.motors)+' ตัว × '+fmt(p.motorCost)+' บาท',s.motors*p.motorCost],['เชื่อมระบบ',p.gridCost],['ที่ดิน',p.landCost],['งานโยธา',p.civilFixed],['ระบบไฟฟ้า',p.electricalCost]]
 const subtotal=watts*rate+other.reduce((sum,[,x])=>sum+x,0)
 return result('เงินลงทุนเริ่มต้นโดยประมาณ (CAPEX)',money(s.capex))+
 '<h3>1. หากำลังติดตั้ง</h3>'+line(fmt(s.panels)+' แผง × '+fmt(p.wp)+' Wp',fmt(watts)+' Wp')+
 '<h3>2. คูณราคาต่อวัตต์</h3>'+rates.filter(([,x])=>x).map(([l,x])=>line(l,fmt(x,5)+' บาท/Wp')).join('')+
 line(fmt(watts)+' Wp × '+fmt(rate,5)+' บาท/Wp',money(watts*rate))+
 '<h3>3. บวกค่าใช้จ่ายเฉพาะโครงการ</h3>'+
 (other.some(([,x])=>x)?other.filter(([,x])=>x).map(([l,x])=>line(l,money(x))).join(''):'<p>ไม่มีการบวกต้นทุนก้อนอื่นเพิ่มในผังนี้</p>')+
 line('ค่าจัดหาเงิน '+fmt(p.financePct)+'% ของ '+money(subtotal),money(subtotal*p.financePct/100))+
 line('รวมเงินลงทุน',money(s.capex))+
 note('Wp คือกำลังตามป้ายของแผง ราคาฐานและค่าเพิ่มเป็นสมมติฐาน ระวังบวกซ้ำกับรายการที่รวมในราคาฐานแล้ว ค่าดูแลรายปีและค่าเปลี่ยนอุปกรณ์จะหักในปีที่จ่าย')+
 (s.kind==='seasonal'&&(!p.seasonalStructure||!p.seasonalLabor)?note('แบบปรับฤดูนี้ยังตั้ง'+[!p.seasonalStructure?'ค่าโครงเพิ่ม':'',!p.seasonalLabor?'ค่าแรงปรับมุม':''].filter(Boolean).join('และ')+'ไว้ที่ 0 บาท'):'')
}
function recovery(p,s){
 const first=s.ledger[0]
 let balance=-s.capex, hit
 const rows=s.ledger.map(y=>{
  const start=balance
  balance+=y.cash
  const crossed=!hit&&balance>=0
  if(crossed)hit={year:y.year,due:-start,cash:y.cash}
  return '<tr'+(crossed?' class="selected"':'')+'><td>'+y.year+'</td><td>'+fmt(y.cash,0)+'</td><td>'+fmt(balance,0)+'</td></tr>'
 }).join('')
 const paid=s.payback!=null&&hit
 return result('ระยะคืนทุนทั้งโครงการ',paid?s.payback.toFixed(2)+' ปี':'ไม่คืนทุนใน '+p.lifetime+' ปี')+
 '<p>เริ่มจากเงินลงทุน '+money(s.capex)+' แล้วสะสมเงินสดสุทธิทีละปีจนได้เงินก้อนแรกกลับมาครบ วิธีนี้ยังไม่คิดลดมูลค่าเงินตามเวลา</p>'+
 '<h3>ปีแรกเหลือเงินเท่าไร</h3>'+
 line(fmt(first.energy)+' หน่วย × '+fmt(p.price,5)+' บาท/หน่วย',money(first.revenue))+
 line('หักค่าดูแล '+fmt(p.opexPct)+'% ของเงินลงทุน',money(s.capex*p.opexPct/100))+
 (s.kind==='seasonal'?line('หักค่าแรงปรับมุม',money(p.seasonalLabor)):'')+
 line('หักค่าเปลี่ยนอุปกรณ์และภาษี',money(first.replacement+first.tax))+
 line('เงินสดสุทธิปีแรก',money(first.cash))+
 '<h3>นับปีคืนทุนอย่างไร</h3>'+
 (paid?'<p>เมื่อครบ '+(hit.year-1)+' ปี ยังขาดอีก '+money(hit.due)+' ปีที่ '+hit.year+' มีเงินสดสุทธิ '+money(hit.cash)+' จึงใช้เพียงบางส่วนของปีนั้น</p>'+
 note((hit.year-1)+' + ('+fmt(hit.due)+' ÷ '+fmt(hit.cash)+') ≈ '+s.payback.toFixed(2)+' ปี'):
 '<p>เงินสดสะสมยังไม่ถึงเงินลงทุนภายในอายุโครงการ เมื่อจบปีที่ '+p.lifetime+' ยังขาด '+money(-balance)+'</p>')+
 '<p>แต่ละปีไฟที่ผลิตก่อนหักโหลดลดลง '+fmt(p.degradation)+'% และบางปีมีค่าเปลี่ยนอุปกรณ์ จึงใช้กระแสเงินสดของแต่ละปีจริงตามแบบจำลอง</p>'+
 '<details><summary>เงินสดสะสมรายปี (บาท)</summary><div class="scroll"><table><thead><tr><th>ปี</th><th>สุทธิปีนั้น</th><th>หลังหักทุน</th></tr></thead><tbody>'+rows+'</tbody></table></div></details>'+
 line('คืนทุนแบบคิดลด '+fmt(p.discount)+'%',s.discountedPayback==null?'ไม่คืนทุนในโครงการ':s.discountedPayback.toFixed(2)+' ปี')
}
function energy(p,s){
 return result('ไฟสุทธิปีแรก',fmt(s.annual/1000,1)+' MWh')+
 '<p>หนึ่งหน่วยบนบิลค่าไฟเท่ากับ 1 kWh ส่วน 1 MWh เท่ากับ 1,000 หน่วย</p>'+
 line('ผลิตได้หลังหักการสูญเสียจากแสง เงา ความร้อน และระบบไฟ',fmt(s.gross)+' หน่วย')+
 line('หักไฟขับมอเตอร์',fmt(s.motor)+' หน่วย')+line('หักไฟเลี้ยงอุปกรณ์อื่น',fmt(s.aux)+' หน่วย')+
 line('เหลือไฟสุทธิ',fmt(s.annual)+' หน่วย')+
 note('รวมไฟจากการจำลอง '+fmt(s.hourly.length)+' ชั่วโมง ถ้าขายได้หน่วยละ '+fmt(p.price)+' บาท จะมีรายได้ปีแรก '+money(s.revenue)+' ก่อนหักค่าใช้จ่าย')
}
const discounted=(p,s,get)=>s.ledger.reduce((sum,y)=>sum+get(y)/(1+p.discount/100)**y.year,0)
function valueToday(p,s){
 return result('มูลค่าสุทธิวัดเป็นเงินวันนี้ (NPV)',money(s.npv))+
 '<p>สมมติว่าต้องตัดสินใจวันนี้ เราจะเหลือเงินเท่าไรหลังจ่ายค่าลงทุนและค่าใช้จ่ายทั้งหมด เมื่อแปลงเงินในอนาคตมาเป็นมูลค่าวันนี้แล้ว</p>'+
 note('ที่อัตราคิดลด '+fmt(p.discount)+'% เงิน 100 บาทที่จะรับในอีก 1 ปี มีค่าเทียบเท่า '+money(100/(1+p.discount/100))+' ในวันนี้')+
 line('รวมเงินสดสุทธิ '+p.lifetime+' ปีหลังคิดลด',money(discounted(p,s,y=>y.cash)))+
 line('หักเงินลงทุนเริ่มต้น',money(s.capex))+line('เหลือมูลค่าสุทธิ',money(s.npv))+
 '<p>ค่าบวกหมายถึงแบบจำลองให้ผลตอบแทนเกินอัตราคิดลดที่ตั้งไว้ ค่าศูนย์คือพอดี และค่าลบคือต่ำกว่าอัตรานั้น</p>'
}
function rateOfReturn(p,s){
 return result('อัตราผลตอบแทนของโครงการ (IRR)',s.irr==null?'ไม่มีค่าเดียวที่สรุปได้':fmt(s.irr)+'% ต่อปี')+
 '<p>ใช้ตอบว่าเงินลงทุนก้อนแรกกับเงินที่ทยอยได้คืนตลอดโครงการ ให้ผลตอบแทนเฉลี่ยในรูปอัตราต่อปีเท่าไร โดยคำนึงว่าเงินแต่ละก้อนได้รับเมื่อไร</p>'+
 line('จ่ายตอนเริ่ม',money(s.capex))+line('เงินสดสุทธิปีแรก',money(s.cash))+
 '<p>ระบบลองหาอัตราคิดลดที่ทำให้เงินสดสุทธิ '+p.lifetime+' ปีรวมกันในมูลค่าวันนี้พอดีกับเงินที่ลงทุน หรือ NPV เท่ากับศูนย์</p>'+
 note(s.irr==null?'กระแสเงินสดชุดนี้อาจไม่มีคำตอบหรือมีหลายอัตรา ให้ดู NPV และกระแสเงินสดรายปีประกอบ':'เทียบกับอัตราคิดลดที่ตั้งไว้ '+fmt(p.discount)+'% ต่อปี ตัวเลข IRR ไม่ได้หมายความว่าจะได้รับเงินเท่ากันทุกปี')
}
function unitCost(p,s){
 const costs=discounted(p,s,y=>y.opex+y.replacement)
 const units=discounted(p,s,y=>y.energy)
 return result('ต้นทุนไฟเฉลี่ยตลอดโครงการ (LCOE)',s.lcoe==null?'คำนวณไม่ได้':fmt(s.lcoe,3)+' บาท/หน่วย')+
 '<p>ถ้าเฉลี่ยค่าใช้จ่ายตลอด '+p.lifetime+' ปีลงในไฟทุกหน่วยที่ผลิตได้ ไฟหนึ่งหน่วยจะมีต้นทุนเท่าไร</p>'+
 line('เงินลงทุนเริ่มต้น',money(s.capex))+line('บวกค่าดูแลและเปลี่ยนอุปกรณ์หลังคิดลด',money(costs))+
 line('ต้นทุนรวม',money(s.capex+costs))+line('หารด้วยไฟสุทธิหลังคิดลด',fmt(units)+' หน่วย')+
 note('คิดลดทั้งค่าใช้จ่ายและไฟในอนาคตปีละ '+fmt(p.discount)+'% ใช้เปรียบเทียบกับราคาขาย '+fmt(p.price)+' บาท/หน่วย ต้นทุนนี้ไม่รวมภาษีเงินสด จึงควรดู NPV ประกอบ')
}
function financialCheck(p,s,results,choice){
 const base=results?.base,d=choice?.decision
 const rules=[]
 const add=(title,test,why)=>rules.push({title,test,why})
 add('เงินที่เหลือหลังคิดลด (NPV)',s.npv>=p.minNPV,'ต้องเหลืออย่างน้อย '+money(p.minNPV)+' ผังนี้เหลือ '+money(s.npv)+' เมื่อหักเงินลงทุนและแปลงเงินในอนาคตเป็นมูลค่าวันนี้แล้ว')
 add('ต้นทุนเฉลี่ยต่อหน่วย (LCOE)',s.lcoe==null?null:s.lcoe<=p.maxLCOE,'ยอมให้ต้นทุนไฟเฉลี่ยได้สูงสุด '+fmt(p.maxLCOE,4)+' บาท/หน่วย '+(s.lcoe==null?'ยังหาต้นทุนไม่ได้':'ผังนี้ใช้ '+fmt(s.lcoe,4)+' บาท/หน่วย')+' เพดานนี้ตั้งแยกจากราคาขายไฟ')
 if(s.motors){
   if(!base||!d)add('ความคุ้มค่าของระบบหมุน',null,'กดค้นหาโดยเลือกทั้งแบบคงที่และแบบหมุน แล้วเปิดผังหมุนจากผลค้นหาเพื่อเทียบว่าจ่ายเพิ่มแล้วได้อะไรกลับมา')
   else{
    const limit=Math.min(p.maxPayback,p.lifetime)
    add('มูลค่าสุทธิต้องดีกว่าแบบคงที่',s.npv>base.npv,'แบบคงที่เหลือ '+money(base.npv)+' ผังหมุนนี้'+(s.npv>base.npv?'มากกว่า ':s.npv<base.npv?'น้อยกว่า ':'เท่ากัน ต่าง ')+money(Math.abs(s.npv-base.npv)))
    add('ได้ไฟเพิ่มต่อไร่',d.gain!=null&&d.gain>=p.minGain,'ต้องเพิ่มอย่างน้อย '+fmt(p.minGain)+'% เทียบกับแบบคงที่ในแปลงเดียวกัน ผังนี้'+(d.gain<0?'ลดลง ':'เพิ่มขึ้น ')+fmt(Math.abs(d.gain))+'%')
    add('คืนเฉพาะเงินที่จ่ายเพิ่มให้ระบบหมุน',d.incrementalPayback!=null&&d.incrementalPayback<=limit,
      'ตั้งไว้ไม่เกิน '+fmt(limit)+' ปี ส่วนต่างเงินลงทุน '+money(d.incrementalCapex)+' รายได้ที่เพิ่มหลังหักค่าดูแลส่วนเพิ่มปีละ '+money(d.incrementalBenefit)+' '+
      (d.incrementalPayback==null?'ผลประโยชน์ส่วนเพิ่มไม่เป็นบวก จึงไม่คืนทุนส่วนนี้':'คิดเป็น '+money(Math.max(0,d.incrementalCapex))+' ÷ '+money(d.incrementalBenefit)+' ต่อปี ≈ '+fmt(d.incrementalPayback)+' ปี')+' ส่วนนี้แยกจากเวลาคืนทุนของทั้งโครงการ')
   }
 }
 const verdict=rules.some(r=>r.test===false)?'ไม่ผ่าน':rules.some(r=>r.test==null)?'รอข้อมูล':'ผ่าน'
 const rows=rules.map(({title,test,why})=>'<section class="term"><h3><span class="checkBadge '+(test?'ok':'warn')+'">'+(test==null?'รอข้อมูล':test?'ผ่าน':'ไม่ผ่าน')+'</span> '+title+'</h3><p>'+why+'</p></section>').join('')
 return {verdict,html:note('ผลของผังนี้ · '+verdict+' — ต้องผ่านทุกข้อจึงจะเข้าเกณฑ์ “สมดุล” และ “ไฟสูงสุดที่ผ่านเกณฑ์การเงิน” เกณฑ์เหล่านี้เป็นค่าที่ตั้งในโปรแกรม ใช้คัดกรองเบื้องต้น')+
 rows+(s.motors&&base?note('ตัวเทียบคือผังคงที่ที่เหลือเงินหลังคิดลดมากที่สุดในชุดค้นหานี้ ระยะแถว '+fmt(base.pitch)+' ม. เอียง '+fmt(base.tilt)+'° กำลัง '+fmt(base.dc??base.panels*p.wp/1000)+' kWp'):'')+
 '<p>ระยะคืนทุนทั้งโครงการและอัตราผลตอบแทนใช้เปรียบเทียบได้ แต่ไม่ได้เป็นเงื่อนไขตัดผังออกโดยตรง</p>'}
}
const terms=[
 ['กำลังติดตั้ง · Wp, kWp, MWp','กำลังไฟตามป้ายแผงภายใต้สภาพทดสอบ 1,000 Wp เท่ากับ 1 kWp และ 1,000 kWp เท่ากับ 1 MWp ต่างจากปริมาณไฟที่ผลิตได้ทั้งปี'],
 ['ไฟที่ผลิตได้ · kWh, MWh','1 kWh คือไฟ 1 หน่วย เช่น เปิดอุปกรณ์กำลัง 1 กิโลวัตต์นาน 1 ชั่วโมง ส่วน 1 MWh เท่ากับ 1,000 หน่วย'],
 ['ไฟตรงและไฟสลับ · DC / AC','แผงผลิตไฟตรง (DC) อินเวอร์เตอร์แปลงเป็นไฟสลับ (AC) สำหรับใช้งานหรือส่งเข้าระบบ ถ้ากำลังเกินที่เครื่องรับได้ ไฟบางส่วนจะส่งออกไม่ได้'],
 ['โต๊ะ แถว และช่องว่าง','โต๊ะคือโครงรับแผงหนึ่งชุด เช่น 2×4 คือ 8 แผง ระยะแถว (Pitch) วัดจากจุดเดียวกันของสองแถวติดกัน ช่องว่างจริงวัดจากขอบถึงขอบสำหรับเดินซ่อม'],
 ['มุมเอียงและทิศ · Tilt / Azimuth','มุมเอียง 0° คือราบกับพื้น ทิศวัดตามเข็มนาฬิกาจากเหนือ 0° ตะวันออก 90° ใต้ 180° และตะวันตก 270°'],
 ['ระบบหมุน · Tracker','มอเตอร์หันแผงตามดวงอาทิตย์ การหมุนแบบขั้นเปลี่ยนมุมเป็นช่วง ส่วนแบบปรับฤดูใช้คนปรับไม่กี่ครั้งต่อปี'],
 ['ความแน่นของแผง · GCR','ความยาวผิวโต๊ะตามแนวข้ามแถวหารด้วยระยะแถว ค่าสูงแปลว่าแถวชิดขึ้นและอาจบังกันมากขึ้น ต่างจากสัดส่วนที่ดินที่กันไว้ให้โต๊ะ'],
 ['รังสีและเงา','รังสีคือพลังงานแสงที่ตกบนแผง เงาบังทำให้รับแสงน้อยลง แผนที่สีนี้ใช้ค่าเฉลี่ยทั้งแปลง จึงยังแยกเงาจากต้นไม้รายแผงไม่ได้'],
 ['เงินลงทุน · CAPEX','เงินก้อนที่จ่ายเพื่อเริ่มโครงการ เช่น ค่าแผง โครงสร้าง ติดตั้ง และเชื่อมระบบ ลบ. ในตารางหมายถึงล้านบาท'],
 ['ค่าใช้จ่ายประจำ · OPEX','เงินที่จ่ายเพื่อให้ระบบทำงานในแต่ละปี เช่น ค่าดูแลและค่าแรงปรับมุม ค่าเปลี่ยนอุปกรณ์ก้อนใหญ่แยกตามปีที่จ่าย'],
 ['เงินสดสุทธิและอายุโครงการ','รายได้ขายไฟหักค่าดูแล ค่าเปลี่ยนอุปกรณ์ และภาษีของปีนั้น อายุโครงการคือจำนวนปีที่นำมาคิดผลตอบแทน'],
 ['อัตราคิดลด','ใช้เทียบเงินคนละเวลา ยิ่งต้องรอรับเงินนาน มูลค่าเมื่อคิดเป็นเงินวันนี้ยิ่งน้อยลงเมื่อใช้อัตราบวก'],
 ['คืนทุนปกติและคืนทุนคิดลด','แบบปกติสะสมเงินสดสุทธิจนได้เงินลงทุนคืนครบ แบบคิดลดแปลงเงินแต่ละปีกลับเป็นมูลค่าวันนี้ก่อน จึงมักใช้เวลานานกว่า'],
 ['มูลค่าสุทธิ · NPV','รวมเงินสดในอนาคตที่แปลงเป็นมูลค่าวันนี้แล้วหักเงินลงทุน ยิ่งเป็นบวกมากยิ่งเหลือเงินมากภายใต้สมมติฐานเดียวกัน'],
 ['ผลตอบแทน · IRR และ ROI','IRR เป็นอัตราผลตอบแทนต่อปีที่คำนึงถึงเวลารับเงิน ROI ในหน้านี้คือเงินสดสะสมหลังหักทุนหารด้วยทุนแรกเริ่ม คิดเป็นเปอร์เซ็นต์ตลอดโครงการ'],
 ['ต้นทุนไฟ · LCOE','ค่าใช้จ่ายตลอดโครงการหารด้วยจำนวนหน่วยไฟที่ผลิตได้ โดยคิดลดทั้งสองด้าน ยิ่งต่ำยิ่งผลิตไฟได้ถูก'],
 ['คะแนนสมดุล','ในแต่ละด้าน ระบบเทียบผังที่ดีที่สุดและแย่ที่สุดในชุดค้นหา ให้คะแนนมากเมื่อไฟและมูลค่าสุทธิสูง หรือต้นทุนต่ำ แล้วเฉลี่ยตามน้ำหนัก คะแนนเต็ม 100 ไม่ใช่โอกาสสำเร็จ'],
 ['ผ่าน / ไม่ผ่าน · GO / NO-GO','บอกว่าผ่านเงื่อนไขที่ตั้งไว้หรือไม่ สำหรับระบบหมุนต้องคุ้มกว่าแบบคงที่ด้วย เครื่องหมาย — หมายถึงไม่มีค่าที่แสดงได้หรือไม่ได้ประเมิน'],
 ['ทางเลือกที่ต้องแลกกัน · Pareto','กลุ่มผังที่ถ้าอยากได้ไฟเพิ่มจะต้องจ่ายเพิ่ม หรือถ้าอยากจ่ายน้อยลงจะต้องยอมได้ไฟน้อยลง เมื่อเทียบเฉพาะผังที่ลอง'],
 ['ความเสี่ยงและการทดสอบความไว','กรณีฐานใช้ค่าที่กรอก กรณีแย่หรือดีลองเปลี่ยนหลายค่า ส่วนการทดสอบความไวเปลี่ยนทีละอย่างเพื่อดูว่าตัวไหนกระทบผลมากที่สุด'],
 ['ข้อมูลอากาศ · PVGIS / TMY','PVGIS เป็นแหล่งข้อมูลแสงแดดและอากาศ ส่วน TMY คือปีตัวแทนที่รวมเดือนจากหลายปี ใช้ประมาณไฟทั้งปี ไม่ใช่พยากรณ์อากาศปีหน้า'],
 ['ความไม่แน่นอน · P50 / P90','ค่าผลผลิตที่ประเมินว่ามีโอกาสผลิตได้ถึงหรือเกิน 50% หรือ 90% ตามลำดับ โปรแกรมยังไม่มีข้อมูลเพียงพอที่จะสรุปสองค่านี้']
]
const glossary=()=>terms.map(([word,meaning])=>'<section class="term"><h3>'+word+'</h3><p>'+meaning+'</p></section>').join('')
function openGuide(title,html,tabs={},current=''){
 const dialog=$('guide')
 $('guideTitle').textContent=title
 $('guideContent').innerHTML=html
 const menu=$('guideTabs')
 menu.replaceChildren()
 for(const [k,[label,heading,content]] of Object.entries(tabs)){
  const button=document.createElement('button')
  button.type='button';button.textContent=label
  button.setAttribute('aria-pressed',k===current)
  button.onclick=()=>{openGuide(heading,content(),tabs,k);menu.children[Object.keys(tabs).indexOf(k)].focus({preventScroll:true})}
  menu.append(button)
 }
 if(!dialog.open)dialog.showModal()
 dialog.scrollTop=0
 $('guideClose').onclick=()=>dialog.close()
}
export function explainMetrics({p,s},names,weights,results,choice){
 const check=financialCheck(p,s,results,choice)
 const tabs={
  goals:['เป้าหมาย','เลือกเป้าหมายแบบไหนดี',()=>dictionary(names,weights,results?.winners,p)],
  rules:['เกณฑ์การเงิน','ผังนี้ผ่านเกณฑ์ไหม',()=>check.html],
  words:['คำศัพท์','คำศัพท์ใน SolarFlow',glossary]
 }
 if(!results)delete tabs.goals
 const show=k=>openGuide(tabs[k][1],tabs[k][2](),tabs,k)
 $('book').onclick=()=>show('goals')
 $('criteria').textContent='เกณฑ์การเงิน · '+check.verdict+'   ⓘ'
 $('criteria').classList.toggle('warn',check.verdict!=='ผ่าน')
 $('criteria').onclick=()=>show('rules')
 const labels=$('values').querySelectorAll('small')
 const metrics=[['energyInfo','ผลิตไฟได้เท่าไร',energy],['capexInfo','เงินลงทุนมาจากไหน',capital],['paybackInfo','ระยะคืนทุนคิดอย่างไร',recovery],['irrInfo','ผลตอบแทนต่อปีคิดอย่างไร',rateOfReturn],['npvInfo','ลงทุนแล้วเหลือเงินเท่าไร',valueToday],['lcoeInfo','ไฟหนึ่งหน่วยต้นทุนเท่าไร',unitCost]]
 metrics.forEach(([id,title,content],i)=>{
  const btn=document.createElement('button')
  btn.id=id;btn.className='guideIcon';btn.type='button';btn.title=title
  btn.setAttribute('aria-label',title);btn.setAttribute('aria-haspopup','dialog')
  btn.innerHTML='<svg width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><circle cx="10" cy="10" r="8.4"/><path d="M10 9v5M10 6v.3"/></svg>'
  btn.onclick=()=>openGuide(title,content(p,s),tabs)
  labels[i].append(btn)
 })
}
export function explainFields(){
 const help={
 cost:'ราคาเหมารวมต่อวัตต์ ถ้าแยกราคาครบทุกส่วนแล้วให้ตั้งเป็น 0 เพื่อไม่ให้บวกซ้ำ',
 panelCost:'บวกเฉพาะค่าแผงที่ยังไม่รวมในราคาเหมา',mountCost:'ค่าโครงยึดแผงเพิ่มเติมต่อวัตต์',inverterCost:'ค่าเครื่องแปลงไฟตรงเป็นไฟสลับเพิ่มเติมต่อวัตต์',installCost:'ค่าแรงและติดตั้งเพิ่มต่อวัตต์',
 seasonalStructure:'บวกเฉพาะผังปรับมุมด้วยมือตามฤดู',seasonalLabor:'ค่าแรงปรับแผงทุกครั้งรวมกันในหนึ่งปี',
 trackerCost:'ค่าโครงหมุนเพิ่มต่อวัตต์ เฉพาะระบบมีมอเตอร์',motorCost:'คูณจำนวนมอเตอร์ที่ใช้จริงในผัง',gridCost:'เงินก้อนสำหรับต่อไฟเข้าระบบผู้รับซื้อ',landCost:'ค่าที่ดินที่จ่ายครั้งแรก',civilFixed:'งานปรับพื้นที่ ถนน และโครงสร้างพื้นฐาน',electricalCost:'ค่าเดินสายและอุปกรณ์ไฟฟ้าเพิ่มเติมทั้งโครงการ',
 motorReplacement:'ค่าเปลี่ยนต่อหนึ่งตัว คูณจำนวนมอเตอร์เมื่อครบแต่ละรอบ',motorYear:'เปลี่ยนทุกกี่ปี เว้นปีสุดท้ายของโครงการ',replacementPct:'คิดเป็นสัดส่วนของเงินลงทุนทั้งหมด',inverterYear:'เปลี่ยนครั้งเดียวในปีที่ระบุ นับจากเริ่มโครงการ',
 price:'รายได้สำหรับไฟสุทธิหนึ่งหน่วย หรือ 1 kWh',discount:'อัตราที่ใช้แปลงเงินในอนาคตเป็นมูลค่าวันนี้ ยิ่งสูง เงินที่ได้ช้ายิ่งมีค่าน้อยลง',
 opexPct:'ค่าใช้จ่ายประจำต่อปี เช่น 1.5% ของเงินลงทุน 1 ล้านบาท เท่ากับ 15,000 บาทต่อปี',lifetime:'จำนวนปีที่ใช้รวมรายได้และค่าใช้จ่าย',degradation:'ไฟที่แผงผลิตได้ลดลงกี่เปอร์เซ็นต์จากปีก่อน',
 financePct:'บวกเพียงครั้งเดียวตอนเริ่ม ไม่ได้จำลองการผ่อนเงินกู้',taxPct:'หักจากเงินสดก่อนภาษีเฉพาะปีที่เป็นบวก เป็นสมมติฐานอย่างง่าย',
 maxPayback:'กำหนดว่าค่าเพิ่มของระบบหมุนต้องได้คืนในกี่ปี และต้องไม่เกินอายุโครงการ',minGain:'กำหนดว่าแผงหมุนต้องเพิ่มไฟต่อไร่อย่างน้อยกี่เปอร์เซ็นต์จากแบบคงที่',
 minNPV:'เงินขั้นต่ำที่ต้องเหลือหลังแปลงเงินในอนาคตเป็นมูลค่าวันนี้แล้วหักทุน ตั้ง 0 เพื่อให้ไม่ติดลบ',maxLCOE:'ต้นทุนไฟต่อหน่วยสูงสุดที่ยอมรับ ตั้งแยกจากราคาขายไฟ',
 ratio:'กำลังตามป้ายแผงทั้งหมดหารด้วยกำลังเครื่องแปลงไฟ',wp:'กำลังของแผงหนึ่งแผ่นตามป้ายผู้ผลิต',tableGap:'เว้นระหว่างโต๊ะที่อยู่ข้างกันในแถวเดียว',clearance:'ระยะจากดินถึงขอบแผงที่ต่ำที่สุด',mechanicalGap:'พื้นที่เผื่อให้แผงหมุนได้',drainWidth:'กันพื้นที่ระบายน้ำเพิ่มทั้งสองข้างถนน',
 windStow:'เมื่อลมถึงความเร็วนี้ ระบบจะพับแผงไปมุมพัก',stowAngle:'องศาที่แผงหยุดเมื่อมีลมแรงหรือกลางคืน',trackingAvailability:'สัดส่วนเวลาที่ระบบหมุนพร้อมใช้งาน',downtime:'เวลาเสียเพิ่มจากที่หักไปแล้ว อย่านับช่วงเดิมซ้ำ',motorWh:'ไฟที่มอเตอร์หนึ่งตัวใช้ต่อวัน 1,000 Wh เท่ากับ 1 หน่วย',auxKw:'กำลังอุปกรณ์เสริมที่ใช้ไฟต่อเนื่องทั้งปี',
 availability:'สัดส่วนเวลาที่โรงไฟฟ้าพร้อมผลิต',curtailment:'ไฟที่ผลิตได้แต่ถูกจำกัดไม่ให้ส่งขาย',albedo:'สัดส่วนแสงที่พื้นสะท้อนกลับ เช่น 0.2 เท่ากับ 20%',bifaciality:'ด้านหลังแผงตอบสนองต่อแสงกี่เปอร์เซ็นต์เทียบด้านหน้า กรอก 0 สำหรับแผงหน้าเดียว',iam:'ค่าที่ใช้หักแสงเมื่อแดดส่องเฉียงมาก',soiling:'ไฟที่หายไปจากฝุ่นและคราบ',mismatch:'ไฟที่เสียไปเมื่อแผงในชุดทำงานไม่เท่ากัน',dcLoss:'ไฟที่สูญเสียก่อนเข้าเครื่องแปลงไฟ',acLoss:'ไฟที่สูญเสียหลังแปลงเป็นไฟสลับ',inverterEfficiency:'แปลงไฟได้กี่เปอร์เซ็นต์ของกำลังที่รับเข้า',powerCoeff:'กำลังแผงเปลี่ยนกี่เปอร์เซ็นต์เมื่ออุณหภูมิเซลล์เพิ่ม 1°C'
 }
 for(const [key,text] of Object.entries(help)){
  const field=$('f_'+key)
  if(!field)continue
  const hint=document.createElement('small')
  hint.textContent=text;hint.className='fieldHint';hint.id='hint_'+key
  field.setAttribute('aria-describedby',hint.id)
  field.after(hint)
 }
}
