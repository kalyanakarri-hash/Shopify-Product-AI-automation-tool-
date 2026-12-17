import {gql,onlineStorePub,readCsv,writeCsv,exit} from '../../../.agents/skills/vip-sku-status-audit/scripts/vipops.mjs'
import fs from 'node:fs'
const d='exports/publish-control/aristocrat-2026-12-17/',a=readCsv('exports/sku-status/aristocrat-2026-12-16-phase1/Delist-review.csv').filter(r=>r.Group==='Delist'&&r['Shopify visibility']==='Live')
let ids=[...new Set(a.map(r=>'gid://shopify/Product/'+r['Shopify product ID']))]
let {nodes}=await gql(`query($ids:[ID!]!,$p:ID!){nodes(ids:$ids){... on Product{id title handle status templateSuffix publishedOnPublication(publicationId:$p) variants(first:40){pageInfo{hasNextPage} nodes{id sku title publishedOnPublication(publicationId:$p)}}}}}`,{ids,p:onlineStorePub()},{version:'2026-07'})
fs.writeFileSync(d+'products.json',JSON.stringify(nodes))
for(let p of nodes)console.log(p.title,p.status,p.publishedOnPublication,p.templateSuffix,p.variants.pageInfo.hasNextPage,p.variants.nodes.map(v=>(a.find(r=>r.SKU===v.sku)?'*':'')+v.sku+(v.publishedOnPublication?'':'(hidden)')).join(','))
await exit()
