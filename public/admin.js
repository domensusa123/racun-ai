const $=s=>document.querySelector(s)
const esc=v=>String(v).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
let token='', mode='',timeout
function logout(){
  token=''
  clearTimeout(timeout)
  $('#login').hidden=false
  $('#controls').hidden=true
  $('#list').replaceChildren()
  $('#msg').textContent=''
}
async function call(path,body){
  clearTimeout(timeout)
  timeout=setTimeout(logout,30*60*1000)
  const r=await fetch('/api/admin/'+path,{method:body?'POST':'GET',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(body)})
  if(!r.ok)throw Error(({401:'Napačno geslo.',429:'Poskusite znova čez 15 minut.',503:'Baza še ni povezana.'})[r.status]||'Napaka pri dostopu do nabiralnika.')
  if(r.status!==204)return r.json()
}
function order({details:d,id,created,state,laser,laser_state}){
  return `<article><div class="label">${new Date(created).toLocaleString('sl-SI',{timeZone:'Europe/Ljubljana'})} · ${id.slice(0,8)}</div>
  <h3>${esc(d.name)}</h3><strong>${esc(d.contact)}</strong>
  <p>Datum: ${esc(d.date||'po dogovoru')} · Proračun: ${d.budget?esc(d.budget)+' €':'po dogovoru'}</p>
  ${d.lines.map(l=>'<div>'+l.qty+' × '+esc(l.name)+(l.price==null?'':' po '+(l.price/100).toFixed(2)+' €')+'</div>').join('')}
  ${laser?'<p><b>Laser · '+esc(laser_state)+'</b><br>'+esc(laser.note)+'</p>':''}
  <p class="message">${esc(d.message)}</p>
  <div class="actions" data-id="${id}">${['Novo','V obdelavi','Zaključeno','Izbriši'].map(s=>'<button class="'+(state===s?'btn':'outline')+'" '+(state===s?'disabled':'')+'>'+s+'</button>').join('')}</div>
  </article>`
}
function product(p){
  return `<form data-id="${p.id}"><img src="/p${p.id}.webp" alt=""><label>${esc(p.category)}<input name="name" required maxlength="70" value="${esc(p.name)}"></label>
  <label class="full">Opis<textarea name="description" rows="2" required maxlength="240">${esc(p.description)}</textarea></label>
  <label>Cena (€)<input type="number" step="0.01" min="0" max="9999.99" name="price" value="${p.price==null?'':p.price/100}"></label>
  <label>Na zalogi (kosov)<input type="number" min="0" max="999999" name="stock" value="${p.stock??''}"></label>
  <button class="btn">Shrani</button><span role="status"></span></form>`
}
async function load(view){
  mode=view
  $('#msg').textContent='Nalaganje …'
  try{
    const orders=view==='orders'
    const list=orders?await call('orders'):await (await fetch('/api/products')).json()
    if(!token||view!==mode)return
    $('#login').hidden=true
    $('#controls').hidden=false
    $('#msg').textContent=orders?(list.length?'Za osvežitev kliknite Povpraševanja. Sporočila se izbrišejo po 30 dneh.':'Ni novih povpraševanj.'):'Prazno polje pomeni po dogovoru. Količina 0 označi razprodan izdelek. Po potrditvi naročila ročno posodobite zalogo.'
    $('#list').innerHTML=list.map(orders?order:product).join('')
  }catch(e){logout();$('#msg').textContent=e.message}
}
$('#login').onsubmit=e=>{
  e.preventDefault()
  token=e.target.password.value.trim()
  e.target.reset()
  load('orders')
}
$('#orders').onclick=()=>load('orders')
$('#catalog').onclick=()=>load('catalog')
$('#passwords').onclick=async()=>{
  mode='passwords'
  try{
    const keys=await call('laser-access')
    if(!token||mode!=='passwords')return
    $('#msg').textContent='Vsaki poslovalnici posredujte samo njeno geslo za stran /laser. Ob spremembi glavnega gesla se spremenijo vsi dostopi.'
    $('#list').innerHTML=['laser','shop1','shop2'].map((role,i)=>'<article><b>'+['Delavnica','Alta Design','Lepa Roža'][i]+'</b><input readonly value="'+esc(keys[role])+'"></article>').join('')
  }catch(e){logout();$('#msg').textContent=e.message}
}
$('#logout').onclick=logout
window.addEventListener('pagehide',logout)
$('#list').onclick=async e=>{
  if(!e.target.matches('.actions button'))return
  const state=e.target.textContent
  if(state==='Izbriši'&&!confirm('Trajno izbrišem povpraševanje?'))return
  try{
    await call('orders/'+e.target.parentElement.dataset.id,{state})
    await load('orders')
  }catch(err){$('#msg').textContent=err.message}
}
$('#list').onsubmit=async e=>{
  e.preventDefault()
  const f=e.target
  const data=Object.fromEntries(new FormData(f))
  data.price=data.price===''?null:Math.round(100*Number(data.price))
  data.stock=data.stock===''?null:Number(data.stock)
  const status=f.querySelector('span')
  status.textContent='Shranjujem …'
  try{
    await call('products/'+f.dataset.id,data)
    status.textContent='Shranjeno.'
  }catch(err){status.textContent=err.message}
}
