// Approximate Thai seasons. Sun geometry uses one local instant, not an average.
export function timePicker(host,time){
 const bar=host.querySelector('.sf3bar')
 const date=bar.querySelectorAll('input')[1]
 const [clock,angle,month,mode]=bar.querySelectorAll('output')
 const reset=bar.querySelector('button'),note=bar.querySelector('.sf3note')
 time.type=date.type='hidden'
 const hours=[['06:00–08:00',420],['08:00–10:30',555],['10:30–13:30',720],['13:30–16:00',885],['16:00–18:00',1020]]
 const seasons=[['ฤดูร้อน','กลาง ก.พ.–กลาง พ.ค.',105],['ฤดูฝน','กลาง พ.ค.–กลาง ต.ค.',227],['ฤดูหนาว','กลาง ต.ค.–กลาง ก.พ.',349]]
 const remembered=host.parentElement._solarView||{}
 time.value=remembered.hour??885
 date.value=remembered.day??105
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
 </style><div class="sf-choices sf-seasons" role="group" aria-label="ฤดูกาลโดยประมาณ"></div>
 <div class="sf-choices sf-periods" role="group" aria-label="ช่วงเวลา"></div>
 <div class="sf-meta" aria-live="polite">เงาตัวอย่าง</div>`
 const meta=bar.querySelector('.sf-meta')
 meta.append(month,clock,document.createElement('span'),angle,mode,reset)
 bar.append(note,time,date)
 meta.title='ใช้วันตัวแทนของฤดูและเวลากึ่งกลางของช่วง เงาจำลองจากตำแหน่งดวงอาทิตย์ ไม่รวมเมฆฝน'
 function group(selector,items,input){
  const row=bar.querySelector(selector)
  for(const item of items){
   const [text]=item,v=item.at(-1),button=document.createElement('button')
   button.type='button';button.textContent=text
   if(item.length===3){const el=document.createElement('small');el.textContent='('+item[1]+')';button.append(el)}
   button.setAttribute('aria-pressed',String(+input.value===v))
   button.onclick=()=>{
    input.value=v
    for(const b of row.children)b.setAttribute('aria-pressed',String(b===button))
    host.parentElement._solarView={hour:+time.value,day:+date.value}
    input.dispatchEvent(new Event('input'))
   }
   row.append(button)
  }
 }
 group('.sf-seasons',seasons,date)
 group('.sf-periods',hours,time)
}

