import { useEffect, useState } from "react";
import BrandLogo from "./BrandLogo";

type PortalDocument = {id:number; filename:string; created:string; kind:string|null; status:string; delivery:string|null};
type Snapshot = {company:string; connected:boolean; pending?:boolean; documents:PortalDocument[]};
const button = "rounded-lg bg-blue-700 px-4 py-2 font-semibold text-white disabled:opacity-50";
const field = "w-full rounded-lg border border-slate-300 px-3 py-2";
const labels: Record<string,string> = {
  racun:"Račun", dokument:"Dokument", bancni_izpisek:"Bančni izpisek",
  neznano:"Vrsta potrebuje pregled", ocr_caka:"Čaka na obdelavo",
  obdelava:"V obdelavi", ocr_napaka:"Napaka pri branju", arhiviran:"Arhiviran",
  pregled:"Za pregled", potrjen:"Potrjen", ok:"Poslano v Minimax",
  draft:"Osnutek v Minimaxu", pending:"Pošiljanje v Minimax",
  unknown:"Preveri izid oddaje v Minimaxu", error:"Napaka pri oddaji v Minimax",
};

async function request(path:string, token:string, options:RequestInit={}) {
  const headers = new Headers(options.headers);
  if (token) headers.set("Authorization", `Bearer ${token}`);
  const response = await fetch(`/api${path}`, {...options, headers});
  const data = await response.json();
  if (!response.ok) {
    const error = new Error(typeof data.detail === "string" ? data.detail : "Preveri vnesene podatke.");
    throw Object.assign(error, {status:response.status});
  }
  return data;
}

export default function ClientPortal() {
  const [token,setToken] = useState(()=>sessionStorage.getItem("portalToken") || "");
  const [snapshot,setSnapshot] = useState<Snapshot|null>(null);
  const [company,setCompany] = useState("");
  const [register,setRegister] = useState(false);
  const [busy,setBusy] = useState(false);
  const [month,setMonth] = useState("");
  const [kind,setKind] = useState("");
  const [status,setStatus] = useState("");
  const [message,setMessage] = useState("");
  const refresh = async (value:string) => setSnapshot(await request("/portal",value));

  useEffect(()=>{
    if (!token) return;
    let active = true;
    const poll = async () => {
      try {
        const value = await request("/portal",token);
        if (active) setSnapshot(value);
      } catch (error) {
        if (active) {
          if ((error as {status?:number}).status === 401) {
            sessionStorage.removeItem("portalToken");
            setToken(""); setSnapshot(null);
            setMessage("Prijavi se znova.");
          } else setMessage((error as Error).message);
        }
      }
    };
    void poll();
    const timer = window.setInterval(poll, 8000);
    return ()=>{active=false; window.clearInterval(timer);};
  },[token]);

  const action = async (run:()=>Promise<void>) => {
    setBusy(true);
    setMessage("");
    try { await run(); } catch (error) { setMessage((error as Error).message); }
    finally { setBusy(false); }
  };

  const uploadFiles = (files:File[], reset?:()=>void) => {
    if (busy || !files.length) return;
    if (files.some(file=>file.size>50*1024*1024)) {
      setMessage("Vsaka datoteka je lahko velika največ 50 MB.");
      return;
    }
    void action(async()=>{
      const errors:string[]=[];
      let uploaded=0;
      try {
        for(let start=0;start<files.length;start+=10){
          const data=new FormData();
          for(const file of files.slice(start,start+10))data.append("files",file);
          const results=await request("/portal/upload",token,{method:"POST",body:data});
          for(const result of results){
            if(result.error)errors.push(`${result.filename} – ${result.error}`);
            else uploaded++;
          }
        }
        reset?.();
      } catch(error) {
        errors.push((error as Error).message);
      }
      setMessage([`Oddani dokumenti (${uploaded}).`,...errors].join("\n"));
      await refresh(token);
    });
  };
  const docStatus = (doc:PortalDocument) => doc.status==="arhiviran" ? doc.status : doc.delivery || doc.status;
  const rows=(snapshot?.documents||[]).filter(doc=>
    (!month||doc.created.startsWith(month))&&(!kind||doc.kind===kind)&&(!status||docStatus(doc)===status)
  );

  return <main className="min-h-screen bg-slate-50 p-5 text-slate-900">
    <div className="mx-auto max-w-3xl space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3"><BrandLogo className="h-12 w-20 rounded bg-white object-contain"/><h1 className="text-xl font-bold">Portal za stranke</h1></div>
        {token ? <button disabled={busy} className="underline" onClick={()=>{
          sessionStorage.removeItem("portalToken"); setToken(""); setSnapshot(null); setCompany(""); setMessage("");
        }}>Odjava</button> : <a className="underline" href="/">Glavna prijava</a>}
      </header>
      {message && <p role="status" className="whitespace-pre-line rounded-lg bg-white p-3">{message}</p>}
      {!token && <form className="max-w-sm space-y-4 rounded-xl border bg-white p-5" onSubmit={event=>{
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        void action(async()=>{
          const data = await request(register ? "/auth/register-client" : "/auth/login","",{
            method:"POST",headers:{"Content-Type":"application/json"},
            body:JSON.stringify(Object.fromEntries(form)),
          });
          if (data.role !== "stranka") throw new Error("Uporabi prijavo za zaposlene.");
          await refresh(data.token);
          sessionStorage.setItem("portalToken",data.token);
          setToken(data.token);
          setRegister(false);
        });
      }}>
        <label className="block">E-pošta<input className={field} name="email" type="email" autoComplete="username" required/></label>
        {register && <label className="block">Naziv podjetja<input className={field} name="company" maxLength={200} autoComplete="organization" required/></label>}
        <label className="block">Geslo<input className={field} name="password" type="password" autoComplete={register ? "new-password" : "current-password"} minLength={register ? 10 : undefined} maxLength={256} required/></label>
        <div className="flex flex-wrap items-center gap-3">
          <button className={button} disabled={busy}>{register ? "Ustvari račun za stranko" : "Prijava"}</button>
          <button className="underline" type="button" disabled={busy} onClick={()=>{setRegister(!register);setMessage("");}}>
            {register ? "Nazaj na prijavo" : "Registriraj se kot stranka"}
          </button>
        </div>
      </form>}
      {snapshot?.pending && <section className="space-y-2 rounded-xl border bg-white p-5">
        <h2 className="font-bold">{snapshot.company || "Poslovna stranka"}</h2>
        <p>Registracija je zaključena. Ko računovodja poveže tvoje podjetje, lahko začneš nalagati dokumente.</p>
      </section>}
      {snapshot && !snapshot.pending && <>
        <section className="space-y-4 rounded-xl border bg-white p-5">
          <h2 className="font-bold">{snapshot.company}</h2>
          <form className="space-y-3 rounded-lg border-2 border-dashed border-blue-200 p-4"
            onDragOver={event=>event.preventDefault()}
            onDrop={event=>{event.preventDefault();uploadFiles(Array.from(event.dataTransfer.files));}}
            onSubmit={event=>{
              event.preventDefault();
              const form=event.currentTarget;
              uploadFiles(new FormData(form).getAll("files") as File[],()=>form.reset());
            }}>
            <label className="block">Izberi ali povleci dokumente (PDF, JPG, PNG, WEBP)
              <input className={field} type="file" name="files" accept=".pdf,.jpg,.jpeg,.png,.webp" multiple required disabled={busy}/>
            </label>
            <button className={button} disabled={busy}>Naloži dokumente</button>
          </form>
        </section>
        <section className="space-y-3 rounded-xl border bg-white p-5">
          <h2 className="font-bold">Dokumenti podjetja</h2>
          <div className="grid gap-3 sm:grid-cols-3">
            <label className="text-sm">Mesec nalaganja<input className={field} type="month" value={month} onChange={event=>setMonth(event.target.value)}/></label>
            <label className="text-sm">Vrsta<select className={field} value={kind} onChange={event=>setKind(event.target.value)}>
              <option value="">Vse vrste</option>
              {["racun","bancni_izpisek","dokument","neznano"].map(key=><option key={key} value={key}>{labels[key]}</option>)}
            </select></label>
            <label className="text-sm">Status<select className={field} value={status} onChange={event=>setStatus(event.target.value)}>
              <option value="">Vsi statusi</option>
              {["ocr_caka","obdelava","pregled","potrjen","ocr_napaka","ok","draft","pending","error","unknown","arhiviran"].map(key=><option key={key} value={key}>{labels[key]}</option>)}
            </select></label>
          </div>
          {snapshot.connected
            ? <label className="block">Naziv podjetja za oddajo računa v Minimax<input className={field} value={company} maxLength={200} onChange={event=>setCompany(event.target.value)} placeholder={snapshot.company}/></label>
            : <p className="text-sm text-slate-600">Računovodja mora povezati podjetje z Minimaxom.</p>}
          <ul className="divide-y">
            {rows.map(doc=><li className="flex flex-wrap items-center justify-between gap-3 py-3" key={doc.id}>
              <div><p className="break-all font-medium">{doc.filename}</p><p className="text-sm text-slate-600">{
                [doc.kind && labels[doc.kind], labels[docStatus(doc)] || "Naloženo"].filter(Boolean).join(" · ")
              }</p><time className="text-xs text-slate-500" dateTime={doc.created+"Z"}>{new Date(doc.created+"Z").toLocaleString("sl-SI",{timeZone:"Europe/Ljubljana"})}</time></div>
              {doc.kind && doc.kind !== "neznano" && <button className="underline" disabled={busy} onClick={()=>void action(async()=>{
                const result = await fetch(`/api/portal/documents/${doc.id}/export`,{headers:{Authorization:`Bearer ${token}`}});
                if (!result.ok) throw new Error((await result.json()).detail || "Izvoz ni uspel.");
                const blob = await result.blob();
                const link = document.createElement("a");
                link.href = URL.createObjectURL(blob);
                link.download = doc.filename.replace(/\.[^.]+$/, "") + (blob.type === "application/pdf" ? ".pdf" : "_minimax.zip");
                link.click();
                setTimeout(()=>URL.revokeObjectURL(link.href),60000);
              })}>Prenesi</button>}
              {snapshot.connected && doc.kind === "racun" && (!doc.delivery || doc.delivery === "error") && <button className={button} disabled={busy || !company.trim()} onClick={()=>void action(async()=>{
                try {
                  await request(`/portal/documents/${doc.id}/minimax`,token,{
                    method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({company}),
                  });
                  setMessage("Račun je oddan v Minimax.");
                } finally {await refresh(token);}
              })}>Pošlji v Minimax</button>}
            </li>)}
          </ul>
          {!rows.length && <p className="text-sm text-slate-600">{snapshot.documents.length?"Noben dokument ne ustreza filtrom.":"Dokumentov še ni."}</p>}
        </section>
      </>}
    </div>
  </main>;
}
