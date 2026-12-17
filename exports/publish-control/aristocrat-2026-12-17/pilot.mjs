import {gql,onlineStorePub,readCsv,exit} from '../../../.agents/skills/vip-sku-status-audit/scripts/vipops.mjs'
import fs from 'node:fs'
import assert from 'node:assert/strict'
const d='exports/publish-control/aristocrat-2026-12-17/',ver={version:'2026-07'},pub=onlineStorePub(),skus=['FALPRS55MCD','RANGHS55OCB','RANGHS76OCB']
const plan=readCsv(d+'delist-plan.csv').filter(x=>skus.includes(x['Live SKU']))
const ids=plan.map(x=>x['Product ID']),channels=JSON.parse(fs.readFileSync(d+'channels.json'))[0].resourcePublicationsV2.nodes.map(n=>n.publication)
assert.equal(channels.length,6);assert.equal(channels[0].id,pub);assert.equal(channels[0].name,'Online Store')
assert.deepEqual(ids.map(x=>x.split('/').pop()),['7614136582215','7614134059079','7614136188999'])
const bits=channels.map((c,i)=>'c'+i+':publishedOnPublication(publicationId:"'+c.id+'")').join(' ')
async function inspect(list){
let {nodes}=await gql(`query($ids:[ID!]!){nodes(ids:$ids){... on Product{id title status handle onlineStoreUrl ${bits} resourcePublicationsV2(first:30,onlyPublished:true){pageInfo{hasNextPage} nodes{publication{id name}}} variants(first:10){pageInfo{hasNextPage} nodes{id sku title price compareAtPrice ${bits}}}}}}`,{ids:list},ver)
return nodes
}
function check(p,i){
const r=plan[i]
assert.equal(p.id,ids[i]);assert.equal(p.status,'ACTIVE');assert(!p.variants.pageInfo.hasNextPage&&!p.resourcePublicationsV2.pageInfo.hasNextPage)
assert.deepEqual(p.variants.nodes.map(v=>v.sku).sort(),[r['Live SKU'],...r['Hidden siblings to preserve'].split(', ')].sort())
assert.deepEqual(p.variants.nodes.filter(v=>v.c0).map(v=>v.id),[r['Variant ID']])
assert.equal(p.c0,true);assert.deepEqual(p.resourcePublicationsV2.nodes.map(n=>n.publication.id).sort(),channels.map(c=>c.id).sort())
}
function verify(a,b){
assert.equal(b.c0,false)
const keep=p=>[p.id,p.handle,p.status,...channels.slice(1).map((c,i)=>p['c'+(i+1)]),p.resourcePublicationsV2.nodes.map(n=>n.publication.id).filter(id=>id!==pub).sort(),p.variants.nodes.map(({c0,...v})=>v)]
assert.deepEqual(keep(b),keep(a))
for(const v of a.variants.nodes.filter(x=>!x.c0))assert.equal(b.variants.nodes.find(x=>x.id===v.id).c0,false)
}
try{
const before=await inspect(ids)
for(const [i,p] of before.entries())console.log(p.handle,p.status,p.c0,p.onlineStoreUrl,p.variants.nodes.map(v=>v.sku+':'+channels.map((c,j)=>Number(v['c'+j])).join('')))
if(process.argv.includes('--verify')){
let orig=JSON.parse(fs.readFileSync(d+'pilot-original.json'));before.forEach((p,i)=>verify(orig[i],p));console.log('Verified all channels and siblings');fs.writeFileSync(d+'pilot-verified.json',JSON.stringify(before))
}else{
before.forEach(check)
if(process.argv.includes('--apply')){
fs.writeFileSync(d+'pilot-original.json',JSON.stringify(before),{flag:'wx'})
for(let [i,id] of ids.entries()){
check((await inspect([id]))[0],i)
const r=await gql('mutation($id:ID!,$input:[PublicationInput!]!){publishableUnpublish(id:$id,input:$input){userErrors{field message}}}',{id,input:[{publicationId:pub}]},ver)
assert.deepEqual(r.publishableUnpublish.userErrors,[])
fs.appendFileSync(d+'pilot-log.jsonl',JSON.stringify({id,pub,at:new Date(),action:'unpublish Online Store'})+'\n')
let after=(await inspect([id]))[0];verify(before[i],after);console.log('Verified',after.handle,after.onlineStoreUrl)
}
}}
await exit()
}catch(e){console.log(e.message.slice(0,450));await exit(1)}
