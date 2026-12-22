// Portable viewer. Keep the archived calculations and template intact.
const fs=require('fs'),es=require('esbuild')
process.chdir(__dirname)
async function build(){
 const js=(await es.build({absWorkingDir:__dirname,entryPoints:['demo.js'],bundle:true,write:false,minify:true,plugins:[{
  name:'time-controls',setup(builder){
   builder.onLoad({filter:/[\\/]web[\\/]scene\.js$/},({path})=>({contents:fs.readFileSync(path,'utf8')
    .replace("from './timePicker'","from '../demo/optTime'")
    .replace('timePicker(host,time)','const cleanup=timePicker(host,time,{...p,year:2025})')
    .replace('observer.disconnect()','cleanup();observer.disconnect()')
    .replace('resize();updateSun()', "host.querySelector('.sf-meta').prepend(angle,mode);resize();updateSun()")}))
  }
 }]})).outputFiles[0].text
 let html=fs.readFileSync('demo.html','utf8')
 for(const family of ['manrope','noto-sans-thai']){
  const dir='../node_modules/@fontsource-variable/'+family
  html=html.replace('FONT_'+family,fs.readFileSync(dir+'/files/'+family+'-'+(family==='manrope'?'latin':'thai')+'-wght-normal.woff2').toString('base64'))
 }
 const notice=['three','@fontsource-variable/manrope','@fontsource-variable/noto-sans-thai'].map(name=>name+'\n'+fs.readFileSync('../node_modules/'+name+'/LICENSE','utf8')).join('\n')
 fs.writeFileSync('../../SolarFlow-Time.html',html.replace('/*APP*/',()=>js.replace(/<\/script/gi,'<\\/script')).replace('NOTICES',()=>notice.replace(/--/g,'–')))
}
build()
