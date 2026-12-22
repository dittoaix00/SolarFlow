// Dependency-free SVG for either a single simulation or a full optimizer sweep.
const fixed = (x, n=2) => x.toLocaleString('en-US',{maximumFractionDigits:n})
const colors = ['#126352','#4161a1','#94622e','#8a508e']
const finite = Number.isFinite
const same = (a,b) => a===b || (finite(a)&&finite(b)&&Math.abs(a-b)<1e-6)
const keys = ['kind','rows','cols','pitch','tilt','azimuth']
const match = (a,b,omit) => keys.every(k=>k===omit||same(a[k],b[k]))
const scaled = (item,k) => finite(item[k])? item[k]/({annual:1000,npv:1e6,capex:1e6}[k]||1):null

function chart(title,note,sets,{names,zero=false}={}){
  const all = sets.flatMap(s=>s.data)
  const valid = all.filter(p=>finite(p.x)&&finite(p.y))
  const frame = graph => '<div class="sfplot"><b>'+title+'</b>'+graph+'<div class="sfhint">'+note+'</div></div>'
  if(!valid.length) return frame('<p>ยังไม่มีข้อมูลสำหรับกราฟนี้</p>')
  const bounds = (key,start) => {
    let lo=start?0:Infinity,hi=start?0:-Infinity
    for(const a of valid){lo=Math.min(lo,a[key]);hi=Math.max(hi,a[key])}
    if(hi===lo) {const pad=Math.max(.01,Math.abs(lo)*.02); hi+=pad;lo-=pad}
    return [lo,hi]
  }
  const [xl,xh] = bounds('x',false), [yl,yh] = bounds('y',zero)
  const X=x=>+(69+270*(x-xl)/(xh-xl)).toFixed(2)
  const Y=y=>+(135-115*(y-yl)/(yh-yl)).toFixed(2)
  const tick=(v,span)=>fixed(v,Math.max(0,Math.min(6,2-Math.floor(Math.log10(span)))))
  let svg='<svg role="img" aria-label="'+title+'" viewBox="0 0 365 163">'
  for(let i=0;i<4;++i){
    const v=yl+i*(yh-yl)/3,y=Y(v)
    svg+='<path stroke="#dbe5dc" d="M68 '+y+'h273"/><text text-anchor="end" x="61" y="'+(y+4)+'">'+tick(v,yh-yl)+'</text>'
  }
  let ticks=names||[xl,(xl+xh)/2,xh].map(v=>[v,tick(v,xh-xl)])
  for(const [v,name] of ticks) if(v>=xl&&v<=xh)
    svg+='<text x="'+X(v)+'" y="155" text-anchor="middle">'+name+'</text>'
  let markers=''
  for(const {data,color,joined,active} of sets){
    const points=data.filter(d=>finite(d.x)&&finite(d.y))
    if(joined&&points.length===data.length)
      svg+='<polyline fill="none" stroke="'+color+'" stroke-width="'+(active?2.7:1.6)+'" points="'+points.map(p=>X(p.x)+','+Y(p.y)).join(' ')+'"/>'
    for(const q of points){
      const dot='<circle cx="'+X(q.x)+'" cy="'+Y(q.y)+'" r="'+(q.chosen?5:active?2.8:2.2)+'" fill="'+(q.chosen?'#df640f':color)+'" '+(q.chosen?'stroke="white" stroke-width="1.5"':'')+'><title>'+q.label+' · '+fixed(q.y,4)+'</title></circle>'
      if(q.chosen) markers+=dot
      else svg+=dot
    }
  }
  return frame(svg+markers+'</svg>')
}

export function graphs(el,items,selected,base=[]){
  if(!selected){el.replaceChildren();return}
  const results = items.filter(r=>!match(r,selected)).concat(selected)
  const plots=[]
  function sweep(x,y,title){
    const mobileTilt=x==='tilt'&&(selected.motors||selected.kind==='seasonal')
    const sample=mobileTilt?{...selected,kind:'south',azimuth:180}:selected
    const rows=results.filter(r=>match(r,sample,x)).sort((a,b)=>a[x]-b[x])
    const data=rows.map(r=>({x:r[x],y:scaled(r,y),chosen:r===selected,label:fixed(r[x],3)+(x==='pitch'?' ม.':'°')}))
    const value=mobileTilt?null:scaled(selected,y)
    const n=data.filter(q=>finite(q.y)).length
    plots.push(chart(title,(mobileTilt?'ฐานคงที่หันใต้ ณ ระยะและโต๊ะเดียวกัน · ':'คงตัวแปรอื่นตามผังที่เลือก · ')+n+' จุด'+(finite(value)?' · จุดเลือก '+fixed(value,3):'')+(n===1?' · ต้องค้นหาเพิ่มเพื่อเทียบแนวโน้ม':''),
      [{data,joined:true,active:true,color:colors[0]}]))
  }
  sweep('pitch','annual','Pitch (ม.) × พลังงาน (MWh/ปี)')
  sweep('pitch','shade','Pitch (ม.) × สูญเสียจากเงา (%)')
  sweep('pitch','panels','Pitch (ม.) × จำนวนแผง')
  sweep('pitch','npv','Pitch (ม.) × NPV (ล้านบาท)')
  sweep('pitch','lcoe','Pitch (ม.) × LCOE (บาท/kWh)')
  sweep('tilt','annual','มุมเอียง (°) × พลังงาน (MWh/ปี)')
  const compare=[selected,...base.filter(Boolean).slice(0,3)]
  const series=(k,r)=>{
    if(k!=='hourly')return r[k]||[]
    if(!r.hourly?.length)return []
    const sums=Array(24).fill(0)
    r.hourly.forEach((v,i)=>sums[i%24]+=v)
    return sums.map(v=>v/(r.hourly.length/24))
  }
  function trend(k,title,names){
    const sets=compare.map((r,i)=>({
      color:colors[i],joined:true,active:!i,
      name:i?'ฐาน '+fixed(r.pitch)+' ม.':'ผังที่เลือก',
      data:series(k,r).map((v,j)=>({x:j+1,y:finite(v)?v/1000:null,label:k==='hourly'?(j+':00'):names[j]}))
    })).filter(s=>s.data.length).reverse()
    const key=sets.map(s=>'<span style="color:'+s.color+'">● '+s.name+'</span>').reverse().join('　')
    plots.push(chart(title,key,sets,{zero:true,names:names.map((n,j)=>[j+1,n]).filter(t=>t[1])}))
  }
  trend('monthly','รายเดือน (MWh)',['ม.ค.','ก.พ.','มี.ค.','เม.ย.','พ.ค.','มิ.ย.','ก.ค.','ส.ค.','ก.ย.','ต.ค.','พ.ย.','ธ.ค.'])
  trend('seasonal','รายฤดู (MWh)',['ร้อน','ฝน','หนาว'])
  trend('hourly','รายชั่วโมงเฉลี่ยทั้งปี (MWh)',Array.from({length:24},(_,i)=>i%4===0||i===23?i+' น.':''))
  function scatter(y,title,front=false){
    let count=0
    const sets=[false,true].map(top=>{
      const rows=results.filter(r=>Boolean(front&&r.pareto)===top&&r!==selected&&finite(r[y]))
      const step=Math.max(1,Math.ceil(rows.length/900))
      const data=[]
      for(let j=0;j<rows.length;j+=step){
        const r=rows[j]
        data.push({x:scaled(r,'capex'),y:scaled(r,y),label:fixed(r.pitch)+' ม. · '+fixed(r.tilt)+'°'})
      }
      count+=data.length
      return {data,color:front&&!top?'#c5d2cc':colors[0],active:top}
    })
    sets.push({data:[{x:scaled(selected,'capex'),y:scaled(selected,y),chosen:true,label:'ผังที่เลือก'}]})
    plots.push(chart(title,(front?'เขียว = Pareto ทุนต่ำและพลังงานสูง · ':'')+'แสดง '+(count+1)+' จาก '+results.length+' ผัง',sets))
  }
  scatter('annual','ทุน (ล้านบาท) × พลังงาน (MWh/ปี)')
  scatter('npv','ทุน (ล้านบาท) × NPV (ล้านบาท)')
  scatter('annual','Pareto · ทุน (ล้านบาท) × ไฟ (MWh/ปี)',true)
  el.innerHTML=`<style>
  .sfplots{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,340px),1fr));gap:12px}
  .sfplots .sfplot{padding:12px;background:white;border:1px solid #dae3dc;border-radius:12px;min-width:0;font-size:14px}
  .sfplots .sfhint{font:inherit;font-size:12px;color:#51645d}
  .sfplots svg{display:block;width:100%;height:auto;margin:5px 0;overflow:visible}
  .sfplots svg text{font:11px M,T,sans-serif;fill:#43584f}
  .sfplots .sfplot b{font-size:14px;color:#183830}
  </style><p>🟠 ผังที่เลือก · Pitch ${fixed(selected.pitch,3)} ม. · ${selected.motors?'ปรับมุมตามดวงอาทิตย์':selected.kind==='seasonal'?'ปรับมุมตามฤดู':'เอียง '+fixed(selected.tilt)+'°'} · แกนตั้งของกราฟเปรียบเทียบปรับตามช่วงข้อมูล</p><div class="sfplots">${plots.join('')}</div>`
}
