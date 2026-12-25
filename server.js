const workshop=require('./laser')
const express = require('express')
const { rateLimit } = require('express-rate-limit')
const helmet = require('helmet')
const { timingSafeEqual, randomUUID } = require('node:crypto')
const { Pool } = require('pg')
const app = express()
const { ADMIN_PASSWORD, DATABASE_URL, NODE_ENV } = process.env
const preview=!DATABASE_URL && NODE_ENV!=='test'
if (!preview && !ADMIN_PASSWORD) throw Error('Missing configuration')
const db = preview ? null : DATABASE_URL ? new Pool({connectionString:DATABASE_URL,max:5,connectionTimeoutMillis:8000}) : new (require('@electric-sql/pglite').PGlite)()
db?.on?.('error', () => console.error('Database connection error'))
app.set('trust proxy',1)
app.use(helmet({contentSecurityPolicy:{directives:{'upgrade-insecure-requests':null,'img-src':["'self'",'data:']}}}))
app.use(express.static('public',{extensions:['html']}))
app.get('/health', async (_,res) => {if(db) await db.query('SELECT 1');res.send('OK')})
app.use('/api',express.json({limit:'16kb'}), (req,res,next)=>{
  res.set('Cache-Control','no-store')
  if (req.method==='POST' && !req.is('application/json')) return res.sendStatus(415)
  next()
})
const seeds = [
 ['Nežni objem','Šopki','Rožnate potonike, beli ranunkuli in evkaliptus.'],
 ['Beli tulipani','Rezano cvetje','Beli tulipani z dolgimi zelenimi listi. Cena za en tulipan.'],
 ['Breskov poljub','Šopki','Vrtnice v toplih mareličnih in rožnatih tonih.'],
 ['Bela orhideja','Lončnice','Bela orhideja falenopsis za svetel kotiček brez neposrednega sonca.'],
 ['Travniška pravljica','Šopki','Vijoličaste eustome, sivka in drobne marjetice.'],
 ['Rdeče vrtnice','Rezano cvetje','Klasične žametno rdeče vrtnice. Cena za eno vrtnico.'],
 ['Monstera','Lončnice','Tropska sobna rastlina z velikimi razcepljenimi listi.'],
 ['Rožnati tulipani','Rezano cvetje','Spomladanski tulipani v nežnih rožnatih odtenkih. Cena za en tulipan.'],
 ['Sončni pozdrav','Šopki','Sončnice v družbi drobnega belega cvetja in zelenja.'],
 ['Srček z gravuro','Leseni izdelki','Lesen obesek za darilo z gravuro po želji.'],
 ['Napis za torto','Leseni izdelki','Izrez imena ali kratkega napisa na leseni palčki.'],
 ['Metuljček za šopek','Leseni izdelki','Lesen okras na palčki za šopek ali lončnico.'],
 ['Okrogla tablica','Leseni izdelki','Lesena tablica s cvetličnim motivom in gravuro.']
]
const products = async () => preview ? seeds.map(([name,category,description],id)=>({name,category,description,id,price:null,stock:null})) : (await db.query('SELECT * FROM products ORDER BY id')).rows
app.get('/api/products',async (_,res)=>res.json(await products()))
app.get('/api/availability',(_,res)=>res.json({ready:!preview}))
const laser=workshop.setup(app,{db,admin:ADMIN_PASSWORD})
const clean = (x,n) => typeof x==='string' && x.length<=n ? x.trim() : ''
const today = () => new Date().toLocaleDateString('sv-SE',{timeZone:'Europe/Ljubljana'})
app.post('/api/orders',rateLimit({windowMs:15*60000,limit:10}), async(req,res)=>{
  const b=req.body||{}, name=clean(b.name,80), contact=clean(b.contact,160), message=clean(b.message,1600)
  const {date='',budget='',items=[]}=b
  if (!name || !(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact) || /^\+?[\d ().-]{7,30}$/.test(contact) && contact.replace(/\D/g,'').length>=7)
    || (date!=='' && (typeof date!=='string'|| !/^\d{4}-\d\d-\d\d$/.test(date) || date<today() || !Date.parse(date) || new Date(date).toISOString().slice(0,10)!==date))
    || (budget!=='' && !/^[1-9]\d{0,4}$/.test(String(budget))) || !Array.isArray(items) || items.length>seeds.length || (!items.length&&!message&&b.customWood!==true))
    return res.sendStatus(400)
  const list=await products(), lines=[], wood=[], ids=new Set()
  for (const item of items) {
    const p=list.find(p=>p.id===item?.id)
    if (!p || ids.has(p.id) || !Number.isInteger(item.qty) || item.qty<1 || item.qty>99 || (p.stock!==null && item.qty>p.stock)) return res.sendStatus(409)
    ids.add(p.id)
    if(p.category==='Leseni izdelki')wood.push({name:p.name,qty:item.qty})
    lines.push({name:p.name,price:p.price,qty:item.qty})
  }
  const note=clean(b.woodNote,1200)
  if(b.customWood===true&&!wood.length){
    if(!note)return res.sendStatus(400)
    wood.push({name:'Leseni izdelek po meri',qty:1})
  }
  if(b.woodNote&&!note)return res.sendStatus(400)
  const job=wood.length?{source:'web',lines:wood,note:note||message,date,urgent:false,size:'',author:''}:null
  const id=randomUUID()
  if(preview){
    if(!laser.simulate(req,job,id))return res.sendStatus(503)
  }else{
    await db.query('INSERT INTO orders(id,details,laser) VALUES($1,$2,$3)',[id,JSON.stringify({name,contact,message,date,budget:String(budget),lines}),job?JSON.stringify(job):null])
    if(job)laser.notify(null)
  }
  res.status(201).json({id:id.slice(0,8)})
})
app.use('/api/admin',(_,res,next)=>preview?res.sendStatus(503):next(),rateLimit({windowMs:15*60000,limit:10,skipSuccessfulRequests:true}), (req,res,next)=>{
  const token=Buffer.from(req.get('Authorization')||''), correct=Buffer.from('Bearer '+ADMIN_PASSWORD)
  if(token.length!==correct.length||!timingSafeEqual(token,correct)) return res.sendStatus(401)
  next()
})
app.get('/api/admin/laser-access',(_,res)=>res.json(laser.access))
const purge=async()=>{
  await db.query(`DELETE FROM orders WHERE (laser IS NULL AND created < now()-interval '30 days')
    OR (laser_state='Zaključeno' AND laser_updated < now()-interval '30 days')`)
  await db.query(`UPDATE orders SET details='{}' WHERE details ? 'contact' AND created < now()-interval '30 days'`)
}
app.get('/api/admin/orders',async (_,res)=>{
  await purge()
  res.json((await db.query("SELECT * FROM orders WHERE details ? 'contact' ORDER BY created DESC")).rows)
})
app.post('/api/admin/orders/:id',async(req,res)=>{
  const state=req.body?.state
  if(!['Novo','V obdelavi','Zaključeno','Izbriši'].includes(state))return res.sendStatus(400)
  if(state==='Izbriši'){
    await db.query("DELETE FROM orders WHERE id=$1 AND laser IS NULL",[req.params.id])
    await db.query("UPDATE orders SET details='{}' WHERE id=$1 AND laser IS NOT NULL",[req.params.id])
  }
  else await db.query('UPDATE orders SET state=$1 WHERE id=$2',[state,req.params.id])
  res.sendStatus(204)
})
app.post('/api/admin/products/:id',async(req,res)=>{
  const {name,description,price,stock}=req.body||{}
  if (!clean(name,70)||!clean(description,240)||![stock,price].every(v=>v===null||Number.isInteger(v)&&v>=0&&v<=999999))return res.sendStatus(400)
  await db.query('UPDATE products SET name=$1, description=$2, price=$3, stock=$4 WHERE id=$5',[name.trim(),description.trim(),price,stock,req.params.id])
  res.sendStatus(204)
})
app.use((err,req,res,next)=>{res.sendStatus(err.status===400?400:err.status===413?413:500)})
async function start(){
  if(preview) return app.listen(process.env.PORT||3000,'0.0.0.0')
  await db.query("CREATE TABLE IF NOT EXISTS orders (id uuid PRIMARY KEY, created timestamptz DEFAULT now(), details jsonb NOT NULL, state text DEFAULT 'Novo')")
  await workshop.migration(db)
  await db.query('CREATE TABLE IF NOT EXISTS products (id int PRIMARY KEY, name text, category text, description text, price int, stock int)')
  for(const [id,p] of seeds.entries()) await db.query('INSERT INTO products(id,name,category,description) VALUES ($1,$2,$3,$4) ON CONFLICT DO NOTHING',[id,...p])
  await purge()
  setInterval(()=>purge().catch(()=>console.error('Cleanup failed')),3600000).unref()
  app.listen(process.env.PORT||3000,'0.0.0.0',()=>console.log('Alta ready'))
}
start().catch(e=>{console.error('Startup failed',e.code);process.exit(1)})
