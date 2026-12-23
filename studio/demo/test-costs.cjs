const {chromium}=require('playwright-core'),assert=require('node:assert/strict')
;(async()=>{
 const root=process.argv[2]||'http://127.0.0.1:8784/'
 const browser=await chromium.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']})
 try{
 async function test(live){
 const page=await browser.newPage({viewport:live?{width:1366,height:850}:{width:375,height:812}})
 const errors=[]
 page.on('pageerror',e=>{errors.push(e);console.error(e.message)})
 page.setDefaultTimeout(25000)
 await page.goto(root+(live?'live.html':'')+'?edit='+Date.now(),{waitUntil:'domcontentloaded'})
 const click=s=>page.click(s),txt=s=>page.innerText(s)
 await page.waitForSelector('#values b',{timeout:180000})
 const original=await txt('#values')
 console.log(live,original.slice(0,90))
 await click('#values>div:nth-child(2) b')
 await click('#cancelCosts')
 await click('#editCosts')
 const price='[data-key=cost] .unitPrice'
 await page.fill(price,'14000')
 await click('#addCost')
 await page.fill('.itemName','Fence <b>test</b>')
 await page.fill('.quantity','3')
 await page.fill('[data-key=custom] .unitPrice','1000')
 assert(await page.locator('#costEditor').evaluate(d=>d.scrollWidth<=d.clientWidth+1))
 const total=await txt('#previewTotal')
 console.log(live,total)
 async function save(){
 await click('#saveCosts')
 await page.waitForFunction(()=>!document.querySelector('#costEditor')||(!document.querySelector('#saveCosts').disabled&&document.querySelector('#costError').textContent),null,{timeout:200000})
 if(await page.locator('#costEditor').count())throw Error(await txt('#costError'))
 }
 await save()
 console.log(live,'saved',(await txt('#values')).slice(0,95))
 assert.notEqual(original,await txt('#values'))
 await click('#capexInfo')
 const bill=await txt('#guideContent')
 assert(bill.includes('Fence <b>test</b>'),bill.slice(0,350))
 assert(bill.includes(total.split(' ')[0]),bill.slice(0,450))
 await click('#guideClose')
 await click('#editCosts')
 await click('[data-key=custom] .deleteCost')
 await click('#restoreCost')
 await save()
 assert.equal(original,await txt('#values'))
 assert.deepEqual(errors,[])
 console.log(live?'live OK':'demo OK')
 }
 for(const r of await Promise.allSettled([test(true),test(false)]))if(r.status==='rejected'){console.error(r.reason);process.exitCode=1}
 }finally{await browser.close()}
})()
