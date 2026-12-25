const {createHmac,randomUUID,timingSafeEqual} = require('node:crypto')
const {rateLimit} = require('express-rate-limit')
const states=['Novo','V obdelavi','Zaključeno']
const roles=['laser','shop1','shop2']
const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/
const text=(v,n)=>typeof v==='string' && v.length<=n ? v.trim() : ''
const same=(a,b)=>{const x=Buffer.from(a),y=Buffer.from(b);return x.length===y.length && timingSafeEqual(x,y)}
function validDate(v){
  return typeof v==='string' && /^\d{4}-\d\d-\d\d$/.test(v) && v>=new Date().toLocaleDateString('sv-SE',{timeZone:'Europe/Ljubljana'}) &&
    Number.isFinite(Date.parse(v)) && new Date(v).toISOString().slice(0,10)===v
}
const columns='id,created,laser,laser_state,laser_rev,laser_updated'
const migration=async db=>{
  for(const field of ['laser jsonb',"laser_state text DEFAULT 'Novo'",'laser_rev integer DEFAULT 1','laser_updated timestamptz DEFAULT now()']){
    await db.query('ALTER TABLE orders ADD COLUMN IF NOT EXISTS '+field)
  }
}
function setup(app,{db,admin}){
  const demo=!db
  const access=demo?{}:Object.fromEntries(roles.map(role=>[role,createHmac('sha256',admin).update('alta:laser:'+role).digest('base64url').slice(0,24)]))
  const rooms=new Map()
  // Preview data is isolated by an unguessable invitation. It never writes to the shop inbox.
  if(demo)setInterval(()=>{for(const [id,r] of rooms)if(Date.now()-r.started>7200000)rooms.delete(id)},60000).unref()
  const streams=new Set()
  const notify=room=>{for(const s of streams)if(s.room===room)s.res.write('data: changed\n\n')}
  const demoRoom=req=>demo?rooms.get(req.get('X-Demo')):null
  function newRow(laser,id=randomUUID()){
    const now=new Date().toISOString()
    return {id,created:now,laser,laser_state:states[0],laser_rev:1,laser_updated:now}
  }
  function simulate(req,laser,id){
    const room=demoRoom(req)
    if(!room || !laser || room.jobs.length>=80)return false
    room.jobs.unshift(newRow(laser,id))
    notify(room)
    return true
  }
  if(demo)app.post('/api/demo',rateLimit({limit:20,windowMs:15*60000}),(_,res)=>{
    if(rooms.size>=300)return res.sendStatus(503)
    const key=randomUUID()
    const sample=(source,title,qty,note)=>newRow({source,lines:[{name:title,qty}],note,date:'',size:'',author:'Vzorec',urgent:false})
    const jobs=[sample('shop1','Srček z gravuro',3,'Gravura »Hvala« in luknjica za vrvico.'),sample('shop2','Leseni metuljčki',6,'Na palčkah za šopke.'),sample('web','Napis za torto',1,'Napis »Ana« v pisani pisavi.')]
    jobs[1].laser_state=states[1]
    jobs[2].laser_state=states[2]
    rooms.set(key,{started:Date.now(),jobs})
    res.json({key})
  })
  app.use('/api/laser',rateLimit({limit:20,windowMs:15*60000,skipSuccessfulRequests:true}), (req,res,next)=>{
    if(demo){
      req.room=demoRoom(req)
      if(!req.room)return res.sendStatus(410)
      req.role=req.get('X-Role')
    }else{
      req.room=null
      const auth=req.get('Authorization')||''
      req.role=same(auth,'Bearer '+admin)?'laser':roles.find(r=>same(auth,'Bearer '+access[r]))
    }
    if(!roles.includes(req.role))return res.sendStatus(401)
    next()
  })
  const allowed=(req,source)=>req.role==='laser'||req.role===source
  if(demo)app.post('/api/laser/qr',rateLimit({limit:60,windowMs:60000}),async(req,res)=>{
    const origin=req.get('Origin')
    if(!origin || !/^https?:\/\/[a-z0-9.:-]+$/i.test(origin) || new URL(origin).host!==req.get('Host') || !roles.includes(req.body?.role))return res.sendStatus(400)
    const link=origin+'/laser#test='+req.get('X-Demo')+'&role='+req.body.role
    const qr=await require('qrcode').toDataURL(link,{width:440,margin:2,color:{dark:'#244532'}})
    res.json({qr})
  })
  app.get('/api/laser/jobs',async(req,res)=>{
    const rows=demo?req.room.jobs:(await db.query('SELECT '+columns+' FROM orders WHERE laser IS NOT NULL ORDER BY created DESC')).rows
    res.json({role:req.role,jobs:rows.filter(r=>allowed(req,r.laser.source))})
  })
  app.get('/api/laser/events',(req,res)=>{
    if(streams.size>=150)return res.sendStatus(503)
    res.set({'Content-Type':'text/event-stream','Cache-Control':'no-cache, no-transform','X-Accel-Buffering':'no'})
    res.write('data: connected\n\n')
    const entry={room:req.room,res}
    streams.add(entry)
    const ping=setInterval(()=>res.write(': keep-alive\n\n'),20000)
    const end=setTimeout(()=>res.end(),300000)
    res.once('close',()=>{clearInterval(ping);clearTimeout(end);streams.delete(entry)})
  })
  app.post('/api/laser/jobs',rateLimit({limit:60,windowMs:60000}),async(req,res)=>{
    const b=req.body||{}, source=req.role==='laser'?b.source:req.role
    const name=text(b.name,100),note=text(b.note,1200),author=text(b.author,55),size=text(b.size,100)
    if(!['shop1','shop2'].includes(source)||!name||!author||!Number.isInteger(b.qty)||b.qty<1||b.qty>9999||
       !validDate(b.date)||(b.note&&!note)||(b.size&&!size)||!uuid.test(b.id))return res.sendStatus(400)
    const laser={source,author,lines:[{name,qty:b.qty}],note,date:b.date,size,urgent:b.urgent===true}
    if(demo){
      if(!req.room.jobs.some(r=>r.id===b.id)&&!simulate(req,laser,b.id))return res.sendStatus(409)
    }else{
      await db.query("INSERT INTO orders(id,details,laser) VALUES ($1,'{}',$2) ON CONFLICT DO NOTHING",[b.id,JSON.stringify(laser)])
      notify(null)
    }
    res.status(201).json({id:b.id})
  })
  app.post('/api/laser/jobs/:id',async(req,res)=>{
    if(req.role!=='laser')return res.sendStatus(403)
    const {state,revision}=req.body||{}
    if(!uuid.test(req.params.id)||!states.includes(state)||!Number.isInteger(revision))return res.sendStatus(400)
    if(demo){
      const job=req.room.jobs.find(j=>j.id===req.params.id)
      if(!job||job.laser_rev!==revision)return res.sendStatus(409)
      Object.assign(job,{laser_state:state,laser_rev:revision+1,laser_updated:new Date().toISOString()})
    }else{
      const changed=await db.query('UPDATE orders SET laser_state=$1, laser_rev=laser_rev+1, laser_updated=now() WHERE id=$2 AND laser_rev=$3 AND laser IS NOT NULL RETURNING id',[state,req.params.id,revision])
      if(!changed.rows.length)return res.sendStatus(409)
    }
    notify(req.room)
    res.sendStatus(204)
  })
  return {access,simulate,notify}
}
module.exports={setup,migration}
