const {test}=require('node:test')
const {spawn}=require('node:child_process')
const assert=require('node:assert/strict')
const {randomUUID}=require('node:crypto')
test('Two shops and the website share an isolated workshop queue', {timeout:90000},async t=>{
  const password=randomUUID()
  const PORT=3314
  const server=spawn(process.execPath,['server.js'],{env:{...process.env,DATABASE_URL:'',NODE_ENV:'test',ADMIN_PASSWORD:password,PORT}})
  t.after(()=>server.kill())
  await new Promise((ok,fail)=>{
    server.stderr.on('data',d=>process.stderr.write(d))
    server.stdout.on('data',d=>{if(d.toString().includes('Alta ready'))ok()})
    server.once('exit',()=>fail(Error('test database unavailable')))
  })
  async function call(path,token,body,expected=200){
    const res=await fetch('http://127.0.0.1:'+PORT+'/api/'+path,{method:body?'POST':'GET',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined})
    assert.equal(res.status,expected,path)
    if(expected===200||expected===201)return res.json()
  }
  await call('laser/jobs','',null,401)
  const {laser,shop1,shop2}=await call('admin/laser-access',password)
  const get=async token=>(await call('laser/jobs',token)).jobs
  const row={name:'Srček',note:'Ana',qty:3,date:'2099-01-01',author:'Test',source:'shop2',id:randomUUID()}
  await call('laser/jobs',shop1,row,201)
  await call('laser/jobs',shop1,row,201)
  assert.equal((await get(shop1)).length,1)
  assert.equal((await get(shop2)).length,0)
  assert.equal((await get(laser))[0].laser.source,'shop1')
  const path='laser/jobs/'+row.id
  const update={state:'V obdelavi',revision:1}
  await call(path,shop2,update,403)
  await call(path,laser,update,204)
  await call(path,laser,update,409)
  assert.equal((await get(shop1))[0].laser_state,'V obdelavi')
  await call(path,laser,{state:'Zaključeno',revision:2},204)
  assert.equal((await get(shop1))[0].laser_state,'Zaključeno')
  const order={name:'Test',contact:'example@example.org',message:'Beli šopek',items:[{id:1,qty:1}]}
  await call('orders','',order,201)
  assert.equal((await get(laser)).length,1)
  order.items.push({id:9,qty:4})
  await call('orders','',{...order,woodNote:'Vse najboljše'},201)
  const job=(await get(laser))[0]
  assert.equal(job.laser.lines.length,1)
  assert.equal(job.laser.lines[0].qty,4)
  assert.equal(job.laser.note,'Vse najboljše')
  assert.equal(job.laser.source,'web')
  assert.equal(job.details,undefined)
  assert.equal((await get(shop1)).length,1)
  await call('orders','',{...order,items:[],message:'',customWood:true,woodNote:'Tablica'},201)
  assert.equal((await get(laser)).length,3)
  assert.equal((await call('admin/orders',password)).length,3)
})
