import {sheets,SHEET_ID,BRAND_TABS,readCsv,writeCsv,istNow,exit} from '../../../.agents/skills/vip-sku-status-audit/scripts/vipops.mjs'
import fs from 'node:fs'
import assert from 'node:assert/strict'
const dir='exports/sheet-backfill/all-brands-2026-12-17/cleanup/'
const {rows,hits}=JSON.parse(fs.readFileSync(dir+'snapshot.json'))
const pilots=readCsv('exports/sku-status/aristocrat-2026-12-17/automation-plan.csv')
const plan=new Map(pilots.map(r=>[r.SKU,r]))
const api=sheets(process.argv.includes('--apply')).spreadsheets.values
async function read(){
let ranges=BRAND_TABS.flatMap(t=>['A1:B','N1:O','BH1:BN'].map(r=>"'"+t+"'!"+r))
let res=(await api.batchGet({spreadsheetId:SHEET_ID,ranges,valueRenderOption:'FORMULA'})).data.valueRanges
return Object.fromEntries(BRAND_TABS.map((t,i)=>[t,res.slice(i*3,i*3+3).map(x=>x.values)]))
}
try{
const before=await read(), changes=[],counts={},prices=[],exceptions=[],ready=[],stamp=istNow()
assert.equal(rows.length,4541)
for(let [t,i,k,a,s,id,u,m,l] of rows){
let [ab,no,ctrl]=before[t]
assert.deepEqual(ctrl[0],['Automation Status','Raw Image Links (Drive / OneDrive)','Reason','Product URL','Product Status','Shopify Product ID','Last Updated'])
assert.equal(ab[i-1][1].trim().toUpperCase(),k)
let c=ctrl[i-1]||[],reason=c[2]||''
for(let [j,old] of [[0,a],[3,u],[4,s],[5,id]])assert.equal(String(c[j]??'').trim(),old,k+' '+j)
assert(['','GO live','Dont Upload','Not to take'].includes(a))
let vs=hits[k]||[],v=vs.length===1?vs[0]:null,p=v?.product
let vis=!v?vs.length?'Duplicate':'Missing':p.status!=='ACTIVE'?p.status:!p.publishedOnPublication?'Unpublished':!v.publishedOnPublication?'Hidden':'Live'
let updates=[]
function add(j,val){assert(!c[j]);updates.push([j,val]);counts[j]=(counts[j]||0)+1}
if(!a){assert(t==='Caprese'&&!vs.length);add(0,'Dont Upload')}
let review=[]
if(!vs.length)review.push(/AW26/.test(reason)?'AW26 pending image link':/11 Dec/.test(reason)?'11 Dec new SKU - verify listing readiness':/New SKU/.test(reason)?'Await content and images':/shared EAN/.test(reason)?'Check shared Aura barcode':'Verify missing SKU before onboarding')
if(vs.length>1)review.push('Choose correct Shopify variant')
if(v){
if(!id)add(5,p.id)
if(!s)add(4,p.status==='ACTIVE'?'Active':'Draft')
if(!u&&vis==='Live')add(3,'https://vipbags.com/products/'+p.handle+'?variant='+v.id.split('/').pop())
if(s&&s.toUpperCase()!==p.status)review.push('Check sheet status '+s+' vs '+p.status)
if(a==='GO live'&&vis!=='Live')review.push('GO live but colour hidden')
if(p.vendor==='free')review.push('Confirm free gift mapping')
let diff=[]
if(!+m||!+l)diff.push('Incomplete sheet prices')
else{if(+v.price!==+l)diff.push('LP');if(+v.compareAtPrice!==+m)diff.push('MRP')}
prices.push([t,i,k,vis,m,l,v.compareAtPrice,v.price,diff.join(' + ')||'Match',a,reason])
if(t==='Aristocrat'&&plan.has(k)){
let r=plan.get(k)
assert(a==='Dont Upload'&&!/delist/i.test(reason)&&+m===+r['New MRP']&&+l===+r['New price']&&+v.price===+r['Old price']&&+v.compareAtPrice===+r['Old MRP']&&v.id===r['Variant ID']&&vis===r.Visibility&&diff.length)
assert(+no[i-1][0]===+m&&+no[i-1][1]===+l)
ready.push([i,k,vis,v.compareAtPrice,m,v.price,l,reason])
}}
if(review.length)exceptions.push([t,i,k,review.join(' | '),vis,reason,vs.map(x=>x.product.handle+' '+x.id.split('/').pop()).join(' | ')])
if(updates.length){if(!c[6])updates.push([6,stamp]);for(let [j,value] of updates)changes.push([t,i,k,j,c[j]??'',value])}
}
assert.equal(ready.length,480)
assert.deepEqual(counts,{0:93,3:3039,4:3327,5:3435})
writeCsv(dir+'prices.csv',['Brand','Row','SKU','Visibility','Sheet MRP','Sheet LP','Shopify MRP','Shopify price','Comparison','Automation before','Reason'],prices)
writeCsv(dir+'exceptions.csv',['Brand','Row','SKU','Review','Visibility','Reason','Handles and variant IDs'],exceptions)
writeCsv(dir+'ready.csv',['Row','SKU','Visibility','Old MRP','New MRP','Old price','New price','Reason'],ready)
console.log(counts,changes.length,exceptions.length)
for(let t of BRAND_TABS){let a=prices.filter(x=>x[0]===t);console.log(t,a.length,a.filter(x=>x[8]==='Match').length,a.filter(x=>x[8]==='Incomplete sheet prices').length)}
if(process.argv.includes('--apply')){
fs.writeFileSync(dir+'undo.json',JSON.stringify({changes,before}),{flag:'wx'})
let data=[]
for(let [t,i,k,j,old,value] of changes.sort((a,b)=>a[0].localeCompare(b[0])||a[3]-b[3]||a[1]-b[1])){
let col=['BH','BI','BJ','BK','BL','BM','BN'][j],prefix="'"+t+"'!"+col
let prev=data.at(-1)
if(prev&&prev.range.startsWith(prefix)&&parseInt(prev.range.slice(prefix.length))+prev.values.length===i)prev.values.push([value])
else data.push({range:prefix+i,values:[[value]]})
let c=before[t][2][i-1]??=[];c[j]=value
}
let res=await api.batchUpdate({spreadsheetId:SHEET_ID,requestBody:{valueInputOption:'RAW',data}})
console.log('written',res.data.totalUpdatedCells)
let after=await read(),errors=[]
for(let t of BRAND_TABS)for(let j=0;j<3;j++){
let a=after[t][j],b=before[t][j]
for(let i=0;i<Math.max(a.length,b.length);i++)for(let h=0;h<(j===2?7:2);h++)if((a[i]?.[h]??'')!==(b[i]?.[h]??''))errors.push([t,j,i+1,h])
}
console.log('differences',errors.length,errors.slice(0,5))
fs.writeFileSync(dir+'verified.json',JSON.stringify({errors,counts,stamp,updated:res.data.totalUpdatedCells}))
}
await exit()
}catch(e){console.log(e.message.slice(0,300));await exit(1)}
