const fs=require('node:fs'), path=require('node:path');
const {chromium}=require(path.join(process.env.USERPROFILE,'.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright'));
const items=require('./storefront.json')
;(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true})
 try{
 const p=await browser.newPage({viewport:{width:1366,height:890}})
 const result=[]
 for(let item of items){
 const res=await p.goto(item.url,{waitUntil:'domcontentloaded',timeout:30000})
 const evidence={sku:item.sku,status:res.status(),title:await p.title()}
 if(res.ok()){
 const tags=p.locator('main img')
 await tags.first().waitFor({state:'attached',timeout:5000}).catch(()=>{})
 const srcs=await tags.evaluateAll(els=>els.map(e=>e.currentSrc||e.src))
 evidence.files=item.files.map(f=>srcs.some(s=>s.includes(f)))
 evidence.first=srcs.find(s=>item.files.some(f=>s.includes(f)))
 evidence.placeholder=srcs.some(s=>s.includes('draft-placeholder'))
 }
 console.log(evidence)
 result.push(evidence)
 }
 fs.writeFileSync(path.join(__dirname,'browser-check.json'),JSON.stringify(result,null,2))
 } finally {await browser.close()}
})()
