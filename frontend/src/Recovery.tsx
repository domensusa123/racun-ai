import {useState} from "react"
import {inp,btnP,btnS,card} from "./uiStyles"

export function Code({purpose,portal}:{purpose:"reset"|"trial"|"client";portal?:"staff"|"client"}){
  const [message,set]=useState(""),[busy,wait]=useState(false),[error,setError]=useState(false)
  return <>
    <button className={btnS} type="button" disabled={busy} onClick={async e=>{
      const email=e.currentTarget.form?.querySelector<HTMLInputElement>('[name=email]')
      if(!email?.reportValidity())return
      wait(true);setError(false);set("")
      try{
        const r=await fetch("/api/auth/code",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({email:email.value,purpose,portal})})
        if(r.ok)set("Če je naslov ustrezen, boste prejeli kodo. Velja 15 minut.")
        else{
          setError(true)
          const data=await r.json().catch(()=>null)
          set(r.status===503?"Pošiljanje potrditvenih kod trenutno ni na voljo. Obrnite se na tehnično podporo.":typeof data?.detail==="string"?data.detail:"Pošiljanje ni uspelo. Poskusite pozneje.")
        }
      }catch{setError(true);set("Povezava s strežnikom ni uspela. Poskusite znova.")}finally{wait(false)}
    }}>{busy?"Pošiljam …":"Pošlji kodo na e-naslov"}</button>
    {message&&<p role={error?"alert":"status"} className={error?"rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-900 dark:border-red-500/60 dark:bg-red-950 dark:text-red-100":"text-sm"}>{message}</p>}
    <input className={inp} name="verification" required autoComplete="one-time-code" inputMode="numeric" pattern="[0-9]{10}" placeholder="10-mestna koda"/>
  </>
}

export function Recovery({portal="staff"}:{portal?:"staff"|"client"}){
  const returnUrl=portal==="client"?"/?portal":"/?login";
  const [msg,set]=useState("")
  return <main className="portal grid place-items-center p-4"><form className={card+" max-w-md space-y-4 p-6"} onSubmit={async e=>{
    e.preventDefault()
    const r=await fetch("/api/auth/recover",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({...Object.fromEntries(new FormData(e.currentTarget)),portal})})
    if(r.ok)location.assign(returnUrl)
    else set("Preverite kodo, geslo in e-naslov ali poskusite pozneje.")
  }}>
    <h1 className="text-2xl font-bold">Obnovitev gesla</h1>
    <input className={inp} required type="email" placeholder="E-naslov" name="email"/>
    <Code purpose="reset" portal={portal}/>
    <input className={inp} name="password" autoComplete="new-password" type="password" required minLength={12} maxLength={256} placeholder="Novo geslo · vsaj 12 znakov"/>
    <button className={btnP}>Shrani novo geslo</button> <a className={btnS} href={returnUrl}>Nazaj</a><p role="alert">{msg}</p>
  </form></main>
}

