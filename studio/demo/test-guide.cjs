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
  await page.locator('#f_cost').evaluate(e=>e.closest('details').open=true)
  await page.click('#f_cost >> xpath=preceding-sibling::button[1]')
  assert.match(await title(),/13,200/)
  await close()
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
 if(!live){
  assert((await title()).includes('72,336,000'))
  assert((await title()).includes('5,480 แผง × 13,200 บาท/แผง'))
 }
 await close()
 await open('paybackInfo')
 if(!live)assert((await title()).includes('6.16 ปี'))
 assert.equal(await page.locator('#guide tbody tr').count(),25)
 await close()
 await page.selectOption('#goal','annual');await wait()
 await open('criteria')
 if(!live){assert((await title()).includes('54.7 ปี'));assert.equal(await page.locator('#guide .checkBadge.warn').count(),2)}
 await close()
 await open('revenueInfo')
 if(!live){assert.match(await title(),/13,856,718.18/);assert.match(await title(),/2.50 บาทต่อหน่วย/)}
 await close()
 await page.click('#compare');
 assert.equal(await page.locator('a[href*="viewer.html"],#variants').count(),0)
 const labels=await page.locator('#compareBody [data-id]').allTextContents()
 assert(labels.includes('สมดุล')&&labels.includes('ไฟสูงสุด')&&!labels.some(t=>t.startsWith('ฐาน')))
 await page.waitForFunction(()=>['สมดุล','ไฟสูงสุด'].every(t=>document.querySelector('#plots').textContent.includes(t)))
 await page.click('#compareGuide');await page.waitForSelector('#guide[open]');await close()
 for(const selector of ['#compareBody [data-id] + button','#plots .guideIcon','#risk .caseMoney button','#risk .cashYear button','#lifeBill']){
  if(selector.includes('cashYear'))await page.locator('#risk summary').filter({hasText:'กระแสเงินสดรายปี'}).click()
  await page.locator(selector).first().click();await page.waitForSelector('#guide[open]')
  assert(!/NaN|undefined|Infinity/.test(await title()))
  if(selector.includes('caseMoney')){
   assert.match(await title(),/2.25 บาทต่อหน่วย/)
   for(const tab of await page.locator('#guideTabs button').all()){
    await tab.click()
    assert(!/NaN|undefined|Infinity/.test(await title()))
   }
  }
  await close()
 }
 await page.click('#close')
 await open('capexInfo');if(!live){
   for(const t of ['92,430,000','711 ตัว × 10,000 บาท','7,110,000','5,688 แผง × 13,200 บาท/แผง','10,238,400','17,348,400'])assert((await title()).includes(t),t)
 }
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
