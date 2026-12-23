const fs=require('fs'),es=require('esbuild')
process.chdir(__dirname)
const src=fs.readFileSync('demo/optimizer.js','utf8')
const cut=(a,b)=>src.slice(src.indexOf(a),src.indexOf(b))
const frontend=cut('const group=', 'function settings(')+cut('import {scene}',"$('dismiss').onclick")+
`function sync(){}
function identity(x){
 return ['kind','pitch','tilt','azimuth','rows','cols'].map(k=>k==='kind'?x[k]:Number.isInteger(x[k])?x[k].toFixed(1):x[k]).join('_')
}
async function api(path,{p:target}){
 if(target.changedCosts)return (await import('./bridge')).localApi(path,{p:target})
 const file=results.files[identity(target)]
 if(!file)throw Error('ไม่มีข้อมูลผังนี้')
 const response=await fetch('./'+file)
 if(!response.ok)throw Error('โหลดผังไม่สำเร็จ')
 return response.json()
}
async function applyCosts(patch){
 const next={...p,...patch}
 const {localApi}=await import('./bridge')
 const updated=await localApi('/detail',{p:next})
 const fields=['kind','tilt','pitch','azimuth','rows','cols','annual','motors','panels','shade']
 const items=results.items.map(x=>Object.fromEntries(fields.map(k=>[k,x[k]])))
 const ranking=await localApi('/reprice',{p:next,items,weights:q.weights,rai:updated.s.rai})
 if(ranking.base)ranking.base.seasonal=(await localApi("/detail",{p:{...next,...param(ranking.base)}})).s.seasonal
 const current=ranking.items.findIndex(x=>identity(x)===identity(next))
 const previous=$('goal').value
 p=next;data=updated;Object.assign(results,ranking)
 choice=ranking.items[current]||null
 $('goal').innerHTML=goalOptions(objectives,ranking.winners)
 $('goal').value=ranking.winners[previous]===current?previous:''
 $('goalDescription').textContent=describeGoal($('goal').value)
 $('reset').textContent=ranking.winners.score==null?'มูลค่าสุทธิสูงสุด':'แบบสมดุล'
 render()
 status((ranking.winners.score==null?'ไม่มีแบบผ่านเกณฑ์การเงิน · ':'')+'ใช้ราคาใหม่แล้ว · คงผังที่ดูไว้ เลือกเป้าหมายเพื่อดูอันดับใหม่')
}
`+cut('function render()', "$('stop').onclick=")+cut('const table=', 'function reset()')+
`async function start(){
 status('กำลังโหลดผลการศึกษา…')
 results=await (await fetch('./results.json')).json()
 p=results.defaults;q=results.q
 $('goal').innerHTML=goalOptions(objectives,results.winners)
 $('reset').onclick=()=>{const key=results.winners.score==null?'npv':'score';$('goal').value=key;return select(results.items[results.winners[key]])}
 await $('reset').onclick()
 mode(true)
}
start().catch(e=>status(e.message,true))
`
const js=es.buildSync({nodePaths:process.env.NODE_PATH?[process.env.NODE_PATH]:[],stdin:{contents:frontend,resolveDir:__dirname+'/demo'},bundle:true,write:false,minify:true,legalComments:'inline'}).outputFiles[0].text
let html=fs.readFileSync('demo/optimizer.html','utf8').split('<script>')[0]
html=html.replace('href="/original"','href="./viewer.html"').replace('เดโมเดิม ↗','เดโม 3 แบบ ↗').replace('SolarFlow · Optimizer','SolarFlow · Demo')
.replace('<button id="setup">ตั้งค่า</button>','<a style="color:white;background:#105446;border-radius:8px;padding:8px;font-size:13px;text-decoration:none;white-space:nowrap" href="./live.html">นำเข้าโฉนด</a>')
.replace('คืนค่าตั้งต้น','แบบสมดุล')
.replace(/<div id="controls"[\s\S]*?<progress hidden><\/progress>/,'<p style="margin:12px 0;padding:9px;background:#fff2d5;border-radius:8px"><a href="./live.html"><b>คำนวณสดจากพื้นที่ของคุณ ↗</b></a><br>ผลจำลองล่วงหน้า 11,152 แบบ · เลือกเป้าหมายเพื่อเปลี่ยนผัง หรือเปิดเปรียบเทียบเพื่อดูระบบอื่น</p>')
.replace(/<dialog id="settings"[\s\S]*?<\/dialog>/,'')
.replace('<div id="resultPanel">','<div id="resultPanel" hidden>')
.replace('id="compare"','id="compare" disabled')
fs.writeFileSync('../docs/index.html',html+'<script>'+js.replace(/<\/script/gi,'<\\/script')+'</script></body></html>')



