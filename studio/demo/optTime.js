let remembered
export function timePicker(host,time,p){
 const bar=host.querySelector('.sf3bar')
 const date=bar.querySelectorAll('input')[1]
 const [clock,angle,month,mode]=bar.querySelectorAll('output')
 const reset=bar.querySelector('button'),note=bar.querySelector('.sf3note')
 date.type='hidden'
 const hours=[['06:00–08:00',420],['08:00–10:30',555],['10:30–13:30',720],['13:30–16:00',885],['16:00–18:00',1020]]
 const year=p.year,origin=Date.UTC(year,0,1),dayMs=86400000
 const days=(Date.UTC(year+1,0,1)-origin)/dayMs
 const dayOf=md=>Math.round((Date.parse(year+'-'+md+'T00:00:00Z')-origin)/dayMs)+1
 const iso=d=>new Date(origin+(d-1)*dayMs).toISOString().slice(0,10)
 const starts=[p.summerStart||'02-15',p.rainStart||'05-15',p.winterStart||'10-15'].map(dayOf)
 const wrap=d=>(d-1+days)%days+1
 const label=d=>new Date(origin+(d-1)*dayMs).toLocaleDateString('th-TH',{day:'numeric',month:'short',timeZone:'UTC'})
 const inSeason=d=>d>=starts[2]||d<starts[0]?2:d>=starts[1]?1:0
 const seasons=['ฤดูร้อน','ฤดูฝน','ฤดูหนาว'].map((title,i)=>{
   const start=starts[i],stop=starts[(i+1)%3]
   const preset=dayOf(['04-15','08-15','12-15'][i])
   const target=inSeason(preset)===i?preset:wrap(start+Math.floor((stop-start+days)%days/2))
   return [title,label(start)+'–'+label(wrap(stop-1)),target]
 })
 time.min=360;time.max=1080;time.step=1;time.type='range'
 time.setAttribute('aria-label','เวลาแสงอาทิตย์ 06:00 ถึง 18:00')
 time.value=remembered?.minutes??885
 date.value=remembered?.year===year?remembered.day:seasons[0][2]
 date.max=days
 bar.innerHTML=`<style>
 .sf3view {container-type:inline-size}
 .sf3view .sf3bar{width:min(630px,calc(100% - 20px));display:flex;flex-direction:column;align-items:stretch;padding:10px;gap:7px;border-radius:16px}
 .sf3view .sf-choices{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:4px}
 .sf3view .sf-seasons{grid-template-columns:repeat(3,minmax(0,1fr))}
 .sf3view .sf-choices button{transition:none;display:block;background:#e9efec;color:#244638;padding:7px 1px;font:inherit;font-size:13px;font-weight:650;white-space:nowrap;min-width:0;border:1px solid transparent;border-radius:8px}
 .sf3view .sf-choices button:hover{border-color:#227862}
 .sf3view .sf-choices button[aria-pressed=true]{background:#104f43;color:#fff}
 .sf3view .sf-choices button small{display:block;color:inherit;font-size:11px;font-weight:500}
 .sf3view .sf-meta{display:flex;align-items:center;gap:7px;font-size:12px;line-height:1.4}
 .sf3view .sf-meta span{flex:1}
 .sf3view .sf-meta button{padding:5px 8px;white-space:nowrap}
 .sf3view .sf-meta output{color:#23473b;font-weight:700}
 .sf3view .sf3note{display:none}
 .sf3view .sf3bar button:focus-visible{outline:2px solid #e4a13e;outline-offset:1px}
 @container(max-width:540px){
 .sf3view .sf3bar{bottom:4px;width:calc(100% - 10px);padding:6px;gap:4px}
 .sf3view .sf-choices{gap:3px}
 .sf3view .sf-choices button{padding:4px 0;font-size:clamp(10px,2.85cqw,13px);min-height:32px;letter-spacing:-.3px}
 .sf3view .sf-seasons button{font-size:12px}
 .sf3view .sf-choices button small{font-size:clamp(9px,2.65cqw,11px);white-space:normal}
 .sf3view .sf-meta{font-size:11px;gap:4px}
 .sf3view .sf-meta output:last-of-type{display:none}
 }
 @container(max-width:365px){.sf3view .sf-meta output:nth-last-of-type(2){display:none}
 .sf3view .sf-choices:not(.sf-seasons) button{white-space:normal;line-height:1.2}}
 .sf3view input[type=hidden]{display:none}
 .sf3view .sf-meta input[type=date]{width:120px;max-width:42%;font:inherit;color:#104f43;background:transparent}
 .sf3view .sf-time{display:flex;align-items:center;gap:8px}
 .sf3view .sf-time button{min-width:36px;height:29px}
 .sf3view .sf-time input{flex:1;cursor:pointer;touch-action:pan-y}
 .sf3view .sf-time output{font-size:16px;color:#104f43}
 .sf3view .sf-time span{font-size:11px;color:#5f716e}
 @container(max-width:440px){
 .sf3view .sf-choices:not(.sf-seasons) button{white-space:normal;line-height:1.2;font-size:11px}
 .sf3view .sf-meta output{display:none}
 .sf3view .sf-time{gap:5px}
 }
 </style><div class="sf-choices sf-seasons" role="group" aria-label="ฤดูกาลโดยประมาณ"></div>
 <div class="sf-choices sf-periods" role="group" aria-label="ช่วงเวลา"></div>
 <div class="sf-time"><button type="button" aria-label="เล่นเวลา">▶</button><span>06:00</span></div>
 <div class="sf-meta"><input type="date" aria-label="วันที่จำลอง"></div>`
 const meta=bar.querySelector('.sf-meta'),calendar=meta.querySelector('input')
 calendar.min=iso(1);calendar.max=iso(days)
 meta.append(document.createElement('span'),reset)
 const line=bar.querySelector('.sf-time'),play=line.querySelector('button')
 const end=document.createElement('span');end.textContent='18:00'
 line.append(time,end,clock)
 bar.append(note,date)
 let tick=null
 function stop(){
   clearInterval(tick);tick=null;play.textContent='▶';play.setAttribute('aria-label','เล่นเวลา')
 }
 function change(input,value){
   input.value=value;input.dispatchEvent(new Event('input'))
 }
 function group(selector,items,input){
   const row=bar.querySelector(selector)
   return items.map(([title,desc,value])=>{
     const b=document.createElement('button')
     b.type='button';b.textContent=title
     if(value!=null){
       const small=document.createElement('small');small.textContent='('+desc+')';b.append(small)
     }else{
       const [from,to]=title.split('–')
       b.replaceChildren(from+'–',document.createElement('wbr'),to)
     }
     b.onclick=()=>{stop();change(input,value??desc)}
     row.append(b);return b
   })
 }
 const choice=group('.sf-seasons',seasons,date),period=group('.sf-periods',hours,time)
 function sync(){
   const minutes=+time.value,day=+date.value
   remembered={year,minutes,day}
   calendar.value=iso(day)
   choice.forEach((button,i)=>button.setAttribute('aria-pressed',String(inSeason(day)===i)))
   const current=[480,630,810,960,1081].findIndex(limit=>minutes<limit)
   period.forEach((button,i)=>button.setAttribute('aria-pressed',String(current===i)))
   time.setAttribute('aria-valuetext',String(Math.floor(minutes/60)).padStart(2,'0')+':'+String(minutes%60).padStart(2,'0'))
 }
 calendar.onchange=()=>{
   stop()
   if(calendar.value&&calendar.validity.valid)change(date,dayOf(calendar.value.slice(5)))
   else sync()
 }
 time.addEventListener('input',e=>{if(e.isTrusted)stop();sync()})
 date.addEventListener('input',sync)
 play.onclick=()=>{
   if(tick!==null){stop();return}
   if(+time.value>=1080)change(time,360)
   play.textContent='Ⅱ';play.setAttribute('aria-label','หยุดเวลา')
   tick=setInterval(()=>{
     change(time,Math.min(+time.value+5,1080))
     if(+time.value>=1080)stop()
   },140)
 }
 sync()
 return stop
}
