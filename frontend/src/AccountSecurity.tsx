import { useEffect, useState } from "react";
import { btnP, btnS, card, inp } from "./uiStyles";

export default function AccountSecurity({token,onToken,onClose}:{
  token:string;onToken:(token:string)=>void;onClose:()=>void;
}) {
  const [enabled,setEnabled]=useState<boolean|null>(null);
  const [remaining,setRemaining]=useState(0);
  const [setup,setSetup]=useState<{setup:string;seed:string;qr:string}|null>(null);
  const [codes,setCodes]=useState<string[]>([]);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  useEffect(()=>{
    let active=true;
    fetch("/api/auth/security",{headers:{Authorization:`Bearer ${token}`}})
      .then(async r=>{if(!r.ok)throw Error();return r.json();})
      .then(data=>{if(active){setEnabled(data.enabled);setRemaining(data.recovery_remaining);}})
      .catch(()=>{if(active)setError("Varnostnih nastavitev trenutno ni mogoče naložiti.");});
    return ()=>{active=false;};
  },[token]);
  const send=async(path:string,data:Record<string,string>)=>{
    const response=await fetch(`/api/auth/security/${path}`,{
      method:"POST",headers:{Authorization:`Bearer ${token}`,"Content-Type":"application/json"},
      body:JSON.stringify(data),
    });
    const result=await response.json();
    if(!response.ok)throw Error(typeof result.detail==="string"?result.detail:"Zahteva ni uspela.");
    return result;
  };
  return <section className={`${card} space-y-4 p-5`}>
    <header className="flex items-center justify-between gap-3">
      <h2 className="text-lg font-semibold">Dvostopenjska prijava</h2>
      <button className={btnS} disabled={busy} onClick={onClose}>Zapri</button>
    </header>
    {error&&<p role="alert" className="text-sm text-red-700">{error}</p>}
    {enabled&&<p>Vključena · Preostale obnovitvene kode: {remaining}</p>}
    {enabled===false&&<form className="max-w-sm space-y-3" onSubmit={async e=>{
      e.preventDefault();
      const f=e.currentTarget, values=new FormData(f);
      setBusy(true);setError("");
      try {
        if(setup){
          const result=await send("enable",{setup:setup.setup,code:String(values.get("code"))});
          setCodes(result.recovery_codes);setRemaining(result.recovery_codes.length);
          setEnabled(true);setSetup(null);onToken(result.token);
        } else {
          setSetup(await send("setup",{password:String(values.get("password"))}));
        }
        f.reset();
      } catch(e){setError((e as Error).message);}
      finally{setBusy(false);}
    }}>
      {setup?<>
        <p>Skeniraj kodo QR v aplikaciji za prijavo in vnesi prikazano kodo.</p>
        <img className="h-48 w-48 bg-white p-2" src={setup.qr} alt="Koda QR za dvostopenjsko prijavo"/>
        <details><summary>Ročni vnos ključa</summary><code className="break-all">{setup.seed}</code></details>
        <label className="block">Šestmestna koda<input className={inp} name="code" inputMode="numeric" pattern="[0-9]{6}" maxLength={6} required autoComplete="one-time-code"/></label>
      </>:<label className="block">Trenutno geslo<input className={inp} name="password" type="password" required autoComplete="current-password"/></label>}
      <button className={btnP} disabled={busy}>{setup?"Vključi 2FA":"Nastavi 2FA"}</button>
      {setup&&<button type="button" className={btnS} onClick={()=>setSetup(null)}>Začni znova</button>}
    </form>}
    {codes.length>0&&<div className="space-y-2 rounded-xl border p-4">
      <p className="font-semibold">Shrani obnovitvene kode</p>
      <p className="text-sm">Prikazane so samo zdaj. Z vsako se lahko prijaviš enkrat, če izgubiš dostop do avtentikatorja.</p>
      <ul className="grid gap-1 font-mono sm:grid-cols-2">{codes.map(code=><li key={code}>{code}</li>)}</ul>
    </div>}
  </section>;
}
