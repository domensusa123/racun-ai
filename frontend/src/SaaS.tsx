import {Code} from "./Recovery"
import {Wordmark} from "./PortalLayout"
import {useEffect,useState} from "react"

const button="inline-block rounded-xl px-5 py-3 bg-[#102c49] text-white font-semibold hover:bg-blue-800"
const field="border border-slate-300 rounded-lg w-full px-3 py-3 bg-white text-slate-900"
const eur=(n:number)=> (n/100).toLocaleString("sl-SI",{style:"currency",currency:"EUR"})
type Plan={code:string,cents:number|null,days:number|null,quota:number|null}
type Catalog={stripe:"off"|"test"|"live",signup:boolean,plans:Plan[],test:boolean,contact:string}
function useCatalog(){
  const [catalog,set]=useState<Catalog>()
  useEffect(()=>{fetch("/api/plans").then(r=>r.json()).then(set).catch(()=>set(undefined))},[])
  return catalog
}
const legal=[
 ["Pogoji uporabe","Dostop dodelite samo pooblaščenim osebam. Nalagajte le dokumente, za katere imate ustrezno pravno podlago. Pred knjiženjem primerjajte izpis z izvirnikom. Zlorabe prijavite upravljavcu."],
 ["Zasebnost","Obdelujemo podatke računa, vsebino dokumentov in zapise dostopa za izvajanje storitve in varnost. Organizacija določa namen obdelave računov. Zahteve za dostop, popravek ali izbris naslovite na upravljavca. Pred objavo dopolnite pravne podlage, roke hrambe, prenose in kontakte."],
 ["Piškotki in shramba","Za prijavo aplikacija uporablja lokalno oziroma sejno shrambo brskalnika. Na skupni napravi se po delu odjavite. Pred uvedbo analitike preverite potrebo po privolitvi."],
 ["Naročnina in preklic","Preizkus se konča brez samodejnega plačila. Testni obračun ne bremeni kartice. Preklic ustavi naslednjo obnovitev. Po izteku ostane dostop do dokumentov. Pred prodajo določite DDV, način vračil in odpovedne roke."],
 ["Obdelava z AI","Za prepoznavo se dokument posreduje ponudniku Anthropic. Rezultat lahko vsebuje napake. Odločitev o potrditvi sprejme uporabnik."],
 ["Pogodba o obdelavi osebnih podatkov","Organizacija kot upravljavec naroča obdelovalcu hrambo in prepoznavo dokumentov za čas pogodbe. Podatki vključujejo identifikacijske, kontaktne in finančne podatke strank ter zaposlenih. Obdelovalec sledi dokumentiranim navodilom, zagotovi zaupnost, pomaga pri pravicah posameznikov, omogoča revizijo in brez nepotrebnega odlašanja sporoči incidente. Po koncu vrne ali izbriše podatke po navodilu, razen ob zakonski obveznosti hrambe. Pred podpisom priložite seznam podobdelovalcev, ukrepe varovanja in pogoje prenosov."]
]
export function Support(){
  return <p className="text-sm">Tehnična podpora: <strong>Domen</strong> · <a className="underline underline-offset-2" href="tel:+38640868455">040 868 455</a></p>
}

const descriptions:Record<string,string> = {
  START:"Za manjša podjetja, ki želijo poenostaviti obdelavo računov.",
  BUSINESS:"Za podjetja in računovodske servise z rednim mesečnim obsegom dokumentov.",
  PRO:"Za računovodske ekipe z večjim številom računov in strank.",
  ENTERPRISE:"Za večje računovodske servise z individualno dogovorjenim obsegom."
}
export function PlanCatalog({portal}:{portal?:{token:string;company:string;email?:string}}={}){
  const c=useCatalog()
  const [selected,select]=useState<Plan>(),[form,open]=useState(false),[sent,setSent]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState("")
  function choose(p:Plan){
    select(p);open(false);setSent(false);setError("")
    requestAnimationFrame(()=>document.getElementById("paket-podrobnosti")?.scrollIntoView({behavior:"smooth",block:"nearest"}))
  }
  return <section id="cenik" className="scroll-mt-5 space-y-4">
    <h2 className="text-3xl font-bold">Mesečni paketi</h2>
    {!c&&<p role="status">Nalaganje cenika … Če se ne prikaže, se obrnite na tehnično podporo.</p>}
    <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
      {c?.plans.filter(p=>p.code!=="TRIAL").map(p=><button type="button" aria-expanded={selected?.code===p.code} key={p.code} onClick={()=>choose(p)} className={"p-6 rounded-2xl border text-left space-y-3 transition hover:shadow-md hover:border-teal-500 bg-white text-[#102c49] "+(selected?.code===p.code?"ring-2 ring-teal-600 border-teal-600":"")}>
        <strong className="text-teal-700">{p.code}</strong><p className="text-2xl font-bold">{p.cents==null?"Po dogovoru":eur(p.cents)}</p>
        <p>{p.quota==null?"Obseg po dogovoru":p.quota.toLocaleString("sl-SI")+" dokumentov/mesec"}</p><span className="inline-block text-sm text-teal-700 font-semibold">Podrobnosti paketa →</span>
      </button>)}
    </div>
    {selected&&<article id="paket-podrobnosti" className="scroll-mt-5 rounded-2xl bg-white text-[#102c49] border p-6 space-y-4">
      <div className="flex items-start justify-between gap-4"><div><h3 className="text-2xl font-bold">{selected.code}</h3><p className="text-slate-600 mt-1">{descriptions[selected.code]||"Mesečni paket Račun AI."}</p></div><button type="button" className="underline text-sm" onClick={()=>select(undefined)}>Zapri</button></div>
      <p className="font-semibold">{selected.cents==null?"Cena po dogovoru":eur(selected.cents)+" / mesec"} · {selected.quota==null?"Količina po dogovoru":selected.quota.toLocaleString("sl-SI")+" dokumentov na mesec"}</p>
      <ul className="space-y-2 text-sm"><li>✓ AI prepoznava PDF-jev in fotografij računov</li><li>✓ Pregled prebranih podatkov ob originalu</li><li>✓ Mape podjetij in portal za stranke</li><li>✓ Izvoz PDF in eSLOG XML</li></ul>
      <p className="text-sm text-slate-600">Pošljite povpraševanje. Dogovor o paketu ne sproži plačila ali samodejne naročnine.</p>
      {!form&&!sent&&<button type="button" className={button} onClick={()=>open(true)}>Pošlji povpraševanje</button>}
      {sent?<p className="rounded-lg bg-teal-50 text-teal-800 p-4" role="status">Povpraševanje je shranjeno. Kontaktirali vas bomo na vaš e-naslov.</p>:form&&<form key={selected.code} className="space-y-3 max-w-lg" onSubmit={async e=>{
        e.preventDefault();setBusy(true);setError("")
        const body={...Object.fromEntries(new FormData(e.currentTarget)),plan:selected.code}
        try{
          const r=await fetch(portal?"/api/portal/plan-inquiries":"/api/plan-inquiries",{method:"POST",headers:{"Content-Type":"application/json",...(portal?{Authorization:"Bearer "+portal.token}:{})},body:JSON.stringify(body)})
          const j=await r.json();if(!r.ok)throw Error(typeof j.detail==="string"?j.detail:"Povpraševanja ni bilo mogoče shraniti.")
          setSent(true);open(false)
        }catch(e){setError(e instanceof Error?e.message:"Napaka povezave.")}finally{setBusy(false)}
      }}>
        {portal?<div className="text-sm rounded-lg bg-slate-50 p-3"><strong>{portal.company}</strong><p>{portal.email}</p></div>:<>
        <label className="block text-sm">Naziv podjetja<input name="company" required maxLength={200} className={field}/></label>
        <label className="block text-sm">E-naslov<input name="email" type="email" required maxLength={254} className={field}/></label></>}
        <label className="block text-sm">Sporočilo (neobvezno)<textarea name="message" rows={3} maxLength={2000} className={field}/></label>
        <button className={button} disabled={busy}>{busy?"Pošiljam …":"Pošlji povpraševanje"}</button>
        {error&&<p role="alert" className="text-red-700">{error}</p>}
      </form>}
    </article>}
  </section>
}

type Inquiry={id:number,plan:string,company:string,email:string,message:string,created:string}
export function PlanInquiries({token}:{token:string}){
  const [rows,setRows]=useState<Inquiry[]>([]),[error,setError]=useState("")
  useEffect(()=>{
    let active=true
    const load=()=>fetch("/api/plan-inquiries",{headers:{Authorization:"Bearer "+token},cache:"no-store"}).then(async r=>{
      if(!r.ok)throw Error("Povpraševanj ni bilo mogoče naložiti.")
      const j=await r.json();if(active){setRows(j);setError("")}
    }).catch(()=>{if(active)setError("Povpraševanj ni bilo mogoče naložiti.")})
    void load();const timer=setInterval(load,30000)
    return ()=>{active=false;clearInterval(timer)}
  },[token])
  return <details className="bg-white text-[#102c49] rounded-2xl border p-5 space-y-3">
    <summary className="font-semibold cursor-pointer">Povpraševanja za pakete ({rows.length})</summary>
    {error?<p role="alert">{error}</p>:!rows.length?<p className="text-sm">Ni povpraševanj.</p>:rows.map(r=><article key={r.id} className="border-t pt-3 space-y-1">
      <div className="flex flex-wrap justify-between"><strong>{r.company} · {r.plan}</strong><span className="text-sm">{new Date(r.created).toLocaleString("sl-SI")}</span></div>
      <a className="underline" href={"mailto:"+r.email}>{r.email}</a><p className="whitespace-pre-wrap break-words text-sm">{r.message}</p>
    </article>)}
  </details>
}

export function Landing(){
  const c=useCatalog(), trial=c?.plans.find(p=>p.code==="TRIAL")
  const [err,set]=useState("")
  const [demo,setDemo]=useState("read")
  return <div className="bg-[#f4f7f8] text-[#102c49] min-h-screen">
    <main className="max-w-6xl mx-auto px-6">
    <header className="flex flex-wrap gap-4 items-center justify-between py-6"><a href="/"><Wordmark/></a>
    <nav className="flex flex-wrap gap-4 sm:gap-7 text-sm font-medium"><a className="hover:underline" href="#kako-deluje">Kako deluje</a><a className="hover:underline" href="#cenik">Paketi</a><a className="hover:underline" href="#faq">Vprašanja</a><a className="hover:underline" href="#kontakt">Kontakt</a></nav></header>
    <section id="kako-deluje" className="grid lg:grid-cols-2 gap-10 items-center py-14 lg:py-24">
      <div><p className="text-teal-700 text-sm font-bold tracking-widest">ZA RAČUNOVODSKE SERVISE IN PODJETJA</p>
      <h1 className="mt-5 text-5xl sm:text-6xl font-bold tracking-tight">Od računa do pregleda v nekaj klikih.</h1>
      <p className="my-7 text-lg text-slate-600">Stranka odda PDF ali fotografijo. AI prebere podatke, vi preverite zneske ob izvirniku in pripravite izvoz eSLOG.</p>
      <div className="grid gap-3 sm:grid-cols-2">
         <a className="flex min-h-[92px] flex-col justify-center gap-1 rounded-2xl bg-[#102c49] px-5 py-4 text-white hover:bg-blue-900 focus-visible:outline focus-visible:outline-teal-600" href="/?portal"><strong className="text-lg">Portal za stranke</strong><span className="text-sm text-slate-200">Oddaja dokumentov →</span></a>
         <a className="flex min-h-[92px] flex-col justify-center gap-1 rounded-2xl border-2 border-[#102c49] bg-white px-5 py-4 text-[#102c49] hover:bg-slate-50 focus-visible:outline focus-visible:outline-teal-600" href="/?login"><strong className="text-lg">Portal za računovodje</strong><span className="text-sm text-slate-600">Delovno okolje →</span></a>
       </div><a href="#preizkus" className="mt-5 inline-block font-semibold text-teal-800 underline underline-offset-4">Brezplačen preizkus</a></div>
      <div className="bg-[#102c49] rounded-3xl p-6 sm:p-10 shadow-xl">
        <div className="flex flex-wrap justify-between text-white text-sm mb-5 gap-2"><strong>Kako deluje Račun AI?</strong><span className="text-lime-300">Interaktivni primer</span></div>
        <div className="flex flex-wrap gap-2 mb-4">{[["upload","Oddaja"],["read","AI branje"],["export","Izvoz"]].map(([key,label])=><button type="button" key={key} aria-pressed={demo===key} onClick={()=>setDemo(key)} className={"rounded-lg px-3 py-2 text-sm font-semibold "+(demo===key?"bg-lime-200 text-[#102c49]":"bg-white/10 text-white hover:bg-white/20")}>{label}</button>)}</div>
        <div className="bg-white p-6 rounded-xl space-y-4 min-h-[225px]">
        {demo==="upload"?<><div className="rounded-xl border-2 border-dashed border-teal-300 p-7 text-center"><p className="text-2xl">📁</p><strong>Primer d.o.o.</strong><p className="text-sm text-slate-500 mt-1">Račun-041.pdf</p></div><p>Stranka naloži dokument neposredno v svojo mapo podjetja.</p><button className="font-semibold text-teal-700 underline" onClick={()=>setDemo("read")}>Poglej rezultat AI →</button></>:demo==="export"?<><h3 className="font-bold text-lg">Pripravljen izvoz</h3><p>Račun-041.pdf</p><p>Račun-041.xml · eSLOG</p><p className="text-sm">Računovodja preveri izvirnik in pripravi dokumente za izvoz.</p><button className="font-semibold text-teal-700 underline" onClick={()=>setDemo("upload")}>Ponovi primer →</button></>:<>
        <div className="border-b pb-5"><div className="text-xs tracking-widest text-slate-500">PREJETI RAČUN</div><strong className="text-2xl">RA-2026-041</strong></div>
        {["Osnova|100,00 €","DDV · 22 %|22,00 €","Za plačilo|122,00 €"].map(r=><div key={r} className="flex justify-between"><span>{r.split("|")[0]}</span><b className="bg-lime-100 rounded px-2">{r.split("|")[1]}</b></div>)}
        <button type="button" onClick={()=>setDemo("export")} className="text-teal-700 font-semibold underline">Poglej izvoz →</button></>}
        </div><p className="mt-5 text-lime-300">{demo==="read"?"✓ Osnova in DDV se ujemata s skupnim zneskom.":"Predstavitev z izmišljenim računom."}</p>
      </div>
    </section>
    <PlanCatalog/>
    <section className="grid md:grid-cols-2 gap-8 py-12">
      <div id="faq"><h2 className="text-2xl font-bold mb-4">Pogosta vprašanja</h2>
        {Object.entries({"Kaj se zgodi ob porabi kvote?":"Nova branja se ustavijo. Shranjeni dokumenti ostanejo dostopni.","Ali lahko sodeluje več zaposlenih?":"Administrator doda uporabnike in jim dodeli stranke.","Kako prenesem več računov?":"Izberite dokumente in prenesite skupni ZIP z razpoložljivimi PDF in XML datotekami."}).map(([q,a])=><details key={q} className="border-b py-4"><summary className="font-semibold cursor-pointer">{q}</summary><p className="mt-2">{a}</p></details>)}
        <div id="kontakt" className="mt-6 space-y-3 scroll-mt-5">
          <h3 className="font-bold">Kontakt</h3>
          <div className="space-y-3 text-sm">
            <div className="rounded-xl border border-slate-200 bg-white p-3 space-y-1">
              <p><strong>Maja</strong> · <a className="underline underline-offset-2" href="tel:+38640618768">040-618-768</a></p>
              <a className="block break-all underline underline-offset-2" href="mailto:maja.susa@racunovodski-servis-domen.si">maja.susa@racunovodski-servis-domen.si</a>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-3 space-y-1">
              <p><strong>Mirko</strong> · <a className="underline underline-offset-2" href="tel:+38641519739">041-519-739</a></p>
              <a className="block break-all underline underline-offset-2" href="mailto:mirko.susa@racunovodski-servis-domen.si">mirko.susa@racunovodski-servis-domen.si</a>
            </div>
          </div>
          <Support/>
          {c?.contact&&<a className="block break-all underline" href={"mailto:"+c.contact}>{c.contact}</a>}
          <p className="text-sm"><strong>Spletna stran:</strong> <a className="break-all underline underline-offset-2" href="https://www.racunovodski-servis-domen.si/" target="_blank" rel="noopener noreferrer">www.racunovodski-servis-domen.si</a></p>
        </div></div>
      <form id="preizkus" className="bg-white border rounded-2xl p-6 space-y-3" onSubmit={async e=>{
        e.preventDefault()
        try{
          const r=await fetch("/api/auth/trial",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(Object.fromEntries(new FormData(e.currentTarget)))})
          const j=await r.json()
          if(!r.ok)throw Error(typeof j.detail==="string"?j.detail:"Preverite podatke.")
          localStorage.setItem("tok",j.token);location.assign("/?login")
        }catch(e){set(String(e))}
      }}><h2 className="font-bold text-2xl">Ustvarite organizacijo</h2>
      {trial&&<p>{trial.days} dni · {trial.quota} dokumentov · brez kartice</p>}
      <input className={field} name="company" required maxLength={200} aria-label="Podjetje" placeholder="Naziv podjetja"/>
      <input className={field} type="email" name="email" required aria-label="E-naslov" placeholder="Službeni e-naslov"/>
      <input className={field} type="password" name="password" required minLength={12} maxLength={256} aria-label="Geslo" placeholder="Geslo (vsaj 12 znakov)"/>
      {c?.signup&&<Code purpose="trial"/>}
      <button className={button} disabled={!c?.signup}>{c?.signup?"Začni preizkus":"Registracija trenutno ni odprta"}</button><p role="alert">{err}</p></form>
    </section>
    <footer className="py-8 border-t"><b>Pravni osnutki za pregled pred komercialno uporabo</b>{legal.map(([t,d])=><details key={t} className="py-2"><summary className="cursor-pointer">{t}</summary>{d}</details>)}<p className="mt-6">Program je v lasti družbe Računovodski servis Domen © 2026</p></footer>
    </main></div>
}

type Sub={managed:boolean,payments?:{live:boolean,date:string,cents:number,plan:string}[],plan:string,status:string,used:number,quota:number,remaining:number,until:string,warning:number,history:{action:string,cents:number,created:string}[]}
export function SubscriptionSettings({token,admin}:{token:string,admin:boolean}){
  const c=useCatalog()
  const [s,set]=useState<Sub>(),[error,fail]=useState("")
  const headers={Authorization:"Bearer "+token,"Content-Type":"application/json"}
  async function refresh(){
    try{
      const r=await fetch("/api/subscription",{headers})
      if(r.ok)set(await r.json())
    }catch{fail("Osvežitev ni uspela.")}
  }
  useEffect(()=>{void refresh();const id=setInterval(refresh,60000);return ()=>clearInterval(id)},[token])
  if(!s)return null
  return <details onToggle={e=>{if(e.currentTarget.open)void refresh()}} className="bg-white rounded-2xl border p-5 text-[#102c49]">
    <summary className="cursor-pointer font-semibold">Naročnina in nastavitve</summary>
    <p className="my-3">{s.plan} · {s.status} · Konec obdobja {new Date(s.until+"Z").toLocaleDateString("sl-SI")}</p>
    {admin&&c?.test&&<div className="flex flex-wrap gap-2 items-center"><b>TEST · brez plačila</b>{["START","BUSINESS","PRO","cancel"].map(action=><button key={action} className={button} onClick={async()=>{
      if(!confirm("Potrdite testno spremembo paketa?"))return
      const r=await fetch("/api/subscription/test",{method:"POST",headers,body:JSON.stringify({action,event:crypto.randomUUID()})})
      if(r.ok)await refresh();else fail("Sprememba ni uspela.")
    }}>{action==="cancel"?"Prekliči":action}</button>)}</div>}
    {admin&&c&&c.stripe!=="off"&&<section className="space-y-3">
      <b>{c.stripe==="test"?"Stripe TEST · brez pravega plačila":"Stripe · mesečna naročnina"}</b>
      <div className="flex flex-wrap gap-2">
      {c.plans.filter(p=>s.managed?p.code==="START":["START","BUSINESS","PRO"].includes(p.code)).map(p=>
        <button key={p.code} className={button} onClick={async()=>{
          const r=await fetch("/api/stripe/checkout",{method:"POST",headers,body:JSON.stringify({code:p.code})})
          const j=await r.json()
          if(r.ok)location.assign(j.url)
          else fail(j.detail||"Plačilna stran ni dosegljiva.")
        }}>{s.managed?"Upravljanje in preklic":p.code+" · "+eur(p.cents||0)}</button>)}
      </div>
    </section>}
    {admin&&s.payments?.map(p=><p key={p.date+p.cents}>{p.live?"Plačilo":"Stripe TEST"} · {p.date.slice(0,10)} · {p.plan} · {eur(p.cents)}</p>)}
    {admin&&<Settings token={token}/>}
    {admin&&s.history.map((h,i)=><p key={i}>{h.created.slice(0,10)} · {h.action} {h.cents!=null&&" · test "+eur(h.cents)}</p>)}{error}
  </details>
}

type Org={revenue:number,expenses:number,incomplete:boolean,blocked:boolean,id:number,name:string,plan:string,users:number,status:string,errors:number,used:number,usd:number|null,quota:number|null}
export function Platform(){
  const [token,key]=useState(""),[message,set]=useState("")
  const [data,show]=useState<{errors:{status:number,time:string,route:string}[],month:string,rate:number,revenue:number,worker:boolean,accounts:{id:number,role:string,org:number,active:boolean}[],organizations:Org[],events:{action:string,created:string}[],test_cents:number}>()
  const c=useCatalog()
  async function load(target="",body?:object){
    try{
      const r=await fetch("/api/platform"+target,{method:body?"PUT":"GET",headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},body:JSON.stringify(body)})
      if(!r.ok)throw Error()
      if(body)return void load()
      show(await r.json());set("")
    }catch{show(undefined);set("Dostop zavrnjen ali napačni podatki.")}
  }
  return <main className="p-6 max-w-5xl mx-auto space-y-5 bg-white text-slate-900">
    <h1 className="text-3xl font-bold">Račun AI · Upravljanje platforme</h1>
    {localStorage.getItem("tok")&&<button className={button} onClick={()=>key(localStorage.getItem("tok")||"")}>Uporabi mojo prijavo z 2FA</button>}
    <input className={field} type="password" placeholder="Ključ lastnika" value={token} onChange={e=>{key(e.target.value);show(undefined)}}/>
    <button className={button} onClick={()=>load()}>Prikaži pregled</button> {message}
    {data&&<><h2>Testni promet · {eur(data.test_cents)} · OCR {data.worker?"deluje":"ni aktiven"}</h2>
    <details><summary>Napake 5xx trenutnega procesa · {data.errors.length}</summary>
      {data.errors.map((e,i)=><p key={i}>{e.time} UTC · {e.status} · {e.route}</p>)}
    </details>
    <p>{data.month} · Plačani računi {eur(data.revenue)} · 1 USD = {data.rate} EUR</p>
    <p className="text-sm">Ocena preostanka odšteje AI in vnesene stroške. Preverite tečaj, davke, provizije in morebitna vračila.</p>
    {c&&c.stripe!=="off"&&<form className="space-y-2" onSubmit={e=>{
      e.preventDefault()
      void load("/stripe/promotion",Object.fromEntries(new FormData(e.currentTarget)))
    }}>
      <h2>Popust za prvi mesec · Stripe {c.stripe}</h2>
      <input className={field} name="code" pattern="[A-Z0-9]{4,24}" placeholder="Promocijska koda" required/>
      <input className={field} name="percent" type="number" min={1} max={100} required placeholder="Odstotek popusta"/>
      <input className={field} name="uses" type="number" min={1} max={10000} required placeholder="Število unovčitev"/>
      <button className={button}>Ustvari kodo</button>
    </form>}
    {data.organizations.map(o=><article key={o.id} className="border rounded-xl p-4">
      <b>{o.name} · {o.plan} · {o.status}</b>
      <p>Uporabniki {o.users} · Poraba {o.used} · Napake OCR {o.errors} · Ocena USD {o.usd??"—"}</p>
      <p>Prejemki {eur(o.revenue)} · Stroški poslovanja {eur(o.expenses)} · Razlika {o.incomplete?"nepopolni podatki":eur(o.revenue-o.expenses-100*(o.usd||0)*data.rate)}</p>
      <div className="flex gap-4 flex-wrap py-3">
        <button className="underline" onClick={()=>{if(confirm("Spremeni dostop za "+o.name+"? Vse seje bodo preklicane."))void load("/controls/"+o.id,{blocked:!o.blocked,event:crypto.randomUUID()})}}>{o.blocked?"Odblokiraj":"Blokiraj"}</button>
        <button className="underline" onClick={()=>{const n=prompt("Dodaj kredite do konca obdobja");if(n)void load("/controls/"+o.id,{extra:Number(n),event:crypto.randomUUID()})}}>Dodaj kredite</button>
        <button className="underline" onClick={()=>{const n=prompt("Mesečni stroški brez AI v centih",String(o.expenses));if(n)void load("/controls/"+o.id,{monthly_cost:Number(n),event:crypto.randomUUID()})}}>Stroški</button>
      </div>
      <button className="underline" onClick={()=>{const q=prompt("Nova individualna kvota",String(o.quota??""));if(q)void load("/"+o.id,{quota:Number(q)})}}>Spremeni kvoto</button>
      <select className={field} aria-label="Ročna sprememba naročnine" value="" onChange={e=>{
        if(e.target.value&&confirm("Ročna sprememba brez plačila?"))void load("/subscriptions/"+o.id,{code:e.target.value})
      }}><option value="">Upravljaj naročnino</option>{["START","BUSINESS","PRO","ENTERPRISE","cancel"].map(code=><option key={code} value={code}>{code==="cancel"?"Prekliči":code}</option>)}</select>
      <details><summary>Uporabniški računi</summary>{data.accounts.filter(a=>a.org===o.id).map(a=><p key={a.id}>#{a.id} · {a.role} · <button className="underline" onClick={()=>{if(confirm("Spremeni dostop računa #"+a.id+"?"))void load("/accounts/"+a.id,{active:!a.active})}}>{a.active?"Deaktiviraj":"Aktiviraj"}</button></p>)}</details>
    </article>)}
    <h2 className="font-bold">Izračun rentabilnosti pri polni porabi</h2>
    <Economics plans={c?.plans||[]} rate={data.rate}/>
    <h2 className="font-bold">Paketi · dokumenti, centi in dnevi preizkusa</h2>
    {c?.plans.map(p=><form key={p.code} className="grid gap-2 sm:grid-cols-5" onSubmit={e=>{e.preventDefault();void load("/"+p.code,Object.fromEntries(new FormData(e.currentTarget)))}}>
      {p.code}<input className={field} required type="number" name="quota" defaultValue={p.quota??0}/>
      {p.cents!=null&&<input className={field} type="number" name="cents" defaultValue={p.cents}/>}
      {p.days&&<input className={field} type="number" name="days" defaultValue={p.days}/>}
      <button className={button}>Shrani</button></form>)}
    <h2 className="font-bold">Zgodovina sprememb</h2>{data.events.map((e,i)=><p key={i}>{e.created.slice(0,10)} · {e.action}</p>)}</>}
  </main>
}

export function Inbox({token,accounts}:{token:string,accounts?:{id:number,email:string,role:string,active:boolean,clients:number[]}[]}){
  const [id,select]=useState(accounts?"":"0")
  const [text,write]=useState(""),[error,fail]=useState("")
  const [rows,set]=useState<{id:number,client:boolean,body:string,created:string}[]>([])
  const headers={Authorization:"Bearer "+token,"Content-Type":"application/json"}
  const url="/api/messages/"+id
  const [version,refresh]=useState(0)
  useEffect(()=>{
    if(!id)return
    let alive=true
    const load=async()=>{
      try{
        const r=await fetch(url,{headers})
        if(!r.ok)throw Error()
        const data=await r.json()
        if(alive){set(data);fail("")}
      }catch{if(alive){set([]);fail("Pogovor ni na voljo.")}}
    }
    void load()
    const timer=setInterval(load,20000)
    return ()=>{alive=false;clearInterval(timer)}
  },[token,id,version])
  return <section className="flex flex-col gap-3 portal-panel rounded-2xl border p-5 bg-white text-[#102c49]">
    <h2 className="text-lg font-bold">Sporočila {rows.length>0&&"· "+rows.length}</h2>
    {accounts&&<select className={field} value={id} onChange={e=>{set([]);write("");select(e.target.value)}}>
      <option value="">Izberi račun stranke</option>
      {accounts.filter(a=>a.active&&a.role==="stranka"&&a.clients.length===1).map(a=><option key={a.id} value={a.id}>{a.email}</option>)}
    </select>}
    {id&&<><div className="flex-1 max-h-64 overflow-auto space-y-2" aria-live="polite">
      {!rows.length&&!error&&<p className="text-slate-500 text-sm">{accounts?"Tukaj lahko pišete izbrani stranki.":"Tukaj lahko pošljete sporočilo računovodji."}</p>}
      {rows.map(m=><div key={m.id} className={"p-3 rounded-lg whitespace-pre-wrap break-words "+(m.client?"bg-slate-100":"bg-teal-50")}>
        <small className="block font-semibold">{m.client?"Stranka":"Računovodstvo"} · {new Date(m.created+"Z").toLocaleString("sl-SI")}</small>{m.body}
      </div>)}
    </div><form className="flex gap-2" onSubmit={async e=>{
      e.preventDefault()
      try{
        const r=await fetch(url,{method:"POST",headers,body:JSON.stringify({body:text})})
        if(!r.ok)throw Error()
        write("");refresh(n=>n+1)
      }catch{fail("Pošiljanje ni uspelo.")}
    }}><input className={field} value={text} placeholder="Sporočilo" required maxLength={2000} onChange={e=>write(e.target.value)}/>
    <button className={button}>Pošlji</button></form></>}{error}
  </section>
}

function Settings({token}:{token:string}){
  const [prefs,set]=useState<{name:string,require_2fa:boolean}>()
  const [msg,report]=useState("")
  const headers={Authorization:"Bearer "+token,"Content-Type":"application/json"}
  useEffect(()=>{fetch("/api/settings",{headers}).then(async r=>{if(r.ok)set(await r.json())}).catch(()=>report("Nastavitve niso na voljo."))},[token])
  if(!prefs)return <p>{msg}</p>
  return <form className="space-y-3 my-4" onSubmit={async e=>{
    e.preventDefault()
    const r=await fetch("/api/settings",{method:"PUT",headers,body:JSON.stringify(prefs)})
    report(r.ok?"Shranjeno.":String((await r.json()).detail))
  }}>
    <label>Naziv organizacije<input className={field} required maxLength={200} value={prefs.name} onChange={e=>set({...prefs,name:e.target.value})}/></label>
    <label className="block"><input type="checkbox" checked={prefs.require_2fa} onChange={e=>set({...prefs,require_2fa:e.target.checked})}/> Obvezna dvostopenjska prijava za administratorje</label>
    <button className={button}>Shrani nastavitve</button> {msg}
  </form>
}

function Economics({plans,rate}:{plans:Plan[],rate:number}){
  const [values,set]=useState([4000,1000,1,0,2,10])
  const [input,output,calls,fixed,priceIn,priceOut]=values
  const cost=(input*priceIn+output*priceOut)*calls*rate/1000000
  return <section className="space-y-3">
    <p>Scenarij za Claude Sonnet 5.5. Vpišite dejansko porabo in cene.</p>
    <div className="grid gap-3 sm:grid-cols-3">
      {["Vhodni tokeni na klic","Izhodni tokeni na klic","Klici na dokument","Drugi stroški v EUR","USD na milijon vhodnih","USD na milijon izhodnih"].map((label,i)=><label key={label}>{label}<input type="number" min={0} step="any" className={field} value={values[i]} onChange={e=>set(values.map((x,j)=>i===j?Math.max(0,+e.target.value):x))}/></label>)}
    </div>
    {plans.filter(p=>p.cents&&p.quota).map(p=>{
      const ai=cost*p.quota!,rest=p.cents!/100-ai-fixed
      return <p key={p.code} className={rest<0?"text-red-700":"text-teal-800"}>{p.code} · AI {eur(ai*100)} · Ostane {eur(rest*100)} · Meja pokritja {cost?Math.max(0,Math.floor((p.cents!/100-fixed)/cost)):"—"} dokumentov</p>
    })}
  </section>
}
