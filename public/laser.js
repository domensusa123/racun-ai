const $=s=>document.querySelector(s)
const esc=x=>String(x??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const states=['Novo','V obdelavi','Zaključeno']
const names={shop1:'Alta Design',shop2:'Lepa Roža',web:'Spletna stran',laser:'Delavnica'}
const today=()=>new Date().toLocaleDateString('sv-SE',{timeZone:'Europe/Ljubljana'})
const date=d=>d?d.split('-').reverse().join('. '):'Po dogovoru'
const time=d=>new Date(d).toLocaleString('sl-SI',{day:'numeric',month:'numeric',hour:'2-digit',minute:'2-digit',timeZone:'Europe/Ljubljana'})
let demo=false, key='', role='', jobs=[], tab=0, controller, refreshTimer, retryTimer, ticketId, toastTimer, version=0, generation=0
function toast(msg){
  clearTimeout(toastTimer)
  $('#toast').textContent=msg
  toastTimer=setTimeout(()=>$('#toast').textContent='',3500)
}
function headers(){
  return demo?{'X-Role':$('#role').value,'X-Demo':key}:{Authorization:'Bearer '+key}
}
async function call(path,body,signal){
  const res=await fetch('/api/laser/'+path,{method:body?'POST':'GET',headers:{...headers(),'Content-Type':'application/json'},body:JSON.stringify(body),signal})
  if(!res.ok){
    const err=Error(({400:'Preverite obvezna polja in rok izdelave.',401:'Geslo ni pravilno.',403:'Sprememba je na voljo v delavnici.',409:'Podatki so se spremenili. Preverite seznam.',410:'Preizkus se je iztekel. Odprite nov preizkus.',429:'Preveč poskusov. Počakajte nekaj minut.'})[res.status]||'Povezave ni bilo mogoče vzpostaviti.')
    err.status=res.status
    throw err
  }
  if(path==='events')return res.body.getReader()
  return res.status===204?null:res.json()
}
function jobCard({id,created,laser:j,laser_state:state,laser_rev:revision,laser_updated:updated}){
  const i=states.indexOf(state)
  const buttons=role==='laser'?`<button class="${i===2?'outline':'btn'}" data-to="${i===2?1:i+1}">${['Začni obdelavo →','Zaključi naročilo ✓','Vrni v obdelavo'][i]}</button>
    ${i===1?'<button class="undo" data-to="0">Vrni med nova</button>':''}`:''
  return `<article class="ticket" data-id="${id}" data-revision="${revision}">
    <div class="cardhead"><b class="${j.source}">${names[j.source]}</b><small>#${id.slice(0,8)}</small></div>
    ${j.lines.map(l=>'<h4>'+l.qty+' × '+esc(l.name)+'</h4>').join('')}
    ${j.size?'<p><b>'+esc(j.size)+'</b></p>':''}
    ${j.note?'<p>'+esc(j.note)+'</p>':''}
    <p class="meta">${j.author?esc(j.author)+' · ':''}${time(created)}</p>
    <div class="foot">
      ${i===2?'<span>Zaključeno '+time(updated)+'</span>':'<span class="'+(j.date&&j.date<today()?'bad':'')+'">Rok · '+(j.date===today()?'Danes':date(j.date))+'</span>'}
      ${i!==2&&j.urgent?'<span class="urgent">Nujno</span>':''}
    </div>${buttons}</article>`
}
function render(){
  const q=$('#query').value.trim().toLowerCase()
  const src=$('#source').value
  const list=jobs.filter(({id,laser:j})=>
    (!src||j.source===src)&&($('#urgent').ariaPressed!=='true'||j.urgent)&&
    [id,j.author,j.note,j.size,names[j.source],...j.lines.map(l=>l.name)].join(' ').toLowerCase().includes(q))
  const groups=states.map(state=>list.filter(j=>j.laser_state===state))
  for(const [i,group] of groups.entries()){
    group.sort((a,b)=>i===2?b.laser_updated.localeCompare(a.laser_updated):
      Number(b.laser.urgent)-Number(a.laser.urgent)||(a.laser.date||'z').localeCompare(b.laser.date||'z')||a.created.localeCompare(b.created))
  }
  $('#tabs').innerHTML=groups.map((g,i)=>`<button data-tab="${i}" aria-pressed="${tab===i}">${states[i]} (${g.length})</button>`).join('')
  $('#board').innerHTML=groups.map((g,i)=>`<section class="lane ${tab===i?'active':''}"><h3>${states[i]}<small>${g.length}</small></h3>${g.map(jobCard).join('')||'<div class="empty">Ni naročil</div>'}</section>`).join('')
  document.title='('+jobs.filter(j=>j.laser_state==='Novo').length+') Naročila za laser · Alta Design'
}
function stop(){
  generation++;version++
  clearInterval(refreshTimer);clearTimeout(retryTimer);controller?.abort()
  $('#connection').textContent=''
}
function logout(){
  stop();jobs=[];key='';role=''
  $('#workspace').hidden=true
  $('#leave').hidden=true
  $('#board').replaceChildren()
  $('#ticket').reset()
  $('#gate').hidden=demo
  $('#error').textContent=''
  document.title='Naročila za laser · Alta Design'
}
async function refresh(){
  const current=++version
  const result=await call('jobs')
  if(current!==version)return
  const changes=result.jobs.filter(j=>jobs.some(old=>old.id===j.id&&old.laser_rev!==j.laser_rev))
  if(role&&result.jobs.some(j=>!jobs.some(old=>old.id===j.id)))toast('Prispelo je novo naročilo.')
  if(role&&changes.length)toast('#'+changes[0].id.slice(0,8)+' · '+changes[0].laser_state)
  if(role!==result.role||JSON.stringify(jobs)!==JSON.stringify(result.jobs)){
    jobs=result.jobs;role=result.role
    $('#location').textContent=names[role]
    $('#source').hidden=role!=='laser'
    $('#branch').hidden=role!=='laser'
    render()
  }
  $('#error').textContent=''
}
function failed(err){
  if(err.status===410||err.status===401)logout()
  $('#error').textContent=err.message
  if(err.status===410){
    const link=document.createElement('a')
    link.href='/laser';link.textContent=' Začni znova →'
    sessionStorage.removeItem('testRoom')
    $('#error').append(link)
  }
}
function reloadJobs(){if(key)refresh().catch(failed)}
async function watch(epoch){
  if(epoch!==generation)return
  controller=new AbortController()
  try{
    const reader=await call('events',undefined,controller.signal)
    if(epoch!==generation)return
    $('#connection').textContent='Povezano'
    $('#connection').classList.add('live')
    const decode=new TextDecoder()
    let chunk=''
    while(epoch===generation){
      const {value,done}=await reader.read()
      if(done)break
      chunk+=decode.decode(value,{stream:true})
      const msgs=chunk.split('\n\n')
      chunk=msgs.pop()
      if(msgs.some(x=>x.startsWith('data:')))reloadJobs()
    }
  }catch(e){if(epoch!==generation)return}
  if(epoch!==generation)return
  $('#connection').classList.remove('live')
  $('#connection').textContent='Povezovanje …'
  retryTimer=setTimeout(()=>watch(epoch),3000)
}
async function enter(){
  stop()
  const epoch=generation
  $('#query').value='';$('#source').value='';$('#urgent').ariaPressed='false'
  jobs=[];role='';tab=0
  try{
    await refresh()
    if(epoch!==generation)return
    $('#gate').hidden=true
    $('#workspace').hidden=false
    $('#leave').hidden=demo
    $('#trial').hidden=!demo
    refreshTimer=setInterval(reloadJobs,30000)
    watch(epoch)
  }catch(err){failed(err)}
}
$('#signin').onsubmit=e=>{
  e.preventDefault();key=e.target.password.value.trim();e.target.reset();enter()
}
$('#leave').onclick=logout
window.addEventListener('pagehide',logout)
window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()})
window.addEventListener('online',reloadJobs)
document.addEventListener('visibilitychange',()=>{if(!document.hidden)reloadJobs()})
$('#role').onchange=()=>{sessionStorage.setItem('testRole',$('#role').value);ticketId=null;form.reset();enter()}
$('#refresh').onclick=reloadJobs
$('#query').oninput=render
$('#source').onchange=render
$('#urgent').onclick=e=>{e.currentTarget.ariaPressed=String(e.currentTarget.ariaPressed!=='true');render()}
$('#tabs').onclick=e=>{if(e.target.dataset.tab){tab=Number(e.target.dataset.tab);render()}}
$('#board').onclick=async e=>{
  const btn=e.target.closest('[data-to]')
  if(!btn)return
  const {id,revision}=btn.closest('article').dataset
  btn.disabled=true
  try{
    await call('jobs/'+id,{state:states[btn.dataset.to],revision:Number(revision)})
    tab=Number(btn.dataset.to)
    await refresh();render()
  }catch(err){btn.disabled=false;reloadJobs();toast(err.message)}
}
const form=$('#ticket')
$('#new').onclick=()=>{
  form.elements.date.min=today()
  if(!ticketId){
    ticketId=crypto.randomUUID()
    form.elements.date.value=today()
  }
  $('#create').showModal()
}
document.querySelectorAll('.x').forEach(b=>b.onclick=()=>b.closest('dialog').close())
form.onsubmit=async e=>{
  e.preventDefault()
  const data=Object.fromEntries(new FormData(form))
  const btn=form.querySelector('button')
  btn.disabled=true
  $('#ticket .bad').textContent=''
  try{
    const result=await call('jobs',{...data,qty:Number(data.qty),urgent:!!data.urgent,id:ticketId})
    ticketId=null;form.reset();$('#create').close();tab=0
    $('#source').value='';$('#query').value='';$('#urgent').ariaPressed='false'
    toast('Poslano v delavnico · #'+result.id.slice(0,8))
    render();reloadJobs()
  }catch(err){$('#ticket .bad').textContent=err.message}
  finally{btn.disabled=false}
}
async function invite(){
  const target=$('#inviteRole').value
  $('#invite input').value=location.origin+'/laser#test='+key+'&role='+target
  $('#copy').textContent='Kopiraj povezavo'
  $('#qr').hidden=true
  try{
    const {qr}=await call('qr',{role:target})
    if($('#inviteRole').value===target){
      $('#qr').src=qr
      $('#qr').hidden=false
    }
  }catch{ /* The link works even if QR generation fails. */ }
}
$('#inviteRole').onchange=invite
$('#share').onclick=()=>{invite();$('#invite').showModal()}
$('#copy').onclick=async()=>{
  const field=$('#invite input');field.select()
  try{await navigator.clipboard.writeText(field.value);$('#copy').textContent='Kopirano ✓'}catch{$('#copy').textContent='Kopirajte označeno povezavo'}
}
async function start(){
  const {ready}=await (await fetch('/api/availability')).json()
  demo=!ready
  if(!demo){$('#gate').hidden=false;return}
  key=new URLSearchParams(location.hash.slice(1)).get('test')||sessionStorage.getItem('testRoom')
  if(!key){
    const res=await fetch('/api/demo',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'})
    if(!res.ok)throw Error('Preizkus trenutno ni na voljo.')
    key=(await res.json()).key
  }
  const target=new URLSearchParams(location.hash.slice(1)).get('role')||sessionStorage.getItem('testRole')
  if(['shop1','shop2','laser'].includes(target))$('#role').value=target
  sessionStorage.setItem('testRole',$('#role').value)
  $('#retention').hidden=true
  history.replaceState(null,'','/laser')
  sessionStorage.setItem('testRoom',key)
  $('#store').href='/#test='+encodeURIComponent(key)
  await enter()
}
start().catch(failed)
