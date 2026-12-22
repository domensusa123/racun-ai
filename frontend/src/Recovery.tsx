import {useState} from "react"
import {inp,btnP,btnS,card} from "./uiStyles"

export function Code({purpose,portal}:{purpose:"reset"|"trial"|"client";portal?:"staff"|"client"}){
  const [message,set]=useState(""),[busy,wait]=useState(false)
  return <>
    <button className={btnS} type="button" disabled={busy} onClick={async e=>{
      const email=e.currentTarget.form?.querySelector<HTMLInputElement>('[name=email]')
      if(!email?.reportValidity())return
      wait(true)
      try{
        const r=await fetch("/api/auth/code",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({email:email.value,purpose,portal})})
        set(r.ok?"Če je naslov ustrezen, boste prejeli kodo. Velja 15 minut.":"Pošiljanje trenutno ni na voljo. Poskusite pozneje.")
      }catch{set("Preverite povezavo.")}finally{wait(false)}
    }}>Pošlji kodo na e-naslov</button>
    <p role="status" className="text-sm">{message}</p>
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
