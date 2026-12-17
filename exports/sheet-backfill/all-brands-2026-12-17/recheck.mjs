import {readTabs,gql,onlineStorePub,writeCsv,exit} from '../../../.agents/skills/vip-sku-status-audit/scripts/vipops.mjs'
import fs from 'node:fs'
const dir='exports/sheet-backfill/all-brands-2026-12-17/cleanup/'
try{
const tabs=await readTabs(),rows=[]
for(const [t,a] of Object.entries(tabs))a.rows.slice(1).forEach((r,i)=>{let val=k=>String(r[a.col(k)]??'').trim(),sku=val('Seller SKU').toUpperCase();if(sku)rows.push([t,i+2,sku,...['Automation Status','Product Status','Shopify Product ID','Product URL','MRP','LP'].map(val)])})
console.log(rows.length)
let skus=new Set(rows.map(x=>x[2])),hits={},cursor=null
do{
let data=(await gql(`query($cursor:String,$p:ID!){productVariants(first:200,after:$cursor){pageInfo{hasNextPage endCursor} nodes{id sku price compareAtPrice publishedOnPublication(publicationId:$p) product{id status handle vendor publishedOnPublication(publicationId:$p)}}}}`,{cursor,p:onlineStorePub()},{version:'2026-07'})).productVariants
for(let v of data.nodes){let k=v.sku?.trim().toUpperCase();if(skus.has(k))(hits[k]??=[]).push(v)}
cursor=data.pageInfo.hasNextPage?data.pageInfo.endCursor:null
}while(cursor)
fs.writeFileSync(dir+'snapshot.json',JSON.stringify({rows,hits}))
let report=rows.map(([t,i,k,a,s,id,u,m,l])=>{
let vs=hits[k]||[],v=vs.length===1?vs[0]:null,p=v?.product,vis=!v?vs.length?'Duplicate':'Missing':p.status!=='ACTIVE'?p.status:!p.publishedOnPublication?'Unpublished':!v.publishedOnPublication?'Hidden':'Live'
let add=[],check=[]
if(!a)check.push('Blank automation status')
if(a==='GO live'&&vis!=='Live')check.push('Review GO live')
if(v){
if(!id)add.push('ID');else if(id.split('/').pop()!==p.id.split('/').pop())check.push('ID mismatch')
if(!s)add.push('Status');else if(s.toUpperCase()!==p.status)check.push('Status mismatch')
if(vis==='Live'&&!u)add.push('URL')
if(u&&!u.includes('/products/'+p.handle))check.push('Check link')
}
return [t,i,k,a,vis,vs.length,add.join(' + '),check.join(' + '),s,id,u,p?.status||'',p?.id||'',vis==='Live'?'https://vipbags.com/products/'+p.handle+'?variant='+v.id.split('/').pop():'',p?.vendor||'']
})
writeCsv(dir+'audit.csv',['Brand','Row','SKU','Automation','Visibility','Matches','Missing fields','Review','Sheet status','Sheet ID','Sheet URL','Shopify status','Shopify ID','Live variant URL','Vendor'],report)
for(let t of Object.keys(tabs)){let r=report.filter(x=>x[0]===t);console.log(t,r.length,Object.entries(Object.groupBy(r,x=>x[4])).map(([k,v])=>k+' '+v.length).join(', '),['ID','Status','URL',''].map(f=>r.filter(x=>x[6]&&x[6].includes(f)).length),Object.entries(Object.groupBy(r,x=>x[7])).map(([k,v])=>k+' '+v.length))}
await exit()
}catch(e){console.log(e.message.slice(0,200));await exit(1)}

