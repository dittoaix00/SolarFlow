const fs=require('fs'),es=require('esbuild')
process.chdir(__dirname)
const read=f=>fs.readFileSync(f,'utf8')
let src=read('demo/optimizer.js')
const cut=(a,b,replace)=>{
 const i=src.indexOf(a),j=src.indexOf(b,i+1)
 if(i<0||j<0)throw Error(a)
 src=src.slice(0,i)+replace+src.slice(j)
}
cut('async function api(', "$('apply').onclick=", "import {localApi as api,localSearch} from './bridge'\nimport {traceDeed} from './deed'\n")
src=src.replace("fetch('/search'", "localSearch('/search'")
.replace('นำเข้าขอบแปลงแรกพร้อมช่องเว้น แล้วเลือกอากาศที่ตรงพิกัด ใช้เวลาท้องถิ่น UTC+7 ข้อมูลอยู่ในหน่วยความจำเครื่องนี้','เลือกไฟล์แปลงเดียว หากเป็นภาพหรือ PDF ให้แตะมุมตามแนวเขต ระบุเนื้อที่และทิศเหนือ แล้วกดใช้ค่า ภาพไม่มีพิกัดให้กรอกเอง · ข้อมูลไฟล์อยู่ในเบราว์เซอร์เท่านั้น')
.replace('ขอบเขต KML / KMZ / GeoJSON','โฉนด JPG / PNG / PDF หรือขอบเขต KML / KMZ / GeoJSON / CSV (x,y เมตร)')
.replace('accept=".kml','accept=".jpg,.jpeg,.png,.pdf,.csv,.kml')
.replace('id="weather" accept=".json"></label>', 'id="weather" accept=".json"></label><label class="proxy"><input type="checkbox" id="f_proxyWeather"> ยอมใช้ข้อมูลอากาศตัวอย่าง 14°N 101°E เมื่อไม่มีข้อมูลตรงพิกัด สำหรับดูผังคร่าว ๆ เท่านั้น</label><small>หากไม่เลือก ให้แนบ PVGIS TMY JSON ตรงพิกัดภายใน 100 ม. พิกัดจากไฟล์แผนที่จะใช้แทนค่าที่กรอก</small>')
.replace("$('orientation').value=p.orientation", "$('orientation').value=p.orientation;$('f_proxyWeather').checked=!!p.proxyWeather")
.replace("if(k==='land'){delete a.terrain;delete a.origin;delete a.weatherId}", `if(k==='land'){
    delete a.terrain;delete a.origin;delete a.weatherId;delete a.measured
    if(/\\.(jpe?g|png|pdf)$/i.test(file.name)){
      const field=$('land')
      if(field.tracedFile!==file){
       field.traceResult=await traceDeed(file)
       field.tracedFile=file
      }
      Object.assign(a,field.traceResult);a.measured=true;continue
    }
    if(!/\\.(csv|kmz|kml|json|geojson)$/i.test(file.name))throw Error('ชนิดไฟล์ไม่รองรับ')
   }`)
.replace("invalidate();p=a;q=b;", `if(a.polygon&&!a.weatherId&&!a.proxyWeather&&(a.lat!==14||a.lon!==101)){
    $('issue').textContent='ยังไม่มีอากาศตรงพิกัด กรุณาแนบไฟล์อากาศ หรือยืนยันใช้ข้อมูลตัวอย่างเพื่อดูผังเบื้องต้น'
    $('f_proxyWeather').closest('details').open=true
    $('f_proxyWeather').scrollIntoView({block:'center'})
    return
   }
   invalidate();p=a;q=b;`)
.replace("document.querySelector('.badge').textContent=p.polygon?", `$('sourceNote').textContent=(p.measured?'แนวเขตจากการลากและปรับสเกล · ตรวจสอบกับรังวัดอีกครั้ง · ':'')+(p.polygon&&!p.weatherId?'ใช้สภาพอากาศตัวอย่าง 14°N 101°E · ห้ามใช้ตัดสินใจลงทุน':'')
 document.querySelector('.badge').textContent=p.polygon?`)
.replace("api('/config').then", `$('import').onclick=()=>{
    settings()
    const panel=$('land').closest('details')
    for(const el of all('#settings details'))el.open=el===panel
    panel.scrollIntoView({block:'center'})
 }
 fetch('./config.json').then(r=>r.json()).then`)
.replace("controls();detail()", "controls();$('import').disabled=$('setup').disabled=$('reset').disabled=$('find').disabled=$('bounds').disabled=false;detail()")
.replace("if(id!==version)return\n  $('pick').hidden", "if(id!==version)return\n  $('plan').hidden=$('three').hidden=true;data=null;dispose?.();dispose=null;$('title').textContent='ตรวจการตั้งค่า';$('sourceNote').textContent='';\n  $('pick').hidden")
.replace('ข้อมูลไม่ผ่าน · ภาพล่าสุดที่คำนวณได้','ข้อมูลไม่ผ่าน · ปรับค่าหรือเลือกคืนค่าตั้งต้น')
.replace(' · ยังไม่อัปเดตผัง','')
.replace("status('คำนวณผังและผลผลิต…')", "status('คำนวณผังและผลผลิต…');$('sourceNote').textContent=p.polygon&&!p.weatherId?'ใช้สภาพอากาศตัวอย่าง 14°N 101°E · ห้ามใช้ตัดสินใจลงทุน':''")
const js=es.buildSync({stdin:{contents:src,resolveDir:__dirname+'/demo'},bundle:true,write:false,minify:true,legalComments:'inline'}).outputFiles[0].text
const html=read('demo/optimizer.html').split('<script>')[0]
.replace('href="/original" target="_blank">เดโมเดิม ↗','href="./">กลับเดโม')
.replace('<button id="setup">','<button id="import" class="main">นำเข้าโฉนด</button><button id="setup">')
.replace(/<button id="(import|setup|reset|find|bounds)"/g,'<button disabled id="$1"')
.replace('<aside>','<aside><p id="engineStatus" role="status">เตรียมตัวคำนวณบนอุปกรณ์นี้…</p><p id="sourceNote"></p>')
.replace('<div id="resultPanel">','<div id="resultPanel" hidden>')
.replace('id="compare"','id="compare" disabled')
.replace('</style>',`#engineStatus{font-size:13px;background:#e5f2eb;color:#124b3f;border-radius:9px;padding:9px;margin-bottom:9px}#sourceNote,.proxy{color:#874307;background:#fff1d5;border-radius:8px;padding:9px;margin:8px 0}#sourceNote:empty{display:none} .proxy{font-size:14px} #map:has(#plan[hidden] + #three[hidden]){height:0} @media(max-width:850px){header .badge,header svg{display:none}#map:has(#plan:not([hidden])){height:49dvh}header button{padding:6px}#engineStatus{font-size:12px}}@media print{#engineStatus{display:none}}</style>`)
fs.writeFileSync('../docs/live.html',html+'<script>'+js.replace(/<\/script/gi,'<\\/script')+'</script></body></html>')
for(const [a,b] of [['build/pdf.min.mjs','pdf.mjs'],['build/pdf.worker.min.mjs','pdf.worker.min.mjs'],['LICENSE','pdf-license.txt']])
 fs.copyFileSync('node_modules/pdfjs-dist/'+a,'../docs/'+b)

