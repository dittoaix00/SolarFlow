import {scene} from '../web/scene'
import {plan} from '../web/plan'
import cases from './data.json'
const $=id=>document.getElementById(id)
const num=(x,n=0)=>x.toLocaleString('en-US',{minimumFractionDigits:n,maximumFractionDigits:n})
let active=0,dispose,timer
function tell(t){clearTimeout(timer);$('tip').textContent=t;$('tip').hidden=false;timer=setTimeout(()=>$('tip').hidden=true,3200)}
const drawing=plan($('plan'),tell)
function mode(show){
 const {p,g,s}=cases[active]
 dispose?.();dispose=null
 $('three').hidden=!show;$('plan').hidden=show
 if(show){
 dispose=scene($('three'),p,g,s)
 if(!$('three').querySelector('canvas')){tell('เครื่องนี้ไม่รองรับ WebGL 2 จึงเปิดผัง 2D');return mode(false)}
 }else drawing.set({g,s},p,true)
 $('model').setAttribute('aria-pressed',show)
 $('flat').setAttribute('aria-pressed',!show)
 $('wires').hidden=show;$('zoom').hidden=show
 $('context').textContent=show?'ลากเพื่อหมุน · เลื่อนเพื่อซูม · เงาจำลอง':'ทิศเหนืออยู่ด้านบน · เลือกโต๊ะเพื่อดูรายละเอียด'
}
$('flat').onclick=()=>mode(false);$('model').onclick=()=>mode(true)
$('in').onclick=()=>drawing.scale(1.25);$('out').onclick=()=>drawing.scale(.8);$('fit').onclick=drawing.fit
$('wires').onclick=()=>{drawing.layers.electric=!drawing.layers.electric;$('wires').setAttribute('aria-pressed',drawing.layers.electric);drawing.draw()}
$('compare').onclick=()=>$('summary').showModal()
$('close').onclick=()=>$('summary').close()
$('screen').onclick=async()=>{try{document.fullscreenElement?await document.exitFullscreen():await document.documentElement.requestFullscreen()}catch{tell('กด F11 เพื่อเปิดเต็มจอ')}}
document.onfullscreenchange=()=>$('screen').textContent=document.fullscreenElement?'ออกจากเต็มจอ':'เต็มจอ'
$('print').onclick=async()=>{const prior=!!dispose;mode(false);await document.fonts.ready;drawing.fit();window.print();if(prior)mode(true)}
for(const [i,{p,s}] of cases.entries()){
 const b=document.createElement('button')
 b.dataset.variant=i;b.innerHTML='แบบ '+('ABC'[i])+'<b>'+p.pitch+' เมตร</b>';b.onclick=()=>select(i);$('variants').append(b)
 const tr=document.createElement('tr')
 tr.innerHTML='<td><button>'+('ABC'[i])+' · '+p.pitch+' ม.</button></td>'+[num(s.electrical.panels),num(s.kw/1000,3),num(s.kwh/1000),num(s.capex/1e6,2),num(s.payback,2),num(s.irr,2)+'%'].map(x=>'<td>'+x+'</td>').join('')
 tr.querySelector('button').onclick=()=>{$('summary').close();select(i)};$('rows').append(tr)
}
function select(i){
 active=i;const {p,g,s}=cases[i]
 Array.from($('variants').children).forEach((b,j)=>{b.setAttribute('aria-pressed',i===j);$('rows').children[j].classList.toggle('selected',i===j)})
 $('capacity').innerHTML=num(s.kw/1000,3)+' <span>MWp</span>'
 $('count').textContent=num(g.tables.length)+' โต๊ะ · '+num(s.electrical.panels)+' แผง · ทางว่างระหว่างแถว '+num(g.civil.aisle,2)+' ม.'
 $('values').innerHTML=[['ปีแรก (MWh)',num(s.kwh/1000)],['ลงทุน (ล้านบาท)',num(s.capex/1e6,2)],['คืนทุน (ปี)',num(s.payback,2)],['IRR โครงการ',num(s.irr,2)+'%']].map(([k,v])=>'<div><small>'+k+'</small><b>'+v+'</b></div>').join('')
 const max=Math.max(...cases.flatMap(x=>x.s.monthly))
 $('chart').innerHTML=s.monthly.map((v,j)=>'<div title="'+num(v/1000,1)+' MWh" style="height:'+v/max*100+'%"><span>'+(j+1)+'</span></div>').join('')
 const other=i===2?cases[0]:cases[2]
 $('delta').textContent='เทียบกับแถว '+other.p.pitch+' ม. ผลิตไฟปีแรก'+(i===2?'ลดลง ':'เพิ่มขึ้น ')+num(Math.abs(s.kwh-other.s.kwh)/1000)+' MWh'
 mode(!$('three').hidden)
}
$('diff').textContent='เมื่อขยับระยะแถวจาก 8 ม. เป็น 6 ม. กำลังติดตั้งเพิ่ม '+num(cases[0].s.kw-cases[2].s.kw)+' kWp และใช้เงินลงทุนเพิ่ม '+num((cases[0].s.capex-cases[2].s.capex)/1e6,2)+' ล้านบาท'
select(0)
document.fonts.ready.then(drawing.draw)
