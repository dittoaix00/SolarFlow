const es=require('esbuild'),fs=require('fs'),path=require('path')
process.chdir(__dirname)
const js=es.buildSync({absWorkingDir:__dirname,entryPoints:['demo.js'],bundle:true,write:false,minify:true,legalComments:'inline'}).outputFiles[0].text
let html=fs.readFileSync('demo.html','utf8')
for(const family of ['manrope','noto-sans-thai']){
 const dir='../node_modules/@fontsource-variable/'+family
 html=html.replace('FONT_'+family,fs.readFileSync(dir+'/files/'+family+'-'+(family==='manrope'?'latin':'thai')+'-wght-normal.woff2').toString('base64'))
}
let notice=['three','@fontsource-variable/manrope','@fontsource-variable/noto-sans-thai'].map(name=>name+'\n'+fs.readFileSync('../node_modules/'+name+'/LICENSE','utf8')).join('\n')
html=html.replace('/*APP*/',()=>js.replace(/<\/script/gi,'<\\/script')).replace('NOTICES',()=>notice.replace(/--/g,'–'))
fs.writeFileSync('../../SolarFlow-Demo.html',html)

