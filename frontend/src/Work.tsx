import {useEffect,useState} from "react"
import {btnP,btnS,inp,card} from "./uiStyles"

type Person={id:number,name:string,role:string,clients:number[]}
type Item={id:number,kind:string,company:number,recipient:number,invoice?:number,due?:string,done:boolean,mine:boolean,body:string,created:string}
type Board={open:number,items:Item[],team?:Person[],performance?:{user:number,action:string,total:number,documents:number}[]}
type Doc={id:number,filename:string,user_id?:number,client_id?:number|null}
const names:Record<string,string>={task:"Naloga",missing:"Manjkajoča dokumentacija",revision:"Dopolnitev dokumenta",comment:"Komentar"}
export function Work({token,companies=[],docs,account,company,admin=false,focus}:{token:string,companies?:{id:number,name:string}[],docs:Doc[],account?:number,company?:number,admin?:boolean,focus?:number}){
  const [board,show]=useState<Board>(),[brand,logo]=useState<{name:string,logo?:string}>()
  const [kind,pick]=useState(account?"comment":"task"),[org,client]=useState(company||0),[recipient,assign]=useState(account||0)
  const [invoice,doc]=useState(focus||0),[err,msg]=useState(""),[date,day]=useState(""),[version,reload]=useState(0)
  const [filter,scope]=useState(0),[month,calendar]=useState(""),[expanded,expand]=useState(false)
  const auth={Authorization:"Bearer "+token}
  useEffect(()=>{
    if(focus){doc(focus);expand(true);scope(0);day("");calendar("");document.getElementById("obvestila")?.scrollIntoView()}
  },[focus])
  useEffect(()=>{
    let live=true
    const refresh=async()=>{
      try{
        const r=await fetch("/api/work",{headers:auth})
        if(!r.ok)throw Error()
        const data=await r.json()
        if(live)show(data)
      }catch{if(live)msg("Osvežitev obvestil ni uspela.")}
    }
    void refresh()
    fetch("/api/branding",{headers:auth}).then(async r=>{const b=await r.json();if(live&&r.ok)logo(b)}).catch(()=>{})
    const t=setInterval(()=>{if(!document.hidden)void refresh()},30000)
    return ()=>{live=false;clearInterval(t)}
  },[token,version])
  async function send(path:string,method:string,body?:FormData|object){
    try{
      const data=body instanceof FormData
      const r=await fetch("/api/"+path,{method,headers:data?auth:{...auth,"Content-Type":"application/json"},body:data?body:JSON.stringify(body)})
      if(!r.ok)throw Error()
      reload(v=>v+1);msg("");return true
    }catch{msg("Shranjevanje ni uspelo. Preverite vnos in dovoljenja.");return false}
  }
  const people=board?.team||[]
  const items=(board?.items||[]).filter(x=>(!filter||x.company===filter)&&(!date||x.due===date)&&(!month||x.due?.startsWith(month))&&(!focus||invoice!==focus||x.invoice===focus))
  const days=Array.from(new Set(items.map(x=>x.due).filter(Boolean))).sort()
  return <section id="obvestila" className={card+" p-4 space-y-3"}>
    <div className="flex flex-wrap gap-3 justify-between items-center">
      <button className="font-bold text-left" aria-expanded={expanded} onClick={()=>expand(!expanded)}>{expanded?"▾":"▸"} Obvestila in roki · {board?.open??"…"} odprtih</button>
      {brand?.logo?<img alt={brand.name} className="max-w-40 h-10 object-contain" src={brand.logo}/>:<span className="text-sm">{brand?.name}</span>}
    </div>
    {err&&<p role="alert">{err}</p>}
    {expanded&&<>
      {admin&&<label className={btnS}>Logotip servisa<input hidden type="file" accept="image/png,image/jpeg,image/webp" onChange={e=>{
        const f=e.target.files?.[0];if(!f)return
        const data=new FormData();data.append("file",f);void send("branding","PUT",data)
      }}/></label>}
      {(account||admin)&&<form className="grid gap-3 sm:grid-cols-2" onSubmit={async e=>{
        e.preventDefault()
        const form=e.currentTarget
        const payload={...Object.fromEntries(new FormData(form)),kind,recipient,company:org,invoice:invoice||null}
        if(await send("work","POST",payload))form.reset()
      }}>
        {admin&&<>
          <select aria-label="Vrsta zahteve" className={inp} value={kind} onChange={e=>{pick(e.target.value);assign(0);doc(0)}}>{Object.entries(names).map(([v,n])=><option key={v} value={v}>{n}</option>)}</select>
          <select required aria-label="Podjetje" className={inp} value={org||""} onChange={e=>{client(+e.target.value);assign(0);doc(0)}}><option value="">Podjetje</option>{companies.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select>
          <select required aria-label="Prejemnik" className={inp} value={recipient||""} onChange={e=>{assign(+e.target.value);doc(0)}}><option value="">Prejemnik</option>{people.filter(p=>(p.role==="stranka")===(kind!=="task")&&(p.role==="admin"||p.clients.includes(org))).map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select>
          <label>Rok<input className={inp} type="date" name="due"/></label>
        </>}
        <select className={inp} required={kind==="comment"||kind==="revision"} aria-label="Dokument" value={invoice||""} onChange={e=>doc(+e.target.value)}><option value="">Izberi dokument</option>
          {docs.filter(d=>account||(d.client_id===org&&(kind==="task"||d.user_id===recipient))).map(d=><option key={d.id} value={d.id}>#{d.id} · {d.filename}</option>)}
        </select>
        <input className={inp} name="body" placeholder="Sporočilo ali opis naloge" maxLength={1500} required/>
        <button className={btnP}>Pošlji</button>
      </form>}
      <h3 className="font-bold">Koledar obveznosti</h3>
      <div className="grid sm:grid-cols-3 gap-3">
        {!account&&<select aria-label="Pregled obveznosti podjetja" className={inp} value={filter} onChange={e=>scope(+e.target.value)}><option value={0}>Vsa podjetja</option>{companies.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select>}
        <input aria-label="Mesec roka" className={inp} type="month" value={month} onChange={e=>{calendar(e.target.value);day("")}}/>
        <button className={btnS} onClick={()=>{scope(0);calendar("");day("");doc(0)}}>Vsi roki in dokumenti</button>
      </div>
      <div className="flex flex-wrap gap-2">{days.map(d=><button key={d} className={btnS} onClick={()=>day(d!)}>{d} · {items.filter(x=>x.due===d&&!x.done).length}</button>)}</div>
      <ul className="divide-y max-h-96 overflow-auto">{items.sort((a,b)=>Number(a.done)-Number(b.done)||(a.due||"z").localeCompare(b.due||"z")).map(i=><li key={i.id} className="py-3 space-y-1">
        <b>{names[i.kind]} {i.invoice?"#"+i.invoice:""} · {i.due||i.created.slice(0,10)}</b>
        <p className="text-sm">{companies.find(c=>c.id===i.company)?.name} {i.mine?"· Poslano":"· Prejeto"} {people.find(p=>p.id===i.recipient)?.name}</p>
        <p>{i.body}</p>
        {i.done?"Zaključeno":<button className={btnS} onClick={()=>send("work/"+i.id,"PUT")}>Označi kot zaključeno</button>}
      </li>)}</ul>
      {!items.length&&<p>Ni obveznosti za izbrani pogled.</p>}
      {admin&&<details><summary>Aktivnost zaposlenih v zadnjih 30 dneh</summary>{board?.performance?.map(r=><p key={r.user+r.action}>{people.find(p=>p.id===r.user)?.name||"#"+r.user} · {r.action} · {r.total} dejanj · {r.documents} dokumentov</p>)}</details>}
    </>}
  </section>
}
