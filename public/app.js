const $=s=>document.querySelector(s)
const icon=id=>'<svg class="icon" aria-hidden="true"><use href="#'+id+'"/></svg>'
const esc=v=>String(v).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const read=(key,fallback)=>{try{return JSON.parse(localStorage.getItem('alta-'+key))??fallback}catch{return fallback}}
let testRoom=''
const testKey=new URLSearchParams(location.hash.slice(1)).get('test')
const cart=read('cart',{}), saved=new Set(read('saved',[]))
let products=[], filter='Vse', expanded=false, slide=0, timer
const panel=$('#panel'), form=$('#request')
const slides=[['hero','Šopek rožnatih potonik, vrtnic in evkaliptusa'],['slide0','Beli tulipani'],['slide1','Šopek v vijoličnih odtenkih']]
function change(by){
  slide=(slide+by+3)%3
  $('.heroimg').src='/'+slides[slide][0]+'.webp'
  $('.heroimg').alt=slides[slide][1]
  $('#current').textContent='0'+(slide+1)
}
$('#prev').onclick=()=>change(-1)
$('#next').onclick=()=>change(1)
$('#menu').onclick=()=>$('#menu').setAttribute('aria-expanded',$('nav').classList.toggle('open'))
document.querySelectorAll('nav a,.brand').forEach(a=>a.onclick=()=>{
  $('nav').classList.remove('open')
  $('#menu').setAttribute('aria-expanded','false')
})
function active(){document.querySelectorAll('nav a').forEach(a=>a.classList.toggle('active',a.hash===(location.hash||'#domov')))}
window.addEventListener('hashchange',active)
active()
const fmt=cents=>new Intl.NumberFormat('sl-SI',{style:'currency',currency:'EUR'}).format(cents/100)
const info=p=>[p.price==null?'Po dogovoru':fmt(p.price),p.stock===null?'':p.stock===0?'Ni na zalogi':'Na zalogi: '+p.stock].filter(Boolean).join(' · ')
const photo=p=>'<img src="/p'+p.id+'.webp" alt="'+esc(p.name)+'">'
function render(){
  const list=products.filter(p=>filter==='Vse'||p.category===filter)
  $('#more').hidden=list.length<=4
  $('#more').innerHTML=(expanded?'Pokaži manj':'Pokaži več')+icon(expanded?'close':'plus')
  $('#products').innerHTML=list.slice(0,expanded?list.length:4).map(p=>`
    <article class="card">
      <button class="product" data-show="${p.id}"><div class="photo">${photo(p)}</div><h3>${esc(p.name)}</h3><small>${info(p)}</small></button>
      <button class="fav" data-save="${p.id}" aria-label="Priljubljeno – ${esc(p.name)}">${icon('heart')}</button>
      <button class="add" data-add="${p.id}" aria-label="Dodaj v košarico – ${esc(p.name)}" ${p.stock===0?'disabled':''}>${icon('plus')}</button>
    </article>`).join('')
  $('#note').textContent=products.every(p=>p.stock===null&&p.price===null)?'Prikazana je vzorčna ponudba. Razpoložljivost in ceno potrdimo ob povpraševanju.':'Fotografije so simbolične. Izbor cvetja in končno ceno potrdimo ob povpraševanju.'
  update()
}
document.querySelectorAll('.filters button').forEach(b=>b.onclick=()=>{
  filter=b.textContent;expanded=false
  document.querySelectorAll('.filters button').forEach(v=>v.setAttribute('aria-pressed',v===b))
  render()
})
$('#more').onclick=()=>{expanded=!expanded;render();if(!expanded)$('#ponudba').scrollIntoView()}
function openPanel(mode,title,html){
  panel.dataset.mode=mode
  $('#title').textContent=title
  $('#body').innerHTML=html
  if(!panel.open)panel.showModal()
}
$('#dismiss').onclick=()=>panel.close()
const items=()=>products.filter(p=>cart[p.id]>0)
function rows(list,fav=false){
  return list.map(p=>`<div class="line">${photo(p)}<span>${esc(p.name)}<small>${info(p)}</small></span>
    ${fav?'':`<button data-minus="${p.id}" aria-label="Zmanjšaj količino">−</button>${cart[p.id]}`}
    <button data-add="${p.id}" aria-label="Dodaj v košarico" ${p.stock===0?'disabled':''}>${icon(fav?'bag':'plus')}</button>
    <button data-${fav?'save':'remove'}="${p.id}" aria-label="Odstrani">${icon('close')}</button></div>`).join('')
}
function showBasket(){
  const list=items()
  openPanel('basket','Košarica', list.length?rows(list)+
  (list.every(p=>p.price!=null)?'<p>Skupaj: '+fmt(list.reduce((t,p)=>t+p.price*cart[p.id],0))+'</p>':'')+
  '<p>Razpoložljivost in končno ceno potrdimo po prejemu povpraševanja.</p><a class="btn" href="#narocilo" data-go>Nadaljuj na povpraševanje '+icon('arrow')+'</a>':
  '<p>Košarica je prazna.</p><a class="btn" data-go href="#ponudba">Oglej si ponudbo</a>')
}
function showSaved(){
  openPanel('saved','Priljubljeno',rows(products.filter(p=>saved.has(p.id)),true)||'<p>S klikom na srček shranite svoje najljubše cvetje.</p><a class="btn" data-go href="#ponudba">Oglej si ponudbo</a>')
}
$('#basket').onclick=showBasket
$('#saved').onclick=showSaved
const hasWood=()=>items().some(p=>p.category==='Leseni izdelki')
function woodFields(){
  const custom=form.elements.customWood.checked, wood=hasWood()
  $('.woodcheck').hidden=wood
  $('#woodFields').hidden=!(wood||custom)
  form.elements.woodNote.required=custom&&!wood
  form.elements.message.required=!items().length&&!custom
}
form.elements.customWood.onchange=woodFields
function update(){
  try{localStorage.setItem('alta-cart',JSON.stringify(cart));localStorage.setItem('alta-saved',JSON.stringify([...saved]))}catch{}
  $('#count').textContent=items().reduce((s,p)=>s+cart[p.id],0)
  $('#saved').classList.toggle('on',saved.size>0)
  document.querySelectorAll('.fav').forEach(b=>{
    b.classList.toggle('on',saved.has(+b.dataset.save))
    b.setAttribute('aria-pressed',saved.has(+b.dataset.save))
  })
  $('#selection').innerHTML=items().length?'<strong>Vaša izbira</strong>'+rows(items()):''
  woodFields()
  if(panel.open && panel.dataset.mode==='basket')showBasket()
  if(panel.open && panel.dataset.mode==='saved')showSaved()
}
function toast(msg){
  clearTimeout(timer)
  $('#toast').textContent=msg
  timer=setTimeout(()=>$('#toast').textContent='',2400)
}
document.addEventListener('click',e=>{
  const b=e.target.closest('button,a')
  if(!b)return
  const d=b.dataset
  if('go' in d){panel.close();return}
  if('show' in d){
    const p=products.find(p=>p.id==d.show)
    openPanel('detail',p.name,'<div class="detailwrap">'+photo(p)+'</div><p>'+esc(p.description)+'</p><strong>'+info(p)+'</strong><button class="btn" data-add="'+p.id+'" '+(p.stock===0?'disabled':'')+'>Dodaj v košarico '+icon('bag')+'</button>')
  }else if('save' in d){
    if(!saved.delete(+d.save))saved.add(+d.save)
    update()
  }else if('add' in d){
    const p=products.find(p=>p.id==d.add)
    if((cart[p.id]||0)>=Math.min(99,p.stock??99)){
      if(panel.open)panel.close()
      return toast('Dosegli ste največjo količino.')
    }
    cart[p.id]=(cart[p.id]||0)+1
    if(panel.open && panel.dataset.mode!=='basket')showBasket()
    if(!panel.open)toast('Dodano v košarico')
    update()
  }else if('minus' in d || 'remove' in d){
    const id=d.minus??d.remove
    if('remove' in d || --cart[id]<1)delete cart[id]
    update()
  }
})
form.elements.date.min=new Date().toLocaleDateString('sv-SE',{timeZone:'Europe/Ljubljana'})
form.onsubmit=async e=>{
  e.preventDefault()
  const status=$('#status'), btn=form.querySelector('button')
  const data=Object.fromEntries(new FormData(form))
  data.customWood=form.elements.customWood.checked&&!hasWood()
  if(!data.customWood&&!hasWood())delete data.woodNote
  if(testRoom){
    data.name='Preizkus'
    data.contact='demo@example.com'
    if(!data.customWood&&!hasWood()){status.textContent='Za preizkus izberite lesen izdelek.';return}
  }
  data.items=items().map(p=>({id:p.id,qty:cart[p.id]}))
  status.textContent='Pošiljanje …'
  btn.disabled=true
  try{
    const r=await fetch('/api/orders',{method:'POST',headers:{'Content-Type':'application/json',...(testRoom?{'X-Demo':testRoom}:{})},body:JSON.stringify(data)})
    if(!r.ok){
      status.textContent=({400:'Preverite ime, kontakt, datum in opis želja.',409:'Zaloga se je spremenila. Osvežite stran in preverite količine.',503:'Preizkus je potekel. Odprite povezavo iz delavnice.',429:'Preveč poskusov. Poskusite znova čez 15 minut.'})[r.status]||'Pošiljanje ni uspelo. Poskusite pozneje.'
      return
    }
    const {id}=await r.json()
    form.reset()
    for(const key of Object.keys(cart))delete cart[key]
    update()
    status.textContent=''
    if(testRoom){
      openPanel('success','Preizkus je uspel','<p>Poskusno naročilo #'+esc(id)+' je na seznamu za laser. Pravo naročilo ni bilo oddano.</p><a class="btn" href="/laser#test='+encodeURIComponent(testRoom)+'">Odpri delavnico</a>')
      return
    }
    openPanel('success','Hvala za povpraševanje!','<p>Prejeli smo vaše želje. Oglasili se vam bomo za dogovor o podrobnostih. Naročilo še ni potrjeno.</p><strong>Številka povpraševanja: '+esc(id)+'</strong><a class="btn" data-go href="#domov">Na začetno stran</a>')
  }catch{status.textContent='Prejema ni bilo mogoče preveriti. Preverite povezavo.'}
  finally{btn.disabled=false}
}
fetch('/api/products').then(r=>r.json()).then(data=>{products=data;render()}).catch(()=>$('#note').textContent='Ponudbe ni bilo mogoče naložiti. Osvežite stran.')
async function checkAvailability(){
  try{
    const {ready}=await (await fetch('/api/availability')).json()
    if(ready)return
    if(testKey&&/^[a-f0-9-]{36}$/.test(testKey)){
      testRoom=testKey
      const banner=document.createElement('div')
      banner.className='demoBanner'
      banner.textContent='Preizkus delavnice · Samo za izmišljene podatke. Naročilo ne bo oddano.'
      document.body.prepend(banner)
      for(const field of ['name','contact'])form.elements[field].parentElement.remove()
      $('#privacy').textContent='Testno naročilo bo vidno v preizkusu delavnice. Ne vnašajte osebnih podatkov.'
      form.querySelector('button').textContent='Preizkusi oddajo'
      document.querySelector('.filters button:last-child').click()
      location.hash='ponudba'
      return
    }
  }catch{}
  $('#privacy').textContent='Pošiljanje povpraševanj trenutno ni na voljo. Izbor lahko skupaj z opisom shranite na svoji napravi.'
  const submit=form.querySelector('button')
  submit.textContent='Shrani osnutek'
  for(const field of ['name','contact'])form.elements[field].parentElement.remove()
  form.onsubmit=e=>{
    e.preventDefault()
    const {message,woodNote,date,budget}=Object.fromEntries(new FormData(form))
    const lines=['Alta Design – osnutek povpraševanja',...items().map(p=>cart[p.id]+' × '+p.name),message,woodNote,date,budget?budget+' €':'']
    const link=document.createElement('a')
    link.href=URL.createObjectURL(new Blob([lines.join('\n')],{type:'text/plain;charset=utf-8'}))
    link.download='Alta-Design.txt'
    link.click()
    setTimeout(()=>URL.revokeObjectURL(link.href),1000)
    $('#status').textContent='Osnutek je pripravljen za prenos. Povpraševanje ni bilo poslano.'
  }
}
checkAvailability()
