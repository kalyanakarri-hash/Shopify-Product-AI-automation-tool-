import fs from 'node:fs/promises'
import sharp from 'sharp'
import assert from 'node:assert/strict'
import { gql, noUserErrors } from '../../../.agents/skills/vip-sku-status-audit/scripts/vipops.mjs'
const file=n=>new URL(n,import.meta.url)
const api=(query,vars)=>gql(query,vars,{version:'2026-07'})
const pause=ms=>new Promise(r=>setTimeout(r,ms))
const log=record=>fs.appendFile(file('ops.jsonl'),JSON.stringify({time:new Date(),...record})+'\n')
const cmd=process.argv[2]
const products=JSON.parse(await fs.readFile(file('../../sku-status/curated-collection-2026-12-15/release/plp/items.json'),'utf8')).filter(p=>p.handle.startsWith('vip-lexus-'))
const ids=products.map(p=>p.id)
const skus=['LEXUSC55AST','LEXUSC66AST','LEXUSC76AST']
const read=async()=>{
 const {nodes}=await api(`query($ids:[ID!]!){nodes(ids:$ids){...on Product{id handle status title publishedOnPublication(publicationId:"gid://shopify/Publication/134379438151") collections(first:30){nodes{handle}} media(first:20){nodes{id alt status ... on MediaImage{image{width height url}}}} variants(first:4){nodes{id sku price compareAtPrice image{url} media(first:10){nodes{id}} gallery:metafield(namespace:"custom",key:"gallery"){value compareDigest}}}}}}`,{ids})
 assert.equal(nodes.length,3)
 nodes.forEach((p,i)=>{assert(p.handle===products[i].handle&&p.status==='UNLISTED'&&p.publishedOnPublication&&p.collections.nodes.some(c=>c.handle==='curated-collection')&&p.variants.nodes.length===1&&p.variants.nodes[0].sku===skus[i])})
 return nodes
}
const jpg=['LEXUS - PINK (1)','LEXUS - GREEN','LEXUS - GREY']
const base=process.env.USERPROFILE+'/Downloads/'
const source=i=>base+'Final collection images (1)/Final collection images/'+jpg[i]+'.jpg'
if(cmd==='inspect'){
 const before=await read()
 await fs.writeFile(file('before.json'),JSON.stringify(before,null,2),{flag:'wx'})
 for(const p of before) console.log(p.handle,p.media.nodes,p.variants.nodes[0].media.nodes,p.variants.nodes[0].gallery?.value)
 for(const i of [0,1,2]){
  let inputs=[source(i),base+jpg[i]+'.webp',file('../../sku-status/curated-collection-2026-12-15/verified-images/LEXUSC76AST/'+(3-i)+'.webp')]
  for(let j=0;j<inputs.length;j++){
   let b=await fs.readFile(inputs[j]);let m=await sharp(b).metadata(); console.log(i,j,m.width,m.height,m.hasAlpha,b.length)
   await fs.writeFile(file('check'+i+j+'.png'),await sharp(b).resize(172,208,{fit:'contain',background:'#EEE'}).flatten({background:'#EEE'}).png().toBuffer())
  }
 }
}
async function stageImages(files) {
  if (!files.length) return [];
  const input = files.map(f => ({ resource: 'IMAGE', filename: f.name, mimeType: 'image/webp', fileSize: String(f.bytes), httpMethod: 'POST' }));
  const result = await api(`mutation($input:[StagedUploadInput!]!){
    stagedUploadsCreate(input:$input){stagedTargets{url resourceUrl parameters{name value}} userErrors{field message}}
  }`, { input });
  const targets = noUserErrors(result.stagedUploadsCreate, 'Stage Draft photos').stagedTargets;
  if (targets.length !== files.length) throw new Error('Shopify supplied an incomplete set of upload targets');
  return Promise.all(files.map(async (entry, index) => {
    const target = targets[index];
    const bytes = await fs.readFile(entry.localPath);
    if (entry.bytes !== bytes.length || bytes.length > 200000 || new URL(target.url).protocol !== 'https:') {
      throw new Error('Unexpected image bytes or upload target');
    }
    const body = new FormData();
    for (const { name, value } of target.parameters) body.append(name, value);
    body.append('file', new Blob([bytes], { type: 'image/webp' }), entry.name);
    const response = await fetch(target.url, { method: 'POST', body, redirect:'error', signal: AbortSignal.timeout(20000) });
    await response.body?.cancel();
    if (!response.ok) throw new Error('Staged image upload returned HTTP ' + response.status);
    return { originalSource: target.resourceUrl, alt: entry.alt, mediaContentType: 'IMAGE' };
  }));
}


const before=JSON.parse(await fs.readFile(file('before.json')))
const colors=['Coral Pink','Atlantis Green','Caster Grey']
const orders=[[0,1,2],[1,0,2],[2,1,0]]
const variant=p=>p.variants.nodes[0]
const media=p=>p.media.nodes
const refs=p=>media(p).map(m=>m.id)
const links=p=>variant(p).media.nodes.map(m=>m.id)
const gallery=p=>JSON.parse(variant(p).gallery.value)
const info=p=>[p.id,p.handle,p.status,variant(p).sku,variant(p).price,variant(p).compareAtPrice,variant(p).id]
const plan=orders.map((order,i)=>order.map((n,k)=>({
 name:skus[i]+'-curated-'+(k+1)+'.webp',alt:'VIP Lexus trolley in '+colors[n]+' – front view',
 localPath:file('../../sku-status/curated-collection-2026-12-15/verified-images/LEXUSC76AST/'+(3-n)+'.webp'),n
})))
if(cmd==='plan'){
 const rows=['SKU,Action,Lead,Second,Third']
 for(const [i,group] of plan.entries()){
  rows.push([skus[i],i===2?'Verify existing gallery':'Replace grey placeholder',...group.map(g=>colors[g.n])].join(','))
  assert.deepEqual(refs(before[i]),gallery(before[i]))
  assert.deepEqual(links(before[i]),[refs(before[i])[0]])
  if(i<2)assert(media(before[i]).length===1&&media(before[i])[0].alt.includes('Draft placeholder'))
  else assert(media(before[i]).every((m,k)=>m.alt.toLowerCase().includes(colors[group[k].n].toLowerCase())))
 }
 for(const f of plan[0]){
  const buf=await fs.readFile(f.localPath)
  let m=await sharp(buf).metadata()
  assert(m.width===1920&&m.height===2400&&m.format==='webp'&&buf.length<=200000)
  const pixels=async b=>{
    const {data,info:{width:w,height:h}}=await sharp(b).flatten({background:'#fff'}).resize({height:1000}).removeAlpha().raw().toBuffer({resolveWithObject:true})
    let left=w,right=0,top=h,bottom=0
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){
      const j=(y*w+x)*3
      if(Math.min(data[j],data[j+1],data[j+2])<165){
        left=Math.min(x,left);right=Math.max(x,right);top=Math.min(y,top);bottom=Math.max(y,bottom)
      }
    }
    console.log('comparison bounds',left,right,top,bottom)
    return sharp(data,{raw:{width:w,height:h,channels:3}}).extract({left,top,width:right-left+1,height:bottom-top+1}).resize(120,240,{fit:'fill'}).raw().toBuffer()
  }
  const [a,b]=await Promise.all([pixels(buf),pixels(source(f.n))])
  let mae=a.reduce((sum,v,i)=>sum+Math.abs(v-b[i]),0)/a.length
  console.log(colors[f.n],buf.length,'mean RGB difference from JPG',mae)
  assert(mae<9)
 }
 console.log(rows.join('\n'))
 await fs.writeFile(file('plan.csv'),rows.join('\n'))
 const c=await api(`{variant:__type(name:"ProductVariantsBulkInput"){inputFields{name}} files:__type(name:"FileUpdateInput"){inputFields{name}}}`)
 console.log(c.variant.inputFields.filter(f=>f.name.includes('media')),c.files.inputFields.filter(f=>f.name.includes('references')))
}

async function apply(i){
 const sku=skus[i],id=ids[i],old=before[i]
 const get=async()=>{const p=(await read())[i];assert.deepEqual(info(p),info(old));return p}
 const target=plan[i]
 const find=p=>target.map(f=>media(p).find(m=>m.alt===f.alt))
 const ready=p=>find(p).every(m=>m&&m.status==='READY'&&m.image?.width===1920&&m.image?.height===2400)
 const wait=async test=>{
  for(let n=0;n<18;n++){
   let state=await get()
   if(test(state))return state
   await pause(1300)
  }
  throw Error('Readback incomplete '+sku)
 }
 const mutate=async(action,q,vars)=>{
  let data=await api(q,vars)
  await log({sku,action,data})
  noUserErrors(data[action],action)
 }
 let p=await get()
 assert(media(p).every(m=>refs(old).includes(m.id)||target.some(t=>t.alt===m.alt)))
 assert.equal(new Set(media(p).map(m=>m.alt)).size,media(p).length)
 if(!find(p).some(Boolean)){
  assert.deepEqual(refs(p),refs(old))
  assert.deepEqual(links(p),links(old))
  assert.deepEqual(gallery(p),gallery(old))
  for(let f of target)f.bytes=(await fs.stat(f.localPath)).size
  const staged=await stageImages(target)
  await mutate('productUpdate',`mutation($product:ProductUpdateInput!,$media:[CreateMediaInput!]!){
    productUpdate(product:$product,media:$media){userErrors{field message}}
  }`,{product:{id},media:staged})
 }
 p=await wait(ready)
 const wanted=find(p).map(m=>m.id)
 assert.deepEqual(refs(p).filter(x=>wanted.includes(x)),wanted)
 await log({sku,action:'ready',wanted})
 if(links(p)[0]!==wanted[0]){
  assert.deepEqual(links(p),links(old))
  await mutate('productVariantsBulkUpdate',`mutation($id:ID!,$variants:[ProductVariantsBulkInput!]!){
   productVariantsBulkUpdate(productId:$id,variants:$variants){userErrors{field message}}
  }`,{id,variants:[{id:variant(p).id,mediaId:wanted[0]}]})
  p=await wait(p=>links(p)[0]===wanted[0])
 }
 if(JSON.stringify(gallery(p))!==JSON.stringify(wanted)){
  assert.deepEqual(gallery(p),gallery(old))
  await mutate('metafieldsSet',`mutation($metafields:[MetafieldsSetInput!]!){
   metafieldsSet(metafields:$metafields){userErrors{field message}}
  }`,{metafields:[{ownerId:variant(p).id,namespace:'custom',key:'gallery',type:'list.file_reference',value:JSON.stringify(wanted),compareDigest:variant(p).gallery.compareDigest}]})
  p=await get()
 }
 assert.deepEqual(gallery(p),wanted)
 assert.deepEqual(links(p),[wanted[0]])
 if(refs(p).includes(refs(old)[0])){
  assert.deepEqual(refs(p),[refs(old)[0],...wanted])
  await mutate('fileUpdate',`mutation($files:[FileUpdateInput!]!){
    fileUpdate(files:$files){userErrors{field message}}
  }`,{files:[{id:refs(old)[0],referencesToRemove:[id]}]})
 }
 p=await wait(p=>ready(p)&&refs(p).length===3)
 assert.deepEqual(refs(p),wanted)
 assert.deepEqual(gallery(p),wanted)
 assert.deepEqual(links(p),[wanted[0]])
 await log({action:'verified',sku,wanted})
 console.log(sku,'verified',media(p).map(m=>m.alt))
}
if(cmd==='apply'){
 await fs.access(file('plan.csv'))
 for(let i of [0,1])await apply(i)
}
if(['check','apply'].includes(cmd)){
 const final=await read()
 await fs.writeFile(file('after.json'),JSON.stringify(final,null,2))
 for(let [i,p] of final.entries()){
  console.log(skus[i],media(p).map(m=>m.alt),links(p),gallery(p))
  assert.deepEqual(info(p),info(before[i]))
  assert.deepEqual(refs(p),gallery(p))
  assert.deepEqual(links(p),[refs(p)[0]])
  assert.equal(media(p).length,3)
  assert(media(p).every((m,k)=>m.status==='READY'&&m.alt.toLowerCase().includes(colors[orders[i][k]].toLowerCase())&&m.image.width===1920&&m.image.height===2400))
  assert.equal(variant(p).image.url.split('?')[0],media(p)[0].image.url.split('?')[0])
 }
 assert.deepEqual(refs(final[2]),refs(before[2]))
}
if(cmd==='public'){
 const final=JSON.parse(await fs.readFile(file('after.json')))
 const site='https://vipbags.com'
 const cc=await fetch(site+'/collections/curated-collection')
 const page=await cc.text()
 const cards=page.split('data-product-handle="')
 const checks=[]
 for(const [i,p] of final.entries()){
   const card=cards.find(s=>s.startsWith(p.handle+'"'))||''
   const files=media(p).map(m=>new URL(m.image.url).pathname.split('/').pop())
   const first=card.match(/<img\b[^>]*?\bsrc="([^"]+)"/)?.[1]
   const url=site+'/products/'+p.handle+'?variant='+variant(p).id.split('/').pop()
   const r=await fetch(url)
   const html=await r.text()
   const imgs=Array.from(html.matchAll(/<img\b[^>]+>/g)).map(m=>m[0])
   const check={sku:skus[i],url,cc:cc.status,first,card:first?.includes(files[0]),status:r.status,files,rendered:files.map(f=>imgs.some(img=>img.includes(f))),inSource:files.map(f=>html.includes(f)),placeholder:html.includes('draft-placeholder')||card.includes('draft-placeholder')}
   console.log(check)
   checks.push(check)
 }
 await fs.writeFile(file('storefront.json'),JSON.stringify(checks,null,2))
}
