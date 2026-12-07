import { useState,useEffect } from "react";
type Props={ token:string; onToken:(token:string)=>void; onLogout:()=>void };
export default function SecuritySettings({token,onToken,onLogout}:Props){
  const [status,setStatus]=useState<{enabled:boolean;recovery_remaining:number}|null>(null);
  const [password,setPassword]=useState("");const [otp,setOtp]=useState("");
  const [secret,setSecret]=useState("");const [codes,setCodes]=useState<string[]>([]);
  const [busy,setBusy]=useState(false);const [message,setMessage]=useState("");
  async function req(path:string,body?:unknown){
    const r=await fetch("/api/security"+path,{method:body?"POST":"GET",cache:"no-store",headers:{Authorization:"Bearer "+token,...(body?{"Content-Type":"application/json"}:{})},...(body?{body:JSON.stringify(body)}:{})});
    const j=await r.json();if(!r.ok)throw Error(typeof j.detail==="string"?j.detail:"Zahteva ni uspela.");return j;
  }
  useEffect(()=>{let alive=true;req("").then(j=>{if(alive)setStatus(j);}).catch(e=>{if(alive)setMessage(e.message);});return()=>{alive=false;};},[token]);
  async function action(path:string){
    if(busy||!password)return;
    if(path==="/disable"&&!window.confirm("Res izključiš dodatno zaščito prijave?"))return;
    if(path==="/logout-all"&&!window.confirm("Odjavi vse naprave, vključno s to?"))return;
    setBusy(true);setMessage("");
    try{
      const j=await req(path,{password,otp});
      if(path==="/setup"){setSecret(j.secret);setMessage("Ključ velja 10 minut. Dodaj ga v avtentikator in vnesi kodo.");}
      else if(path==="/logout-all"){onLogout();}
      else {setCodes(j.recovery_codes||[]);setSecret("");setPassword("");setOtp("");onToken(j.token);setMessage(path==="/enable"?"Dvofaktorska prijava je vključena. Shrani obnovitvene kode.":"Dvofaktorska prijava je izključena.");}
    }catch(e){setMessage(e instanceof Error?e.message:"Napaka");}finally{setBusy(false);}
  }
  const input="block w-full rounded-lg border border-slate-300 dark:border-slate-700 dark:bg-slate-900 p-3";
  const btn="rounded-lg bg-[#102c49] text-white px-4 py-3 disabled:opacity-50";
  return <section className="max-w-xl space-y-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-5">
    <h1 className="text-xl font-bold">Varnost računa</h1>
    <p>{status?status.enabled?"Dvofaktorska prijava je vključena.":"Dvofaktorska prijava še ni vključena.":"Preverjam stanje…"}</p>
    {status?.enabled&&<p className="text-sm">Preostalih obnovitvenih kod: {status.recovery_remaining}</p>}
    <label className="block text-sm">Trenutno geslo<input className={input} type="password" autoComplete="current-password" value={password} onChange={e=>setPassword(e.target.value)}/></label>
    {secret&&<div className="space-y-2"><p className="text-sm">V Google Authenticator, Microsoft Authenticator ali drugem TOTP avtentikatorju dodaj račun ročno: časovno osnovana koda, 6 številk, 30 sekund.</p><code className="block break-all select-all rounded bg-slate-100 dark:bg-slate-800 p-3">{secret}</code></div>}
    {(secret||status?.enabled)&&<label className="block text-sm">Koda iz avtentikatorja ali obnovitvena koda<input className={input} autoComplete="one-time-code" value={otp} onChange={e=>setOtp(e.target.value)}/></label>}
    <div className="flex flex-wrap gap-2">
      {status&&!status.enabled&&!secret&&<button className={btn} disabled={busy||!password} onClick={()=>action("/setup")}>Nastavi 2FA</button>}
      {secret&&!status?.enabled&&<button className={btn} disabled={busy||!password||!otp} onClick={()=>action("/enable")}>Potrdi in vključi</button>}
      {status?.enabled&&<button className={btn} disabled={busy||!password||!otp} onClick={()=>action("/disable")}>Izključi 2FA</button>}
      {status&&<button className={btn} disabled={busy||!password||(status.enabled&&!otp)} onClick={()=>action("/logout-all")}>Odjavi vse naprave</button>}
    </div>
    {message&&<p role="status" className="text-sm">{message}</p>}
    {codes.length>0&&<div className="rounded border border-amber-500 p-3 space-y-2"><p className="font-bold">Obnovitvene kode (prikazane samo enkrat)</p><p className="text-sm">Shrani jih v varen upravljalnik gesel. Vsako lahko uporabiš samo enkrat.</p>{codes.map(c=><code key={c} className="block select-all">{c}</code>)}<button className={btn} onClick={()=>setCodes([])}>Kode sem shranil</button></div>}
  </section>;
}
