const {chromium}=require('playwright-core'),assert=require('node:assert/strict')
;(async()=>{
 const root=process.argv[2]||'http://127.0.0.1:8784/'
 const browser=await chromium.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']})
 try{
 const errors=[]
 async function test(live){
 const page=await browser.newPage({viewport:live?{width:1366,height:850}:{width:375,height:812}})
 page.on('pageerror',e=>{errors.push(e);console.error(e)})
 page.setDefaultTimeout(45000)
 await page.goto(root+(live?'live.html':''),{waitUntil:'domcontentloaded'})
 const title=async()=>page.innerText('#guideContent')
 async function open(id){
  await page.click('#'+id)
  await page.waitForSelector('#guide[open]')
  assert(await page.locator('#guide').evaluate(d=>d.scrollWidth<=d.clientWidth+1))
  if(process.env.GUIDE_SCREENSHOTS)await page.screenshot({path:process.env.TEMP+'/guide-'+id+(live?'live':'demo')+'.png'})
 }
 const close=()=>page.click('#guideClose')
 const wait=async()=>{await page.waitForSelector('#resultPanel:not([hidden]), #status.bad',{timeout:210000});assert.equal(await page.locator('#status.bad').count(),0,await page.innerText('#status'))}
 await wait()
 if(live){
  await page.click('#bounds')
  for(const [k,v] of Object.entries({pitches0:6,pitches1:7,pitches2:1,tilts0:10,tilts1:10}))await page.locator('#'+k).evaluate((e,v)=>e.value=v,v)
  await page.locator('#f_cost').evaluate(e=>e.value=25)
  await page.click('#apply');await wait()
  await open('capexInfo');assert((await title()).includes('81,900,000'));await close()
  await page.click('#find');await page.waitForSelector('#pick:not([hidden])',{timeout:90000});await wait()
 }
 assert.match(await page.locator('#goal option:checked').innerText(),/★ สมดุล/)
 assert.match(await page.innerText('#goalDescription'),/คะแนนรวม/)
 if(!live)await page.click('#flat')
 const seen=new Set()
 for(const key of await page.locator('#goal option:not([disabled])').evaluateAll(xs=>xs.map(x=>x.value))){
  await page.selectOption('#goal',key)
  await wait()
  const description=await page.innerText('#goalDescription')
  assert(description.length>40)
  seen.add(description)
  const metric=await page.innerText('#goalResult')
  assert(metric.length>10&&!/undefined|NaN|—/.test(metric),key+' '+metric)
  assert(await page.locator('#pick').evaluate(el=>el.scrollWidth<=el.clientWidth+1))
 }
 assert.equal(seen.size,11)
 console.log(live?'Live':'Demo',seen.size,'goal descriptions')
 await page.selectOption('#goal','score');await wait()
 if(process.env.GUIDE_SCREENSHOTS)await page.locator('#pick').screenshot({path:process.env.TEMP+'/inline-'+(live?'live':'demo')+'.png'})
 await open('book');assert.equal(await page.locator('#guide .term').count(),11)
 await page.click('#guideTabs button:nth-child(2)')
 assert.equal(await page.locator('#guide .checkBadge.ok').count(),2)
 await page.click('#guideTabs button:nth-child(3)')
 assert((await title()).includes('เงินลงทุน · CAPEX'))
 await page.keyboard.press('Escape')
 for(const id of ['energyInfo','irrInfo','npvInfo','lcoeInfo']){
  await open(id);assert(!/NaN|undefined|Infinity/.test(await title()));await close()
 }
 await open('capexInfo')
 if(!live)assert((await title()).includes('72,336,000'))
 await close()
 await open('paybackInfo')
 if(!live)assert((await title()).includes('6.16 ปี'))
 assert.equal(await page.locator('#guide tbody tr').count(),25)
 await close()
 await page.selectOption('#goal','annual');await wait()
 await open('criteria')
 if(!live){assert((await title()).includes('54.7 ปี'));assert.equal(await page.locator('#guide .checkBadge.warn').count(),2)}
 await close()
 await page.click('#compare');await page.click('#compareGuide');await page.waitForSelector('#guide[open]');await close();await page.click('#close')
 await open('capexInfo');if(!live){assert((await title()).includes('92,430,000'));assert((await title()).includes('มอเตอร์'))}
 await close();await open('paybackInfo');if(!live)assert((await title()).includes('7.55 ปี'))
 await close()
 if(live){
  await page.click('#setup')
  await page.locator('#f_price').evaluate(e=>e.value=0)
  await page.click('#apply');await wait()
  await open('paybackInfo');assert((await title()).includes('ไม่คืนทุนใน 25 ปี'));await close()
  await page.click('#find');await page.waitForSelector('#pick:not([hidden])')
  assert.match(await page.innerText('#status'),/ไม่มีแบบผ่านเกณฑ์/)
  assert(!(await page.innerText('#goal')).includes('★'))
 }
 console.log(live?'LIVE PASS':'DEMO PASS')
 }
 await Promise.all([test(false),test(true)])
 assert.deepEqual(errors,[])
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
