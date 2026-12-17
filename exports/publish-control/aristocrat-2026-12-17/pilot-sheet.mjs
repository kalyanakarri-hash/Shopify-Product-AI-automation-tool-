import {gql,onlineStorePub,readTabs,writeRanges,exit} from '../../../.agents/skills/vip-sku-status-audit/scripts/vipops.mjs'
import fs from 'node:fs'
import assert from 'node:assert/strict'
const d='exports/publish-control/aristocrat-2026-12-17/',rows=[[250,["FALPRS55MCD"],["Dont Upload","","Brand 14 Dec - Inactive - Delist | Do not upload. Delist requested"],248,["FALPRS55MCD"],["Delist Required","Remove this SKU from the storefront. Keep other colours unchanged.","Pending"]],[526,["RANGHS55OCB"],["Dont Upload","","Brand 14 Dec - Inactive - Delist | Do not upload. Delist requested | EAN needs confirmation"],323,["RANGHS55OCB"],["Delist Required","Remove this SKU from the storefront. Keep other colours unchanged.","Pending"]],[532,["RANGHS76OCB"],["Dont Upload","","Brand 14 Dec - Inactive - Delist | Do not upload. Delist requested | EAN needs confirmation"],329,["RANGHS76OCB"],["Delist Required","Remove this SKU from the storefront. Keep other colours unchanged.","Pending"]]],ps=JSON.parse(fs.readFileSync(d+'products.json'))
try{
let {nodes}=await gql('query($ids:[ID!]!,$p:ID!){nodes(ids:$ids){... on Product{id status publishedOnPublication(publicationId:$p) variants(first:40){nodes{id sku publishedOnPublication(publicationId:$p)}}}}}',{ids:ps.map(p=>p.id),p:onlineStorePub()},{version:'2026-07'})
let nums=0
for(let [i,p] of nodes.entries()){
let target=ps[i].variants.nodes.some(v=>rows.some(r=>r[1][0]===v.sku))
assert.equal(p.publishedOnPublication,!target);assert.equal(p.status,'ACTIVE')
assert.deepEqual(p.variants.nodes,ps[i].variants.nodes.map(({title,...v})=>v))
if(!target)nums+=p.variants.nodes.filter(v=>v.publishedOnPublication).length
}
assert.equal(nums,17);console.log('Verified other 17 still live')
let {Aristocrat:t}=await readTabs(['Aristocrat']),writes=[]
assert.equal(t.col('Automation Status'),59);assert.equal(t.col('Reason'),61)
for(let [i,[sku],old] of rows){
let r=t.rows[i-1];assert.equal(r[1],sku);assert.deepEqual(r.slice(59,62),old)
writes.push({range:"'Aristocrat'!BH"+i,values:[['Not to take']]},{range:"'Aristocrat'!BJ"+i,values:[[old[2]+' | Delisted from Online Store only. Do not republish.']]})
r[59]='Not to take';r[61]=writes.at(-1).values[0][0]
}
fs.writeFileSync(d+'pilot-sheet-before.json',JSON.stringify(rows))
await writeRanges(writes)
let after=(await readTabs(['Aristocrat'])).Aristocrat
assert.equal(JSON.stringify(after.rows),JSON.stringify(t.rows));console.log('Verified three sheet blocks and reasons');await exit()
}catch(e){console.log(e.message.slice(0,350));await exit(1)}
