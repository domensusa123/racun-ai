import {submitDocumentDownload} from "./download"
import {LoginError,loginFormError,postAuth} from "./LoginFeedback"
import {Work} from "./Work"
import {Camera} from "./Camera"
import {Inbox,Support,PlanCatalog} from "./SaaS"
import {Code} from "./Recovery"
import AccountSecurity from "./AccountSecurity";
import { useEffect, useState } from "react";
import {Wordmark,PortalHeader,Summary,UploadMark} from "./PortalLayout"
import { inp as field, btnP as button, btnS, card } from "./uiStyles";

type PortalDocument = {id:number; filename:string; created:string; kind:string|null; status:string; delivery:string|null};
type Snapshot = {account_id?:number;company_id?:number;months?:{month:string,total:number}[];count?:number;company:string; contact_email?:string; connected:boolean; setup_required?:boolean; documents:PortalDocument[]};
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
  const [view,setView]=useState<"documents"|"packages">("documents");
  const [snapshot,setSnapshot] = useState<Snapshot|null>(null);
  const [company,setCompany] = useState("");
  const [register,setRegister]=useState(false);
  const [loginEmail,setLoginEmail]=useState("");
  const [loginPassword,setLoginPassword]=useState("");
  const [loginOtp,setLoginOtp]=useState("");
  const [otpNeeded,setOtpNeeded]=useState(false);
  const [loginChallenge,setLoginChallenge]=useState("");
  const [newPassword,setNewPassword]=useState("");
  const [security,setSecurity] = useState(false);
  const [picked,setPicked]=useState("")
  const [busy,setBusy] = useState(false);
  const [month,setMonth] = useState("");
  const [page,setPage]=useState(0)
  const [focus,discuss]=useState<number>()
  const [selected,choose]=useState<number[]>([])
  const path="/portal?month="+encodeURIComponent(month)+"&page="+page
  const [kind,setKind] = useState("");
  const [status,setStatus] = useState("");
  const [message,setMessage] = useState("");
  const [downloadTicket,setDownloadTicket]=useState("");
  useEffect(()=>{setDownloadTicket("");},[token]);
  const refresh = async (value:string) => setSnapshot(await request(path,value));

  useEffect(()=>{
    if (!token) return;
    let active = true;
    const poll = async () => {
      try {
        const value = await request(path,token);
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
  },[token,path]);

  const action = async (run:()=>Promise<void>) => {
    setBusy(true);
    setMessage("");
    try { await run(); } catch (error) { setMessage((error as Error).message); }
    finally { setBusy(false); }
  };

  const resetLogin=()=>{
    setLoginPassword("");setLoginOtp("");setOtpNeeded(false);setLoginChallenge("");setNewPassword("");
  };

  const login=(form:HTMLFormElement)=>{
    const invalid=loginFormError(form);
    if(invalid){setMessage(invalid);return;}
    const fields=new FormData(form);
    if(!loginChallenge){setLoginEmail(String(fields.get("email")||"").trim());setLoginPassword(String(fields.get("password")||""));}
    void action(async()=>{
    const result=await postAuth(loginChallenge?"change-initial-password":"login",
      loginChallenge?{challenge:loginChallenge,password:String(fields.get("newPassword")||""),portal:"client"}:
        {email:String(fields.get("email")||"").trim(),password:String(fields.get("password")||""),second_factor:String(fields.get("second_factor")||""),portal:"client"});
    if(result.second_factor){setOtpNeeded(true);return;}
    if(result.password_change){
      setLoginChallenge(result.challenge);setLoginPassword("");setLoginOtp("");setOtpNeeded(false);return;
    }
    resetLogin();
    if(result.role!=="stranka" || typeof result.token!=="string")
      throw Error("Ta račun ni namenjen temu portalu.");
    sessionStorage.setItem("portalToken",result.token);setToken(result.token);setMessage("");
    });
  };

  const downloadDocuments=(ids:number[],single:boolean)=>void action(async()=>{
    setDownloadTicket("");
    const result=await request("/downloads/ticket",token,{method:"POST",
      headers:{"Content-Type":"application/json"},body:JSON.stringify({ids,single})});
    if(sessionStorage.getItem("portalToken")!==token)return;
    if(typeof result.ticket!=="string")throw Error("Strežnik ni pripravil prenosa.");
    setDownloadTicket(result.ticket);
    submitDocumentDownload(result.ticket);
    setMessage("Prenos je poslan brskalniku.");
  });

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
        if(reset){reset();setPicked("")}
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

  if(!token)return <main className="portal grid place-items-center px-5">
    <section className="w-full max-w-lg bg-white dark:bg-slate-900 rounded-3xl border p-7 sm:p-10 space-y-6">
      <div className="dark:[&>strong]:text-white dark:[&>strong>span]:text-teal-300"><Wordmark/></div>
      <h1 className="text-4xl font-bold tracking-tight">Portal za stranke</h1>
      <p className="text-slate-600 dark:text-slate-300">Oddajte dokumente, spremljajte obdelavo in pišite računovodji.</p>
      {register&&message&&<p role="alert" className="rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-red-900 dark:border-red-500/60 dark:bg-red-950 dark:text-red-100">{message}</p>}
      {register?<form className="space-y-3" onSubmit={event=>{
        event.preventDefault();if(busy)return;const body=Object.fromEntries(new FormData(event.currentTarget));
        void action(async()=>{
          const result=await request("/auth/register-client","",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});
          sessionStorage.setItem("portalToken",result.token);setToken(result.token);setRegister(false);setMessage("Registracija je zaključena. Mapa podjetja je pripravljena.");
        });
      }}>
        <label className="block text-sm">Ime in priimek<input className={field} name="display_name" autoComplete="name" required maxLength={120}/></label>
        <label className="block text-sm">Naziv podjetja<input className={field} name="company" autoComplete="organization" required maxLength={200}/></label>
        <label className="block text-sm">Davčna številka podjetja<input className={field} name="tax" required maxLength={40} placeholder="8-mestna davčna številka"/></label>
        <p className="text-sm text-slate-500">Uporabite e-naslov, ki ga ima vaše računovodstvo v evidenci. Po potrditvi e-naslova se mapa podjetja pripravi samodejno.</p>
        <label className="block text-sm">E-naslov<input className={field} name="email" type="email" required maxLength={254}/></label>
        <label className="block text-sm">Geslo (vsaj 10 znakov)<input className={field} name="password" type="password" autoComplete="new-password" required minLength={10} maxLength={256}/></label>
        <Code purpose="client"/>
        <button className={button} disabled={busy}>Ustvari račun</button><button type="button" className={btnS} onClick={()=>setRegister(false)}>Nazaj</button>
      </form>:<form noValidate aria-describedby={message?"login-error":undefined} aria-busy={busy} className="space-y-4" onSubmit={event=>{event.preventDefault();if(!busy)login(event.currentTarget);}}>
        <h2 className="text-xl font-bold">Prijava za stranke</h2>
        {loginChallenge?<label className="block text-sm">Novo geslo (vsaj 10 znakov)<input className={field} name="newPassword" type="password" autoComplete="new-password" value={newPassword} onChange={e=>setNewPassword(e.target.value)} minLength={10} maxLength={256} required/></label>:<>
          <label className="block text-sm">E-naslov<input className={field} name="email" type="email" autoComplete="username" value={loginEmail} onChange={e=>{setLoginEmail(e.target.value);setOtpNeeded(false);setLoginOtp("");}} maxLength={254} required/></label>
          <label className="block text-sm">Geslo<input className={field} name="password" type="password" autoComplete="current-password" value={loginPassword} onChange={e=>setLoginPassword(e.target.value)} maxLength={256} required/></label>
          {otpNeeded&&<label className="block text-sm">Varnostna ali obnovitvena koda<input className={field} name="second_factor" autoComplete="one-time-code" value={loginOtp} onChange={e=>setLoginOtp(e.target.value)} maxLength={40} required/></label>}
        </>}
        <LoginError message={message}/>
        <div className="flex flex-wrap gap-2">
          <button type="submit" className={button} disabled={busy}>{busy?"Prijavljam …":loginChallenge?"Spremeni geslo in nadaljuj":"Prijava"}</button>
          {loginChallenge?<button type="button" className={btnS} disabled={busy} onClick={()=>{resetLogin();setMessage("");}}>Nazaj na prijavo</button>:<button type="button" className={btnS} disabled={busy} onClick={()=>{resetLogin();setRegister(true);setMessage("");}}>Registracija stranke</button>}
        </div>
        <div className="text-sm"><a className="underline" href="/?portal&amp;recover">Pozabljeno geslo</a></div>
      </form>}
      <Support/>
    </section>
  </main>
  const docs=snapshot?.documents??[]
  return <div className="portal">
    <PortalHeader busy={busy} security={()=>setSecurity(true)}
      nav={snapshot&&!snapshot.setup_required&&<>
        {view==="documents"?<><a href="#nalaganje">Nalaganje</a><a href="#dokumenti">Dokumenti</a><a href="#sporocila">Sporočila</a></>:<button type="button" onClick={()=>setView("documents")}>Moji dokumenti</button>}
        <button type="button" aria-current={view==="packages"?"page":undefined} onClick={()=>setView("packages")}>Paketi</button>
      </>}
      logout={()=>{
          sessionStorage.removeItem("portalToken"); setDownloadTicket(""); setView("documents"); setToken(""); setSnapshot(null); setCompany(""); setMessage(""); setSecurity(false);
      }}/>
    <main className="portal-width space-y-5 py-5 lg:py-8">
      <div className="text-right text-slate-600 dark:text-slate-300"><Support/></div>
      {message && <p role="status" className={`${card} whitespace-pre-line p-4 text-sm`}>{message}</p>}
      {security&&token&&<AccountSecurity token={token}
        onToken={next=>{sessionStorage.setItem("portalToken",next);setToken(next);}}
        onClose={()=>setSecurity(false)}/>}
      {snapshot?.setup_required&&<form className={card+" p-5 space-y-3"} onSubmit={event=>{
        event.preventDefault();const body=Object.fromEntries(new FormData(event.currentTarget));
        void action(async()=>{await request("/portal/company",token,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});await refresh(token);});
      }}><h2 className="font-bold">Ustvarite svojo mapo podjetja</h2><p>Vpišite naziv podjetja in takoj začnite nalagati dokumente.</p><input name="company" required maxLength={200} defaultValue={snapshot.company} className={field} aria-label="Naziv podjetja"/><button className={button} disabled={busy}>Ustvari mapo</button></form>}
      {snapshot && !snapshot.setup_required && view==="packages"&&<PlanCatalog key={token} portal={{token,company:snapshot.company,email:snapshot.contact_email}}/>}
      {snapshot && !snapshot.setup_required && view==="documents" && <>
        <Summary title={snapshot.company} label="Moja mapa podjetja"
          action={<a className="portal-cta" href="#nalaganje">+ Naloži dokumente</a>}
          stats={[["Prikazani dokumenti",docs.length],["V obdelavi",docs.filter(d=>["ocr_caka","obdelava"].includes(d.status)).length],
            ["Za pregled",docs.filter(d=>d.status==="pregled").length],["Potrjeni",docs.filter(d=>d.status==="potrjen").length]]}/>
        <Work key={String(focus)+"-"+token} token={token} account={snapshot.account_id} company={snapshot.company_id} docs={docs} focus={focus}/>
        <div className="grid lg:grid-cols-2 gap-5">
        <section id="nalaganje" className={`${card} space-y-4 p-5`}>
          <h2 className="text-lg font-semibold">Naloži dokumente</h2>
          <form className="drop space-y-3"
            onDragOver={event=>event.preventDefault()}
            onDrop={event=>{event.preventDefault();uploadFiles(Array.from(event.dataTransfer.files));}}
            onSubmit={event=>{
              event.preventDefault();
              const form=event.currentTarget;
              uploadFiles(new FormData(form).getAll("files") as File[],()=>form.reset());
            }}>
            <UploadMark/>
            <label className="block font-semibold">Izberi ali povleci dokumente
              <span className="block text-xs font-normal text-slate-500 mb-3 mt-1">PDF, JPG, PNG ali WEBP · do 50 MB na datoteko</span>
              <span className="block rounded-xl bg-white border border-teal-100 text-sm text-teal-800 px-3 py-2.5 cursor-pointer break-all">{picked||"Izberi datoteke"}</span>
              <input className="sr-only" onChange={e=>{
                const files=e.target.files
                setPicked(!files?.length?"":files.length===1?files[0].name:"Izbrane datoteke · "+files.length)
              }} type="file" name="files" accept=".pdf,.jpg,.jpeg,.png,.webp" multiple required disabled={busy}/>
            </label>
            <button className={button} disabled={busy}>{busy?"Počakajte …":"Naloži dokumente"}</button>
          </form>
          <Camera token={token} disabled={busy} submit={file=>uploadFiles([file])}/>
        </section>
        <div id="sporocila" className="min-w-0"><Inbox key={token} token={token}/></div>
        </div>
        <section id="dokumenti" className={`${card} space-y-4 p-5`}>
          <div className="flex flex-wrap gap-2">
            {snapshot.months?.map(m=><button key={m.month} className={m.month===month?button:btnS} onClick={()=>{setPage(0);setMonth(month===m.month?"":m.month);choose([])}}>{m.month} · {m.total}</button>)}
          </div>
          <h2 className="text-lg font-semibold">Dokumenti podjetja <span className="ml-2 text-sm text-teal-700 bg-teal-50 rounded-full px-3 py-1">{rows.length}</span></h2>
          <div className="grid gap-3 sm:grid-cols-3">
            <label className="text-sm">Mesec nalaganja<input className={field} type="month" value={month} onChange={event=>{setMonth(event.target.value);setPage(0);choose([])}}/></label>
            <label className="text-sm">Vrsta<select className={field} value={kind} onChange={event=>{setKind(event.target.value);choose([])}}>
              <option value="">Vse vrste</option>
              {["racun","bancni_izpisek","dokument","neznano"].map(key=><option key={key} value={key}>{labels[key]}</option>)}
            </select></label>
            <label className="text-sm">Status<select className={field} value={status} onChange={event=>{setStatus(event.target.value);choose([])}}>
              <option value="">Vsi statusi</option>
              {["ocr_caka","obdelava","pregled","potrjen","ocr_napaka","ok","draft","pending","error","unknown","arhiviran"].map(key=><option key={key} value={key}>{labels[key]}</option>)}
            </select></label>
          </div>
          {snapshot.connected
            ? <label className="block">Naziv podjetja za oddajo računa v Minimax<input className={field} value={company} maxLength={200} onChange={event=>setCompany(event.target.value)} placeholder={snapshot.company}/></label>
            : null}
          <div className="flex flex-wrap gap-2 items-center">
            <button className={btnS} onClick={()=>choose(rows.filter(r=>r.status!=="arhiviran"&&r.kind).map(r=>r.id))}>Izberi na strani</button>
            <button className={btnS} onClick={()=>choose([])}>Počisti</button>
            <button className={button} disabled={busy||!selected.length} onClick={()=>downloadDocuments(selected,false)}>Prenesi ZIP ({selected.length})</button>
            <button className={btnS} disabled={!page} onClick={()=>{choose([]);setPage(page-1)}}>Prejšnja</button>
            {page+1}
            <button className={btnS} disabled={(page+1)*100>=(snapshot.count??0)} onClick={()=>{choose([]);setPage(page+1)}}>Naslednja</button>
          </div>
          {downloadTicket&&<div className="rounded-lg border border-slate-200 p-3 space-y-2 text-sm"><p>Če se prenos ni začel, poskusi še s tem gumbom (velja 5 minut).</p><button className={btnS} onClick={()=>submitDocumentDownload(downloadTicket)}>Prenesi pripravljene dokumente</button></div>}
          <ul className="divide-y divide-slate-200 dark:divide-slate-800">
            {rows.map(doc=><li className="flex flex-wrap items-center justify-between gap-3 py-3" key={doc.id}>
              <input aria-label={"Izberi "+doc.filename} type="checkbox" disabled={!doc.kind||doc.status==="arhiviran"} checked={selected.includes(doc.id)} onChange={e=>choose(e.target.checked?[...selected,doc.id]:selected.filter(i=>i!==doc.id))}/>
              <div className="flex-1 min-w-40"><p className="break-all font-medium">{doc.filename}</p><p className="text-sm text-slate-600 dark:text-slate-300">{doc.kind&&labels[doc.kind]}</p><time className="text-xs text-slate-500" dateTime={doc.created+"Z"}>{new Date(doc.created+"Z").toLocaleString("sl-SI",{timeZone:"Europe/Ljubljana"})}</time></div>
              <span className={`text-xs font-semibold px-3 py-1.5 rounded-full ${["error","ocr_napaka"].includes(docStatus(doc))?"bg-rose-50 text-rose-800":["ok","potrjen"].includes(docStatus(doc))?"bg-lime-100 text-lime-900":"bg-teal-50 text-teal-800"}`}>{labels[docStatus(doc)]||"Naloženo"}</span>
              <button className={btnS} onClick={()=>{discuss(doc.id);document.getElementById("obvestila")?.scrollIntoView()}}>Pogovor</button>
              {doc.kind && doc.kind !== "neznano" && <button className={btnS} disabled={busy} onClick={()=>downloadDocuments([doc.id],true)}>Prenesi</button>}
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
          {!rows.length && <p className="text-sm text-slate-600 dark:text-slate-400">{snapshot.documents.length?"Noben dokument ne ustreza filtrom.":"Dokumentov še ni."}</p>}
        </section>
      </>}
    </main>
  </div>;
}

