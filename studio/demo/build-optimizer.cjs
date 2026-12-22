const es=require('esbuild'),fs=require('fs')
process.chdir(__dirname)
const js=es.buildSync({absWorkingDir:__dirname,entryPoints:['optimizer.js'],bundle:true,write:false,minify:true,legalComments:'inline'}).outputFiles[0].text
const source=fs.readFileSync('demo.html','utf8')
let html=source.split('<aside>')[0].replace(/<title>.*?<\/title>/,'<title>SolarFlow · Optimizer</title>').replace('</style>',fs.readFileSync('optimizer.css','utf8')+'</style>').replace('เทียบ 3 แบบ','เปรียบเทียบ').replace('<em></em>','<em></em><a class="desktop" href="/original" target="_blank">เดโมเดิม ↗</a><button id="setup">ตั้งค่า</button>').replace('</nav>','<select aria-label="แผนที่สี" id="heat"><option value="">สีผัง</option><option value="poa">รังสี</option><option value="yield">ไฟ/แผง</option></select></nav>')+fs.readFileSync('optimizer-body.html','utf8')
for(const family of ['manrope','noto-sans-thai']){
 const dir='../node_modules/@fontsource-variable/'+family
 html=html.replace('FONT_'+family,fs.readFileSync(dir+'/files/'+family+'-'+(family==='manrope'?'latin':'thai')+'-wght-normal.woff2').toString('base64'))
}
let notice=['three','@fontsource-variable/manrope','@fontsource-variable/noto-sans-thai'].map(name=>name+'\n'+fs.readFileSync('../node_modules/'+name+'/LICENSE','utf8')).join('\n')
fs.writeFileSync('optimizer.html',html+'<!--'+notice.replace(/--/g,'–')+'--><script>'+js.replace(/<\/script/gi,'<\\/script')+'</script></body></html>')
