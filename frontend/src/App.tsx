import { useEffect, useState, useRef } from "react";
import MultiPageScan from "./MultiPageScan";

const MAX_BATCH = 50;
type UploadItem = {
  file: File;
  client: string;
  state: "waiting" | "reading" | "done" | "failed";
  error?: string;
  saved?: Inv;
};

type Inv = { id: number; revision: number; client_id: number | null; user_id: number; user_name?: string; created: string; mime: string; filename: string; status: string; stanje: string; vrsta: string; data: any; warnings: string[]; napaka?: string | null; minimax_id?: string | null; suggested_client?: {id:number;name:string;tax:string;kind:string}|null };

const ICON: Record<string, string> = {
  upload: "M4 14.899A7 7 0 1 1 15.71 8h1.79a4.5 4.5 0 0 1 2.5 8.242M12 12v9m4-4-4-4-4 4",
  camera: "M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3zM12 17a4 4 0 1 0 0-8 4 4 0 0 0 0 8z",
  file: "M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8zM14 2v6h6M16 13H8M16 17H8M10 9H8",
  check: "M22 11.08V12a10 10 0 1 1-5.93-9.14M22 4 12 14.01l-3-3",
  alert: "M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0zM12 9v4M12 17h.01",
  download: "M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3",
  trash: "M3 6h18M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2",
  logout: "M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9",
  link: "M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71",
  chart: "M3 3v18h18M7 15l4-4 4 4 5-6",
  refresh: "M21 12a9 9 0 1 1-3-6.7L21 8M21 3v5h-5",
  x: "M18 6 6 18M6 6l12 12",
  save: "M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2zM17 21v-8H7v8M7 3v5h8",
  send: "m22 2-7 20-4-9-9-4zM22 2 11 13",
};
const Ico = ({ n, c = "w-5 h-5" }: { n: string; c?: string }) => (
  <svg className={c} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={ICON[n]} /></svg>
);

const FIELDS: [string, string][] = [
  ["dobavitelj.naziv", "Dobavitelj"], ["dobavitelj.davcna_stevilka", "Davčna številka"], ["dobavitelj.iban", "IBAN"],
  ["stevilka_racuna", "Številka računa"], ["datum_racuna", "Datum računa"], ["datum_storitve", "Datum storitve"],
  ["datum_zapadlosti", "Zapadlost"], ["datum_dobave", "Datum dobave"], ["datum_prejema", "Datum prejema"],
  ["dobavitelj.naslov", "Naslov dobavitelja"], ["dobavitelj.posta", "Pošta"], ["dobavitelj.kraj", "Kraj"], ["dobavitelj.drzava", "Država"], ["dobavitelj.id_ddv", "ID za DDV"], ["dobavitelj.maticna_stevilka", "Matična številka"], ["dobavitelj.bic", "BIC/SWIFT"],
  ["kupec.naziv", "Kupec"], ["kupec.davcna_stevilka", "Davčna številka kupca"], ["kupec.maticna_stevilka", "Matična številka kupca"], ["kupec.naslov", "Naslov kupca"], ["kupec.posta", "Pošta kupca"], ["kupec.kraj", "Kraj kupca"], ["kupec.drzava", "Država kupca"], ["kupec.id_ddv", "ID za DDV kupca"], ["valuta", "Valuta"], ["nacin_placila", "Način plačila"], ["sklic", "Sklic"], ["popust", "Popust"], ["stroski", "Dodatni stroški"], ["oprostitev_ddv", "Oprostitev DDV"],
];
const AMOUNTS: [string, string][] = [["skupaj_neto", "Neto"], ["skupaj_ddv", "DDV"], ["skupaj_bruto", "Skupaj"]];
const CHIP: Record<string, [string, string]> = {
  "Čaka na pregled": ["bg-amber-50 text-amber-700 ring-amber-600/20 dark:bg-amber-500/10 dark:text-amber-300 dark:ring-amber-400/20", "bg-amber-500"],
  "Pripravljen za prenos": ["bg-blue-50 text-blue-700 ring-blue-600/20 dark:bg-blue-500/10 dark:text-blue-300 dark:ring-blue-400/20", "bg-blue-500"],
  "Osnutek v Minimaxu": ["bg-emerald-50 text-emerald-700 ring-emerald-600/20 dark:bg-emerald-500/10 dark:text-emerald-300 dark:ring-emerald-400/20", "bg-emerald-500"],
  "Napaka": ["bg-red-50 text-red-700 ring-red-600/20 dark:bg-red-500/10 dark:text-red-300 dark:ring-red-400/20", "bg-red-500"],
};
const get = (o: any, p: string) => p.split(".").reduce((a, k) => a?.[k], o) ?? "";
const set = (o: any, p: string, v: string) => {
  const c = structuredClone(o ?? {}); const ks = p.split("."); let t = c;
  ks.slice(0, -1).forEach(k => (t = t[k] ??= {})); t[ks[ks.length - 1]] = v === "" ? null : v; return c;
};
const eur = (v: any) => { const n = Number(String(v).replace(",", ".")); return v === "" || v == null || isNaN(n) ? "—" : n.toLocaleString("sl-SI", { style: "currency", currency: "EUR" }); };
const ini = (s: string) => (String(s || "?").split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]).join("") || "?").toUpperCase();

const inp = "w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-sm shadow-sm placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/40 focus:border-blue-500 disabled:opacity-60";
const btnP = "inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold text-white bg-green-700 shadow-sm hover:bg-green-800 disabled:opacity-50 disabled:cursor-not-allowed transition cursor-pointer";
const btnS = "inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 transition cursor-pointer";
const card = "rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm";
const lbl = "block text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400 mb-1.5";

const Chip = ({ s }: { s: string }) => {
  const [c, d] = CHIP[s] || ["", "bg-slate-400"];
  return <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset whitespace-nowrap ${c}`}><span className={`h-1.5 w-1.5 rounded-full ${d}`} />{s}</span>;
};
const Logo = () => (
  <div className="flex items-center gap-2.5">
    <div className="grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-blue-500 to-indigo-600 text-white shadow-md shadow-blue-600/30"><Ico n="file" c="w-5 h-5" /></div>
    <div className="text-lg font-bold tracking-tight">Račun <span className="text-blue-600 dark:text-blue-400">AI</span></div>
  </div>
);
const Footer = () => (
  <footer className="py-6 text-center text-xs text-slate-500 dark:text-slate-500">Program je v lasti družbe Računovodski servis Domen © 2026</footer>
);
const Banner = ({ msg, onClose }: { msg: string; onClose: () => void }) => {
  const ok = msg.startsWith("✔");
  return (
    <div className={`flex items-start gap-3 rounded-xl border px-4 py-3 text-sm ${ok ? "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-200" : "border-red-200 bg-red-50 text-red-800 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-200"}`}>
      <Ico n={ok ? "check" : "alert"} c="w-5 h-5 mt-0.5 shrink-0" />
      <div className="flex-1 whitespace-pre-line">{ok ? msg.slice(1).trim() : msg}</div>
      <button onClick={onClose} aria-label="Zapri" className="opacity-60 hover:opacity-100"><Ico n="x" c="w-4 h-4" /></button>
    </div>);
};

const statementFields = [
  ["stevilka","Številka izpiska"],["iban","IBAN"],["valuta","Valuta"],
  ["datum","Datum izpiska"],["od","Obdobje od"],["do","Obdobje do"],
  ["zacetno_stanje","Začetno stanje"],["koncno_stanje","Končno stanje"],
  ["stevilo_transakcij","Število transakcij na izvirniku"],
];
const transactionFields = [
  ["datum","Datum knjiženja"],["datum_valute","Datum valute"],["opis","Opis"],["sklic","Sklic"],["znesek","Znesek (+ priliv, − odliv)"],
];

function StatementEditor({value,disabled,onChange}:{value:any;disabled:boolean;onChange:(value:any)=>void}) {
  const statement=value || {};
  const rows=Array.isArray(statement.transakcije)?statement.transakcije:[];
  return <section className="space-y-3">
    <h3 className="font-semibold">Podatki izpiska</h3>
    <div className="grid gap-3 sm:grid-cols-3">
      {statementFields.map(([key,label])=><label className="text-sm" key={key}>{label}
        <input className={inp} disabled={disabled} value={statement[key]??""}
          inputMode={key==="stevilo_transakcij"?"numeric":undefined}
          onChange={e=>{const val=e.target.value;onChange({...statement,transakcije:rows,
            [key]:key==="stevilo_transakcij"&&/^\d+$/.test(val)?Number(val):val});}}/>
      </label>)}
    </div>
    {rows.map((row:any,index:number)=><fieldset className="grid gap-2 rounded-lg border p-3 sm:grid-cols-3" key={index}>
      <legend className="px-1 text-sm">Transakcija {index+1}</legend>
      {transactionFields.map(([key,label])=><label className="text-sm" key={key}>{label}
        <input className={inp} value={row?.[key]??""} disabled={disabled} onChange={e=>onChange({...statement,
          transakcije:rows.map((item:any,n:number)=>n===index?{...item,[key]:e.target.value}:item)})}/>
      </label>)}
      {!disabled&&<button className={btnS} onClick={()=>onChange({...statement,transakcije:rows.filter((_:any,n:number)=>n!==index)})}>Odstrani transakcijo</button>}
    </fieldset>)}
    {!disabled&&<button className={btnS} onClick={()=>onChange({...statement,transakcije:[...rows,{}]})}>Dodaj transakcijo</button>}
  </section>;
}

export default function App() {
  const [tok, setTok] = useState(localStorage.getItem("tok"));
  const [tab, setTab] = useState<"racuni" | "minimax" | "dashboard" | "clients" | "employees" | "audit">("dashboard");
  const [checked, setChecked] = useState<Set<number>>(new Set());
  const [downloading, setDownloading] = useState(false);
  const [list, setList] = useState<Inv[]>([]);
  const [sel, setSel] = useState<Inv | null>(null);
  const [msg, setMsg] = useState(""); const [busy, setBusy] = useState(false); const [over, setOver] = useState(false);
  const [batch, setBatch] = useState<UploadItem[]>([]);
  const batchGeneration = useRef(0);
  const processing = useRef(false);
  const [em, setEm] = useState(""); const [pw, setPw] = useState(""); const [code, setCode] = useState("");
  const [prev, setPrev] = useState<any>(null);
  const [choice, setChoice] = useState<{ create: boolean; id: number | null }>({ create: false, id: null });
  const [dash, setDash] = useState<any>(null);
  const [profile, setProfile] = useState<any>(null);
  const [ownName, setOwnName] = useState("");
  const [savingName, setSavingName] = useState(false);
  const [clients, setClients] = useState<any[]>([]);
  const [duplicates, setDuplicates] = useState<{id:number;filename:string;status:string}[]>([]);
  const [employees, setEmployees] = useState<any[]>([]);
  const [team, setTeam] = useState<{id:number;name:string}[]>([]);
  const [auditActor,setAuditActor]=useState("");
  const [syncTime,setSyncTime]=useState("");
  const [syncError,setSyncError]=useState(false);
  const [dbType,setDbType]=useState("");
  const [dirty,setDirty]=useState(false);
  const syncGeneration=useRef(0);
  const [userSearch, setUserSearch] = useState("");
  const [userStatus, setUserStatus] = useState("");
  const [events, setEvents] = useState<any[]>([]);
  const [overview, setOverview] = useState<any>(null);
  const [clientId, setClientId] = useState("");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [month, setMonth] = useState("");
  const [employeeFilter, setEmployeeFilter] = useState("");
  const [docUrl, setDocUrl] = useState("");
  const [suggestion,setSuggestion]=useState<{id:number;name:string;tax:string;kind:string;invoiceId:number}|null>(null);
  const [kindFilter,setKindFilter]=useState("");
  const [hints,setHints]=useState<{field:string;value:string;samples:number;invoiceId:number;revision:number}[]>([]);
  const [backgroundOCR,setBackgroundOCR]=useState(true);
  const [companyForm, setCompanyForm] = useState<any>({name:"",tax:"",registration:"",address:"",contact:"",minimax_org:""});
  const [employeeForm, setEmployeeForm] = useState<any>({email:"",display_name:"",password:"",role:"zaposleni",active:true,clients:[]});
  const [nameEdit, setNameEdit] = useState<{id:number;value:string}|null>(null);
  const admin = profile?.role === "admin";
  const canApprove = admin || profile?.role === "racunovodja";
  const canEdit = canApprove || profile?.role === "zaposleni";


  const logout = () => { batchGeneration.current++; processing.current = false; setBatch([]); localStorage.removeItem("tok"); setTok(null); setChecked(new Set()); setList([]); setSel(null); setPrev(null); setProfile(null); setOwnName(""); setClients([]); setEmployees([]); setTeam([]); setAuditActor(""); setSyncTime(""); setSyncError(false); setDbType(""); setDirty(false); setEmployeeFilter(""); syncGeneration.current++; setUserSearch(""); setUserStatus(""); setNameEdit(null); setEvents([]); setOverview(null); setDash(null); setClientId(""); setKindFilter(""); setSuggestion(null); setTab("dashboard"); };
  const api = async (path: string, opt: RequestInit = {}) => {
    const r = await fetch("/api" + path, { ...opt, headers: { ...(opt.headers || {}), ...(tok ? { Authorization: "Bearer " + tok } : {}) } });
    if (r.status === 401 && tok && localStorage.getItem("tok")===tok) logout();
    if (!r.ok) throw new Error((await r.json().catch(() => ({}))).detail || r.statusText);
    return r;
  };
  const jpost = (path: string, body: any, method = "POST") =>
    api(path, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const load = async () => { const generation=++syncGeneration.current; const rows=await (await api("/invoices",{cache:"no-store"})).json(); if(generation===syncGeneration.current)setList(rows); };
  const loadDash = async () => {
    try {
      const [st, stats, hist] = await Promise.all([api("/minimax/status"), api("/minimax/stats"), api("/minimax/history")].map(p => p.then(r => r.json())));
      setDash({ st, stats, hist });
    } catch (e: any) { setMsg(e.message); }
  };
  const getJson = async (path: string) => (await api(path)).json();
  const refreshWorkspace = async () => { const p = await getJson("/me"); setProfile(p);setClients(await getJson("/clients")); };
  const saveOwnName = async () => { if (!ownName.trim() || savingName) return; setSavingName(true);setMsg("");try { const p = await (await jpost("/me/name",{display_name:ownName},"PUT")).json();setProfile(p);setOwnName("");await load(); } catch(e:any) {setMsg(e.message);} finally {setSavingName(false);} };
  useEffect(() => {
    if(!tok || busy)return;
    let cancelled=false,running=false;
    const refresh=async()=>{
      if(cancelled || running || document.visibilityState!=="visible")return;
      running=true; const generation=++syncGeneration.current;
      try {
        const path=`/workspace?view=${tab}${tab==="audit"&&auditActor?`&actor_id=${encodeURIComponent(auditActor)}`:""}`;
        const w=await (await api(path,{cache:"no-store"})).json();
        if(cancelled || generation!==syncGeneration.current)return;
        setProfile(w.profile);setClients(w.clients);setList(w.invoices);setSel(old=>old&&!w.invoices.some((i:Inv)=>i.id===old.id)?null:old);setOverview(w.overview);setTeam(w.team||[]);setDbType(w.database_type||"");
        if(w.events)setEvents(w.events);
        if(w.minimax)setDash((old:any)=>({st:old?.st||{povezano:false,sporocilo:"Preverjanje povezave…"},...w.minimax}));
        setSyncTime(new Date().toLocaleTimeString("sl-SI"));setSyncError(false);
      }catch{if(!cancelled)setSyncError(true);}finally{running=false;}
    };
    refresh();const timer=window.setInterval(refresh,10000);
    document.addEventListener("visibilitychange",refresh);window.addEventListener("focus",refresh);
    return()=>{cancelled=true;window.clearInterval(timer);document.removeEventListener("visibilitychange",refresh);window.removeEventListener("focus",refresh);};
  },[tok,tab,auditActor,busy]);
  useEffect(()=>{
    if(!sel || busy)return;
    const current=list.find(i=>i.id===sel.id);
    if(!current)return;
    if(!dirty && (current.revision>sel.revision || (current.revision===sel.revision && (current.stanje!==sel.stanje || current.user_name!==sel.user_name)))){setSel(current);setPrev(null);}
  },[list,sel,busy,dirty]);
  useEffect(() => {
    if (!tok || !profile?.id) return;
    const ping = () => { if (document.visibilityState === "visible") api("/me/presence", {method:"POST"}).catch(()=>{}); };
    ping(); const timer = window.setInterval(ping, 60000);
    document.addEventListener("visibilitychange",ping);
    return () => {window.clearInterval(timer);document.removeEventListener("visibilitychange",ping);};
  },[tok,profile?.id]);
  useEffect(() => {
    if (!tok || !admin || (tab!=="employees" && tab!=="clients")) return;
    let cancelled=false;
    const refresh=async()=>{try{const rows=await getJson("/employees");if(!cancelled)setEmployees(rows);}catch(e:any){if(!cancelled)setMsg(e.message);}};
    refresh();const timer=window.setInterval(refresh,30000);
    return ()=>{cancelled=true;window.clearInterval(timer);};
  },[tok,admin,tab]);
  useEffect(() => { setDocUrl(""); if(!sel || !tok) return; let active=true; let url=""; api(`/invoices/${sel.id}/document`).then(r=>r.blob()).then(b=>{ if(active){url=URL.createObjectURL(b);setDocUrl(url);} }).catch(e=>{if(active)setMsg(e.message);});return ()=>{active=false;if(url)URL.revokeObjectURL(url);}; },[sel?.id,tok]);
  useEffect(()=>{
    setDuplicates([]);
    if (!tok || !sel?.id || dirty) return;
    let active = true;
    getJson(`/invoices/${sel.id}/duplicates`).then(rows=>{if(active)setDuplicates(rows);}).catch(()=>{});
    return ()=>{active=false;};
  },[tok,sel?.id,sel?.revision,dirty,list]);
  const editPortalAccount = (account:any) => {
    setEmployeeForm({...account,password:""});
    setTab("employees");
    requestAnimationFrame(()=>document.getElementById("account-editor")?.scrollIntoView({block:"start"}));
  };
  const saveCompany = async () => { try { await jpost(companyForm.id?`/clients/${companyForm.id}`:"/clients",companyForm,companyForm.id?"PUT":"POST"); await refreshWorkspace(); setCompanyForm({name:"",tax:"",registration:"",address:"",contact:"",minimax_org:""});setMsg("✔ Stranka shranjena."); } catch(e:any){setMsg(e.message);} };
  const saveEmployee = async () => { try { await jpost(employeeForm.id?`/employees/${employeeForm.id}`:"/employees",employeeForm,employeeForm.id?"PUT":"POST");setEmployees(await getJson("/employees"));await refreshWorkspace();await load();setEmployeeForm({email:"",display_name:"",password:"",role:"zaposleni",active:true,clients:[]});setMsg(employeeForm.role==="stranka" ? "✔ Račun stranke shranjen." : "✔ Zaposleni shranjen."); } catch(e:any){setMsg(e.message);} };
  const changeSharedAccess=async(ids:number[],enabled:boolean)=>{
    if(!ids.length)return;
    if(enabled&&!window.confirm("Izbrani uporabniki bodo imeli dostop do vseh poslovnih strank in računov. Nadaljujem?"))return;
    try{await jpost("/employees/shared-access",{user_ids:ids,enabled},"PUT");setEmployees(await getJson("/employees"));setMsg("✔ Skupni dostop posodobljen.");}catch(e:any){setMsg(e.message);}
  };
  const showUserInvoices=(id:number)=>{if(dirty&&!window.confirm("Zavrzi neshranjene spremembe?"))return;setEmployeeFilter(String(id));setClientId("");setMonth("");setSearch("");setStatusFilter("");setSel(null);setPrev(null);setDirty(false);setTab("racuni");};
  const showUserActivity=(id:number)=>{setAuditActor(String(id));setEvents([]);setTab("audit");};
  const saveEmployeeName = async () => { if (!nameEdit) return; try { await jpost(`/employees/${nameEdit.id}/name`,{display_name:nameEdit.value},"PUT");setNameEdit(null);setEmployees(await getJson("/employees"));await refreshWorkspace();await load();setMsg("✔ Ime zaposlenega shranjeno."); } catch(e:any){setMsg(e.message);} };
  const downloadCsv = async () => { try { const b=await (await api("/invoices-xlsx")).blob();const url=URL.createObjectURL(b); const a=document.createElement("a");a.href=url;a.download="racuni.xlsx";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000); } catch(e:any){setMsg(e.message);} };
  const invoiceAction = async (action:string) => {if(!sel)return;setBusy(true);try {setSel(await (await api(`/invoices/${sel.id}/${action}?revision=${sel.revision}`,{method:"POST"})).json());setPrev(null);setDirty(false);await load();}catch(e:any){setMsg(e.message);}finally{setBusy(false);}};

  useEffect(() => { if (tok && tab === "minimax") loadDash(); }, [tab, tok]);

  useEffect(()=>{
    let active=true; setSuggestion(null);
    if(tok && sel && !sel.client_id && sel.status==="pregled" && !dirty)
      api(`/invoices/${sel.id}/client-suggestion`).then(r=>r.json()).then(r=>{if(active)setSuggestion(r.suggestion?{...r.suggestion,invoiceId:sel.id}:null);}).catch(()=>{});
    return ()=>{active=false;};
  },[tok,sel?.id,sel?.revision,sel?.status,dirty]);

  useEffect(()=>{
    let active=true;setHints([]);
    if(tok&&sel&&sel.client_id&&!dirty&&["pregled","potrjen"].includes(sel.status))
      api(`/invoices/${sel.id}/review-hints`).then(r=>r.json()).then(r=>{if(active)setHints(r.hints.map((h:any)=>({...h,invoiceId:sel.id,revision:sel.revision})));}).catch(()=>{});
    return()=>{active=false;};
  },[tok,sel?.id,sel?.revision,sel?.client_id,dirty]);

  const auth = async (kind: "login" | "register") => {
    try {
      const r = await fetch(`/api/auth/${kind}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: em, password: pw, code }) });
      const j = await r.json(); if (!r.ok) throw new Error(j.detail);
      if(j.role==="stranka"){localStorage.removeItem("tok");window.location.assign("/?portal");return;} localStorage.setItem("tok", j.token); setTok(j.token); setMsg("");
    } catch (e: any) { setMsg(e.message); }
  };
  const processBatch = async (items: UploadItem[], indexes: number[]) => {
    if (processing.current || !canEdit) return;
    processing.current = true;
    const generation = ++batchGeneration.current;
    const active = () => generation === batchGeneration.current && localStorage.getItem("tok") === tok;
    setBatch(items);
    setMsg("");
    const update = (index: number, patch: Partial<UploadItem>) => {
      setBatch(rows => rows.map((row, i) => i === index ? { ...row, ...patch } : row));
    };
    try {
      for (const index of indexes) {
        if (!active()) break;
        const item = items[index];
        update(index, { state: "reading", error: undefined });
        try {
          let invoice: Inv;
          if (item.saved) {
            const path = `/invoices/${item.saved.id}/retry?revision=${item.saved.revision}`;
            invoice = await (await api(path, { method: "POST" })).json();
          } else {
            const body = new FormData();
            if (item.client) body.append("client_id", item.client);
            body.append("files", item.file);
            if(backgroundOCR) body.append("defer_ocr","true");
            const [result] = await (await api("/invoices", { method: "POST", body })).json();
            if (result.error) throw new Error(result.error);
            invoice = result;
          }
          if (!active()) break;
          syncGeneration.current++;
          setList(rows => {
            const existing = rows.find(row => row.id === invoice.id);
            if (existing && existing.revision > invoice.revision) return rows;
            return [invoice, ...rows.filter(row => row.id !== invoice.id)].sort((a,b) => b.id - a.id);
          });
          if (invoice.status === "ocr_napaka") {
            update(index, { state: "failed", saved: invoice, error: invoice.warnings.join(" ") || "Branje ni uspelo." });
          } else {
            update(index, { state: "done", saved: invoice });
            setSel(current => current ?? invoice);
          }
        } catch (error) {
          if (active()) update(index, { state: "failed", error: error instanceof Error ? error.message : "Nalaganje ni uspelo." });
        }
      }
    } finally {
      if (generation === batchGeneration.current) processing.current = false;
    }
  };
  const upload = (files: FileList | File[] | null) => {
    if (!files?.length || processing.current || !canEdit) return;
    if (files.length > MAX_BATCH) {
      setMsg(`Izberite največ ${MAX_BATCH} datotek naenkrat.`);
      return;
    }
    const items: UploadItem[] = Array.from(files, file => ({ file, client: clientId, state: "waiting" }));
    return processBatch(items, items.map((_, index) => index));
  };
  const batchActive = batch.some(item => item.state === "waiting" || item.state === "reading");
  const save = async (confirmIt: boolean) => {
    if (!sel) return null;
    const u = await (await jpost(`/invoices/${sel.id}`, { data: sel.data, confirm: confirmIt, revision: sel.revision, acknowledge: confirmIt }, "PUT")).json();
    setSel(u); setDirty(false); await load(); return u as Inv;
  };
  const pick = (i: Inv) => { if(dirty && !window.confirm("Zavrzi neshranjene spremembe?"))return; setDirty(false);setSel(i); setPrev(null); setChoice({ create: false, id: null }); setMsg(""); };
  const exportZip = async () => {
    if (!sel) return;
    const response = await api(`/invoices/${sel.id}/export?include_json=false`);
    const b = await response.blob();
    const a = document.createElement("a"); a.href = URL.createObjectURL(b);
    a.download = sel.filename.replace(/\.[^.]+$/, "") + (b.type === "application/pdf" ? ".pdf" : "_minimax.zip"); a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  };
  const remove = async () => { if (sel && window.confirm("Arhiviram račun? Original ostane shranjen.")) { await api(`/invoices/${sel.id}?revision=${sel.revision}`, { method: "DELETE" }); setSel(null); setPrev(null); setDirty(false); await load(); } };
  const openPreview = async () => {
    if (!sel) return; setBusy(true); setMsg("");
    try { const u = await save(false); setPrev(await (await api(`/invoices/${(u || sel).id}/minimax/preview`, { method: "POST" })).json()); }
    catch (e: any) { setMsg(e.message); } finally { setBusy(false); }
  };
  const push = async () => {
    if (!sel || stale || !window.confirm("Potrjujem, da sem preveril original, podatke in opozorila. Prenesi osnutek v Minimax?")) return; setBusy(true); setMsg("");
    try {
      const approved=await save(true);
      const r = await (await jpost(`/invoices/${sel.id}/minimax`, { customer_id: choice.id, create_partner: choice.create, revision:approved?.revision })).json();
      if (r.ok) { setMsg("✔ " + r.sporocilo); setPrev(null); }
      else { setMsg(r.sporocilo); if (r.koda === "stranka_ni") setPrev((p: any) => ({ ...p, stranka: { match: null, customer: null, kandidati: r.kandidati || [] } })); }
      await load(); const cur = (await (await api("/invoices")).json() as Inv[]).find(x => x.id === sel.id); if (cur) setSel(cur);
    } catch (e: any) { setMsg(e.message); await load(); } finally { setBusy(false); }
  };

  /* ---------- prijava ---------- */
  if (!tok) return (
    <div className="min-h-screen flex flex-col">
      <div className="flex-1 grid md:grid-cols-2">
        <aside className="hidden md:flex flex-col justify-between bg-gradient-to-br from-blue-700 via-blue-700 to-indigo-800 p-12 text-white">
          <div className="flex items-center gap-2.5"><div className="grid h-9 w-9 place-items-center rounded-xl bg-white/15"><Ico n="file" /></div><span className="text-lg font-bold tracking-tight">Račun AI</span></div>
          <div className="space-y-6">
            <h2 className="text-4xl font-bold leading-tight tracking-tight">Računi v Minimaxu,<br />brez ročnega vnosa.</h2>
            <ul className="space-y-3 text-blue-100">
              {["Samodejno branje PDF računov in fotografij", "Preverjanje zneskov, DDV in davčne številke", "Prenos v Minimax po vaši potrditvi"].map(t => (
                <li key={t} className="flex items-center gap-3"><span className="grid h-6 w-6 place-items-center rounded-full bg-white/15"><Ico n="check" c="w-3.5 h-3.5" /></span>{t}</li>))}
            </ul>
          </div>
          <p className="text-xs text-blue-200/80">Program je v lasti družbe Računovodski servis Domen © 2026</p>
        </aside>
        <main className="flex items-center justify-center p-6">
          <div className="w-full max-w-sm space-y-5">
            <div className="md:hidden"><Logo /></div>
            <div><h1 className="text-2xl font-bold tracking-tight">Dobrodošli</h1><p className="text-sm text-slate-500 mt-1">Prijavite se ali ustvarite račun.</p></div>
            <div className="space-y-3">
              <div><label className={lbl}>E-naslov</label><input className={inp} type="email" placeholder="ime@podjetje.si" value={em} onChange={e => setEm(e.target.value)} /></div>
              <div><label className={lbl}>Geslo</label><input className={inp} type="password" placeholder="Vsaj 10 znakov" value={pw} onChange={e => setPw(e.target.value)} /></div>
              <div><label className={lbl}>Koda za registracijo</label><input className={inp} placeholder="Samo ob prvi registraciji" value={code} onChange={e => setCode(e.target.value)} /></div>
            </div>
            {msg && <Banner msg={msg} onClose={() => setMsg("")} />}
            <div className="grid grid-cols-2 gap-2"><button className={btnP} onClick={() => auth("login")}>Prijava</button><button className={btnS} onClick={() => auth("register")}>Registracija</button></div><a className="text-sm text-blue-700 underline" href="/?portal">Portal za poslovne stranke</a>
          </div>
        </main>
      </div>
      <div className="md:hidden"><Footer /></div>
    </div>);

  if (!profile || !profile.display_name?.trim()) return (
    <main className="min-h-screen flex items-center justify-center p-6">
      <div className={`${card} w-full max-w-md p-6 space-y-4`}>
        <Logo />
        {!profile ? <><h1 className="text-xl font-bold">Nalaganje profila</h1><button className={btnS} onClick={() => refreshWorkspace().catch(e=>setMsg(e.message))}>Poskusi znova</button></> : <>
          <h1 className="text-2xl font-bold">Kako ti je ime?</h1>
          <p className="text-sm text-slate-500">Vnesi prikazno ime, ki bo uporabljeno pri računih in v zgodovini. E-pošta in geslo ostaneta enaka.</p>
          <form className="space-y-3" onSubmit={e=>{e.preventDefault();void saveOwnName();}}>
            <label htmlFor="own-display-name" className={lbl}>Prikazno ime</label>
            <input id="own-display-name" className={inp} placeholder="Npr. Mirko ali Maja" autoComplete="name" maxLength={120} required value={ownName} onChange={e=>setOwnName(e.target.value)} />
            <button type="submit" className={`${btnP} w-full`} disabled={savingName || !ownName.trim()}>{savingName?"Shranjevanje…":"Shrani in nadaljuj"}</button>
          </form>
        </>}
        {msg && <Banner msg={msg} onClose={()=>setMsg("")} />}
        <button className={btnS} onClick={logout}>Odjava</button>
      </div>
    </main>);

  const d = sel?.data || {};
  const documentKind = d.vrsta_dokumenta || "racun";
  const typeNames: Record<string,string> = {racun:"Račun",dokument:"Dokument",bancni_izpisek:"Bančni izpisek",neznano:"Neznana vrsta"};
  const stranka = prev?.stranka;
  const blocked = !!prev?.podvojen || prev?.vrsta !== "prejeti" || !prev?.povezano;
  const needPartner = prev && !stranka?.customer;
  const canPush = !!prev && !blocked && (!needPartner || choice.create || !!choice.id);
  const latest = sel ? list.find(i=>i.id===sel.id) : undefined;
  const stale = !!(sel && latest && (latest.revision>sel.revision || (latest.revision===sel.revision && latest.stanje!==sel.stanje)));
  const locked = stale || !canEdit || ["Osnutek v Minimaxu","V nabiralniku Minimax","Preveri prenos","Arhiviran","V obdelavi","Čaka na OCR"].includes(sel?.stanje || "");
  const filtered = list.filter(i => (!kindFilter || i.vrsta===kindFilter) && (!clientId || String(i.client_id)===clientId) && (!statusFilter || i.stanje===statusFilter) && (!month || i.created.startsWith(month)) && (!employeeFilter || String(i.user_id)===employeeFilter) && (!search || [i.filename,get(i.data,"dobavitelj.naziv"),get(i.data,"kupec.naziv"),get(i.data,"stevilka_racuna")].join(" ").toLowerCase().includes(search.toLowerCase())));
  const selectedDocuments = filtered.filter(invoice => checked.has(invoice.id));
  const allVisibleChecked = filtered.length > 0 && selectedDocuments.length === filtered.length;
  const toggleVisibleDocuments = () => {
    setChecked(previous => {
      const next = new Set(previous);
      for (const invoice of filtered) {
        if (allVisibleChecked) next.delete(invoice.id);
        else next.add(invoice.id);
      }
      return next;
    });
  };
  const deleteSelected = async () => {
    if (!canApprove || busy || downloading || batchActive || !selectedDocuments.length) return;
    if (!window.confirm(`Trajno izbrišem izbrane dokumente (število: ${selectedDocuments.length})? Izvirniki in prebrani podatki bodo odstranjeni iz Račun AI. Izbrisa ni mogoče razveljaviti.`)) return;
    setBusy(true);
    setMsg("");
    try {
      const documents = selectedDocuments.map(({ id, revision, created }) => ({ id, revision, created }));
      await jpost("/invoices/permanent-delete", documents);
      if (localStorage.getItem("tok") !== tok) return;
      const removed = new Set(documents.map(doc => doc.id));
      syncGeneration.current++;
      setList(rows => rows.filter(row => !removed.has(row.id)));
      setChecked(previous => new Set([...previous].filter(id => !removed.has(id))));
      setBatch(rows => rows.filter(row => !row.saved || !removed.has(row.saved.id)));
      setSel(current => current && removed.has(current.id) ? null : current);
      if (sel && removed.has(sel.id)) { setPrev(null); setDirty(false); }
      setMsg(`Trajno izbrisani dokumenti: ${removed.size}.`);
    } catch (error) {
      if (localStorage.getItem("tok") === tok) setMsg(error instanceof Error ? error.message : "Izbris ni uspel.");
    } finally {
      setBusy(false);
    }
  };
  const downloadSelected = async () => {
    if (downloading || !selectedDocuments.length) return;
    setDownloading(true);
    setMsg("");
    try {
      const { default: JSZip } = await import("jszip");
      const zip = new JSZip();
      const failed: string[] = [];
      for (const invoice of selectedDocuments) {
        if (localStorage.getItem("tok") !== tok) return;
        try {
          const response = await api(`/invoices/${invoice.id}/export?include_json=false`);
          if (response.headers.get("content-type")?.startsWith("application/pdf")) {
            const stem = invoice.filename.replace(/\.[^.]+$/, "").replace(/[^a-zA-Z0-9._-]/g, "_");
            zip.file(`dokument_${invoice.id}_${stem}.pdf`, await response.arrayBuffer());
            continue;
          }
          const exported = await JSZip.loadAsync(await response.arrayBuffer());
          const entries = Object.values(exported.files).filter(entry => !entry.dir);
          const xml = entries.filter(entry => /\.xml$/i.test(entry.name));
          const originals = entries.filter(entry => !/\.(xml|json)$/i.test(entry.name));
          if (xml.length !== 1 || originals.length !== 1) {
            throw new Error("Manjka PDF ali XML.");
          }
          const original = originals[0];
          const safeName = original.name.split("/").pop()!.replace(/[<>:"|?*\\\x00-\x1f]/g, "_").replace(/[. ]+$/, "");
          const extension = safeName.match(/\.[^.]+$/)?.[0] || "";
          const stem = safeName.slice(0, safeName.length - extension.length).replace(/[. ]+$/, "").slice(0, 160) || "racun";
          const base = `${invoice.vrsta==="bancni_izpisek"?"izpisek":"racun"}_${invoice.id}_${stem}`;
          const [pdfBytes, xmlBytes] = await Promise.all([original.async("uint8array"), xml[0].async("uint8array")]);
          zip.file(base + extension, pdfBytes);
          zip.file(base + ".xml", xmlBytes);
        } catch (error) {
          const reason = error instanceof Error ? error.message : "Izvoz ni uspel.";
          failed.push(`#${invoice.id} ${invoice.filename} – ${reason}`);
        }
      }
      if (localStorage.getItem("tok") !== tok) return;
      if (failed.length === selectedDocuments.length) {
        setMsg(`Izvoz ni uspel.\n${failed.join("\n")}`);
        return;
      }
      const archive = await zip.generateAsync({ type: "blob" });
      if (localStorage.getItem("tok") !== tok) return;
      const link = document.createElement("a");
      link.href = URL.createObjectURL(archive);
      link.download = "izbrani_dokumenti.zip";
      document.body.appendChild(link);
      link.click();
      link.remove();
      if (failed.length) {
        const exportedCount = selectedDocuments.length - failed.length;
        setMsg(`V ZIP je vključenih ${exportedCount} od ${selectedDocuments.length} izbranih dokumentov. Izvoz za spodnje dokumente ni uspel.\n${failed.join("\n")}`);
      }
      setTimeout(() => URL.revokeObjectURL(link.href), 60000);
    } catch (error) {
      if (localStorage.getItem("tok") === tok) setMsg(error instanceof Error ? error.message : "Prenos dokumentov ni uspel.");
    } finally {
      setDownloading(false);
    }
  };


  return (
    <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-slate-950 lg:pl-64">
      <aside className="bg-[#102c49] text-white lg:fixed lg:inset-y-0 lg:left-0 lg:w-64 lg:overflow-y-auto flex flex-col p-4 gap-5">
        <div className="rounded-lg bg-white overflow-hidden"><img src="data:image/webp;base64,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" alt="Računovodski servis Domen" className="block w-full h-auto object-contain" /></div>
        <div className="px-2"><div className="flex items-center gap-2 text-xl font-bold"><Ico n="file"/>Račun <span className="text-lime-400">AI</span></div><p className="text-xs text-slate-300 mt-2">Upravljanje računov in dokumentov</p></div>
        <nav className="hidden lg:flex lg:flex-col gap-1">
          {([["dashboard","Nadzorna plošča","chart"],["racuni","Računi / OCR / XML","file"],["minimax","Minimax","link"],["clients","Stranke","file"],["employees","Sodelavci","file"],["audit","Zgodovina","refresh"]] as const).filter(([t])=>(t!=="employees" || admin) && (t!=="minimax" || canApprove)).map(([t,l,ic])=><button key={t} onClick={()=>setTab(t)} aria-current={tab===t?"page":undefined} className={`flex items-center gap-3 rounded-lg px-4 py-3 text-sm text-left font-medium ${tab===t?"bg-green-700 text-white":"text-slate-200 hover:bg-white/10"}`}><Ico n={ic}/>{l}</button>)}
        </nav>
        <div className="hidden lg:block lg:mt-auto border-t border-white/15 pt-4"><button onClick={logout} className="flex items-center gap-3 px-3 py-2 text-sm text-slate-200 hover:text-white"><Ico n="logout"/>Odjava</button></div>
      </aside>
      <header className="sticky top-0 z-20 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 lg:gap-4 lg:px-5 lg:py-4">
          <div><h1 className="text-xl font-bold tracking-tight">Dobrodošli v <span className="text-blue-700 dark:text-blue-300">Račun</span> <span className="text-green-700 dark:text-green-400">AI</span></h1><p className="text-xs text-slate-500">Računovodski servis Domen</p></div>
          <div className="lg:hidden flex gap-2 flex-wrap"><button className={btnS} onClick={()=>setTab("racuni")}>Skeniraj / naloži</button>{admin&&<button className={btnS} onClick={()=>setTab("employees")}>Sodelavci</button>}{canApprove&&<button className={btnS} onClick={()=>setTab("minimax")}>Minimax</button>}<button className={btnS} onClick={logout}>Odjava</button></div>
          <form className="flex gap-2 flex-1 max-w-md" onSubmit={e=>{e.preventDefault();setTab("racuni");}}><input className={inp} aria-label="Išči račune" placeholder="Išči račune, dobavitelje, stranke …" value={search} onChange={e=>setSearch(e.target.value)}/><button className={btnS} type="submit">Išči</button></form>
          <div className="flex items-center gap-3"><span className="grid h-10 w-10 place-items-center rounded-full bg-slate-100 text-slate-700 font-bold">{ini(profile?.display_name||profile?.email)}</span><div><div className="text-sm font-semibold">{profile?.display_name||profile?.email}</div><div className="text-xs text-slate-500">{profile?.role}</div></div></div>
        </div>
      </header>
      <nav aria-label="Mobilna navigacija" className="lg:hidden fixed z-40 bottom-0 inset-x-0 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-700 grid grid-cols-4 gap-1 px-2 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
        {([["dashboard","Domov","chart"],["racuni","Računi","file"],["clients","Stranke","file"],["audit","Zgodovina","refresh"]] as const).map(([t,l,ic])=><button key={t} onClick={()=>setTab(t)} aria-current={tab===t?"page":undefined} className={`flex flex-col items-center gap-1 py-2 text-xs rounded-lg ${tab===t?"text-blue-700 bg-blue-50 dark:bg-slate-800":"text-slate-500"}`}><Ico n={ic}/>{l}</button>)}
      </nav>
      <main className="mx-auto w-full max-w-screen-2xl flex-1 space-y-5 px-4 py-5 pb-28 lg:pb-5 xl:px-6">
        {msg && <Banner msg={msg} onClose={() => setMsg("")} />}
        <div className="text-xs text-slate-500 flex flex-wrap gap-3 items-center"><span className={syncError?"text-red-600":"text-emerald-600"}>{syncError?"Sinhronizacija ni uspela – ponovni poskus samodejno":syncTime?`● Sinhronizirano ob ${syncTime}`:"Povezovanje…"}</span><span>{profile?.shared_access?"Skupno delovno okolje":"Dodeljeni in lastni računi"} · osvežitev vsakih 10 s</span>{admin&&dbType==="sqlite"&&<span className="text-amber-600">SQLite: preveri trajno shranjevanje na Renderju.</span>}</div>

        {tab === "dashboard" && <section className="space-y-5">
          <div className="grid grid-cols-2 xl:grid-cols-5 gap-3">
            {([["Naloženi računi",overview?.total??list.length,"upload"],["V pregledu",list.filter(i=>i.stanje==="Čaka na pregled").length,"alert"],["Pripravljeni za prenos",list.filter(i=>i.stanje==="Pripravljen za prenos").length,"check"],["Osnutki v Minimaxu",list.filter(i=>i.stanje==="Osnutek v Minimaxu").length,"refresh"],["Poslovne stranke",clients.length,"file"]] as const).map(([label,n,ic])=><div key={label} className={`${card} p-4 flex items-center gap-3`}><span className="grid h-11 w-11 shrink-0 place-items-center rounded-lg bg-blue-50 text-blue-700"><Ico n={ic}/></span><div><p className="text-xs font-medium text-slate-500">{label}</p><p className="text-2xl font-bold tabular-nums">{n}</p></div></div>)}
          </div>
          <div className="grid gap-4 xl:grid-cols-3">
            <div className={`${card} p-4`}><div className="h-full min-h-[220px] border-2 border-dashed border-blue-300 rounded-lg flex flex-col items-center justify-center text-center p-4 gap-3 bg-blue-50/40 dark:bg-slate-800" onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();if(!canEdit||batchActive)return;if(clientId){setMsg("Pred nalaganjem preverite izbrano stranko v zavihku Računi.");setTab("racuni");return;}upload(e.dataTransfer.files);setTab("racuni");}}><Ico n="upload" c="w-10 h-10 text-blue-700"/><h2 className="font-bold text-lg">Naložite račune</h2><p className="text-sm text-slate-500">PDF, JPG, PNG ali WEBP · do {MAX_BATCH} datotek</p><button className={btnP} onClick={()=>setTab("racuni")}>Izberi datoteke</button></div></div>
            <div className={`${card} p-5`}><h2 className="font-semibold mb-5">Računi po mesecih</h2><div className="flex gap-2 items-end h-36">{Object.entries(overview?.months||{}).sort().slice(-6).map(([m,n])=><div key={m} className="flex-1 min-w-0 flex flex-col items-center justify-end h-full gap-1"><span className="text-xs">{String(n)}</span><div className="w-full max-w-10 bg-green-500 rounded-t" style={{height:`${100*Number(n)/Math.max(1,...Object.values(overview?.months||{}).map(Number))}%`}}/><span className="text-[10px] text-slate-500 truncate max-w-full">{m}</span></div>)}</div>{!Object.keys(overview?.months||{}).length&&<p className="text-sm text-slate-500">Ni podatkov.</p>}</div>
            <div className={`${card} p-5 space-y-3`}><h2 className="font-semibold">Status računov</h2>{Object.entries(overview?.statuses||{}).map(([label,n])=><div key={label}><div className="flex justify-between gap-2 text-xs"><span>{label}</span><b>{String(n)}</b></div><div className="h-2 mt-1 rounded bg-slate-100 dark:bg-slate-800"><div className="h-full rounded bg-blue-600" style={{width:`${Math.min(100,100*Number(n)/Math.max(1,overview?.total||0))}%`}}/></div></div>)}{!Object.keys(overview?.statuses||{}).length&&<p className="text-sm text-slate-500">Ni podatkov.</p>}</div>
          </div>
          <div className={`${card} overflow-hidden`}><div className="flex flex-wrap items-center justify-between gap-2 p-5"><h2 className="text-lg font-bold">Zadnji naloženi računi</h2><button className={btnS} onClick={()=>setTab("racuni")}>Odpri vse račune</button></div><div className="overflow-x-auto"><table className="w-full text-sm text-left"><thead className="bg-slate-100 dark:bg-slate-800 text-slate-500"><tr>{["Dobavitelj","Številka računa","Datum","Znesek","Status","Naložil"].map(x=><th key={x} className="px-4 py-3 font-medium whitespace-nowrap">{x}</th>)}</tr></thead><tbody>{[...list].sort((a,b)=>b.created.localeCompare(a.created)).slice(0,8).map(i=><tr key={i.id} className="border-t border-slate-100 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800"><td className="px-4 py-3"><button className="flex items-center gap-2 text-left font-semibold hover:underline" onClick={()=>{pick(i);setTab("racuni");}}><Ico n="file" c="w-5 h-5 text-red-600 shrink-0"/>{get(i.data,"dobavitelj.naziv")||i.filename}</button></td><td className="px-4 py-3">{get(i.data,"stevilka_racuna")||"—"}</td><td className="px-4 py-3 whitespace-nowrap">{get(i.data,"datum_racuna")||"—"}</td><td className="px-4 py-3 whitespace-nowrap font-medium">{eur(get(i.data,"skupaj_bruto"))}</td><td className="px-4 py-3"><Chip s={i.stanje}/></td><td className="px-4 py-3 whitespace-nowrap">{i.user_name||`Uporabnik #${i.user_id}`}</td></tr>)}</tbody></table>{!list.length&&<p className="p-8 text-center text-sm text-slate-500">Ni še naloženih računov.</p>}</div></div>
        </section>}
        {tab === "clients" && <section className="space-y-4"><h1 className="text-2xl font-bold">Poslovne stranke</h1>{admin&&<div className={`${card} p-5 space-y-3`}>
          <h2 className="font-semibold">Dostop do portala</h2>
          {employees.filter(account=>account.role==="stranka").map(account=>{
            const assigned=clients.find(client=>client.id===account.clients[0]);
            return <div key={account.id} className="flex flex-wrap justify-between gap-2 border-t pt-2">
              <div><p className="font-medium">{assigned?.name || account.requested_company || account.email}</p>
                <p className="text-sm text-slate-500">{account.email} · {account.active?(assigned?"Podjetje dodeljeno":"Čaka na dodelitev"):"Dostop izklopljen"}</p></div>
              <button className={btnS} onClick={()=>editPortalAccount(account)}>{assigned?"Uredi dostop":"Dodeli podjetje"}</button>
            </div>;
          })}
          {!employees.some(account=>account.role==="stranka")&&<p className="text-sm text-slate-500">Ni registriranih strank.</p>}
        </div>}{admin&&<div className={`${card} p-5 space-y-3`}><h2 className="font-semibold">{companyForm.id?"Uredi stranko":"Nova stranka"}</h2><div className="grid sm:grid-cols-2 gap-3">{[["name","Naziv"],["tax","Davčna številka"],["registration","Matična številka"],["address","Naslov"],["contact","Kontakt"],["minimax_org","ID organizacije Minimax"]].map(([k,l])=><label key={k} className="text-sm">{l}<input className={inp} value={companyForm[k]||""} onChange={e=>setCompanyForm({...companyForm,[k]:e.target.value})}/></label>)}</div><button className={btnP} onClick={saveCompany}>Shrani stranko</button></div>}<div className="grid sm:grid-cols-2 gap-3">{clients.map(c=><div key={c.id} className={`${card} p-4 space-y-2`}><h2 className="font-bold">{c.name}</h2><p className="text-sm text-slate-500">Davčna: {c.tax} · Minimax: {c.minimax_org||"ni nastavljen"}</p><p className="text-sm">{c.address} {c.contact}</p><button className={btnS} onClick={()=>{setClientId(String(c.id));setTab("racuni");}}>Računi stranke</button>{admin&&<button className={btnS} onClick={()=>setCompanyForm({...c})}>Uredi</button>}</div>)}</div></section>}
        {tab === "employees" && admin && <section className="space-y-4"><div><h1 className="text-2xl font-bold">Uporabniki</h1><p className="text-sm text-slate-500">Vsi registrirani uporabniki, njihove pravice in nedavna aktivnost. Seznam se osveži vsakih 30 sekund.</p></div><div className={`${card} p-4 space-y-2`}><h2 className="font-bold">Skupno delovno okolje</h2><p className="text-sm text-slate-500">Skupni dostop omogoči samo zaposlenim, ki smejo videti vse račune in stranke. Vloge za urejanje in potrjevanje ostanejo enake.</p><button className={btnP} onClick={()=>changeSharedAccess(employees.filter(e=>e.active&&e.role!=="admin"&&e.role!=="stranka"&&!e.shared_access).map(e=>e.id),true)} disabled={!employees.some(e=>e.active&&e.role!=="admin"&&e.role!=="stranka"&&!e.shared_access)}>Omogoči skupni dostop vsem aktivnim sodelavcem</button></div><div className="grid grid-cols-2 md:grid-cols-4 gap-3">{[["Vsi uporabniki",employees.length],["Omogočeni",employees.filter(e=>e.active).length],["Nedavno aktivni",employees.filter(e=>e.recently_active).length],["Deaktivirani",employees.filter(e=>!e.active).length]].map(([label,n])=><div key={String(label)} className={`${card} p-4`}><p className="text-sm text-slate-500">{label}</p><p className="text-2xl font-bold">{n}</p></div>)}</div><div className={`${card} p-4 grid sm:grid-cols-2 gap-3`}><input className={inp} placeholder="Išči po imenu ali e-naslovu" value={userSearch} onChange={e=>setUserSearch(e.target.value)}/><select className={inp} value={userStatus} onChange={e=>setUserStatus(e.target.value)}><option value="">Vsi uporabniki</option><option value="recent">Nedavno aktivni</option><option value="enabled">Omogočeni</option><option value="disabled">Deaktivirani</option></select><p className="text-xs text-slate-500 sm:col-span-2">Nedavno aktiven pomeni zaznano aktivnost v zadnjih 2 minutah, ne nujno trenutno prijavljen. Stare prijave niso bile zabeležene.</p></div><div id="account-editor" className={`${card} scroll-mt-4 p-5 space-y-3`}><h2 className="font-bold">{employeeForm.role==="stranka" ? (employeeForm.id ? "Uredi dostop stranke" : "Nov račun za stranko") : (employeeForm.id ? "Uredi zaposlenega" : "Nov uporabnik")}</h2><input className={inp} placeholder="Ime in priimek" maxLength={120} value={employeeForm.display_name||""} onChange={e=>setEmployeeForm({...employeeForm,display_name:e.target.value})}/><input className={inp} placeholder="E-naslov" value={employeeForm.email} onChange={e=>setEmployeeForm({...employeeForm,email:e.target.value})}/><input className={inp} type="password" placeholder="Geslo (pri urejanju pusti prazno za nespremenjeno)" value={employeeForm.password} onChange={e=>setEmployeeForm({...employeeForm,password:e.target.value})}/><select className={inp} aria-label="Vloga uporabnika" value={employeeForm.role} disabled={!!employeeForm.id && employeeForm.role==="stranka"} onChange={e=>setEmployeeForm({...employeeForm,role:e.target.value,...(e.target.value==="stranka"?{clients:[],shared_access:false}:{})})}>{["admin","racunovodja","pregledovalec","zaposleni","stranka"].map(r=><option key={r}>{r}</option>)}</select><label className="flex gap-2"><input type="checkbox" checked={employeeForm.active} onChange={e=>setEmployeeForm({...employeeForm,active:e.target.checked})}/>Aktiven</label>{employeeForm.role==="stranka" ? <>
              {employeeForm.requested_company&&<p className="text-sm">Naziv ob registraciji: <strong>{employeeForm.requested_company}</strong></p>}
              <label className="block text-sm font-semibold">Podjetje stranke
                <select className={inp} value={employeeForm.clients[0] ?? ""}
                  disabled={!!employees.find(account=>account.id===employeeForm.id)?.clients.length}
                  onChange={e=>setEmployeeForm({...employeeForm,clients:e.target.value?[Number(e.target.value)]:[]})}>
                  <option value="">Izberi podjetje</option>
                  {clients.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </label>
              {!clients.length&&<p className="text-sm">Najprej dodaj podjetje v zavihku Stranke.</p>}
            </> : <>
              <label className="flex gap-2"><input type="checkbox" checked={!!employeeForm.shared_access} onChange={e=>setEmployeeForm({...employeeForm,shared_access:e.target.checked})}/>Skupni dostop do vseh računov in strank</label>
              <p className="font-semibold text-sm">Dodeljene stranke</p>
              {clients.map(c=><label key={c.id} className="flex gap-2 text-sm"><input type="checkbox" checked={employeeForm.clients.includes(c.id)} onChange={e=>setEmployeeForm({...employeeForm,clients:e.target.checked?[...employeeForm.clients,c.id]:employeeForm.clients.filter((x:number)=>x!==c.id)})}/>{c.name}</label>)}
            </>}
            <button className={btnP} onClick={saveEmployee}>{employeeForm.role==="stranka"?"Shrani dostop stranke":"Shrani uporabnika"}</button>{employeeForm.role==="stranka"&&<a href="/?portal" target="_blank" rel="noopener noreferrer" className="text-sm underline block">Odpri ločen portal za stranke</a>}</div>{employees.filter(e=>(`${e.display_name||""} ${e.email}`.toLowerCase().includes(userSearch.trim().toLowerCase())) && (!userStatus || (userStatus==="recent"?e.recently_active:userStatus==="enabled"?e.active:!e.active))).map(e=><div key={e.id} className={`${card} p-4 flex justify-between items-center`}><div><b>{e.display_name || e.email}</b>{e.role==="stranka"&&e.requested_company&&<p className="text-sm text-slate-500">{e.clients.length ? "Prijavljeno podjetje" : "Čaka na povezavo"} · {e.requested_company}</p>}{e.display_name&&<p className="text-sm text-slate-500">{e.email}</p>}<p className="text-sm text-slate-500">{e.role} · {e.active?"Omogočen":"Deaktiviran"} · {e.shared_access?"Skupni dostop":"Omejen dostop"}</p><p className="text-sm font-medium">Naloženih računov: {list.filter(i=>i.user_id===e.id).length}</p><p className="text-sm mt-1"><span className={e.recently_active?"text-emerald-600 font-medium":"text-slate-500"}>{e.recently_active?"● Nedavno aktiven":"○ Ni nedavne aktivnosti"}</span></p><p className="text-xs text-slate-500">Zadnja prijava: {e.last_login?new Date(e.last_login).toLocaleString("sl-SI"):"Ni zabeležena"}</p><p className="text-xs text-slate-500">Zadnja aktivnost: {e.last_seen?new Date(e.last_seen).toLocaleString("sl-SI"):"Ni zabeležena"}</p>{nameEdit?.id===e.id&&<div className="mt-2 flex flex-wrap gap-2"><input className={inp} aria-label="Ime in priimek" maxLength={120} value={nameEdit.value} onChange={ev=>setNameEdit({id:e.id,value:ev.target.value})}/><button className={btnP} onClick={saveEmployeeName}>Shrani ime</button><button className={btnS} onClick={()=>setNameEdit(null)}>Prekliči</button></div>}</div><div className="flex flex-wrap gap-2"><button className={btnP} onClick={()=>showUserInvoices(e.id)}>Računi</button><button className={btnS} onClick={()=>showUserActivity(e.id)}>Aktivnost</button>{e.role!=="admin"&&e.role!=="stranka"&&e.active&&<button className={btnS} onClick={()=>changeSharedAccess([e.id],!e.shared_access)}>{e.shared_access?"Omeji dostop":"Omogoči skupni dostop"}</button>}<button className={btnS} onClick={()=>setNameEdit({id:e.id,value:e.display_name||""})}>Uredi ime</button>{e.id!==profile.id&&<button className={btnS} onClick={()=>{
              setEmployeeForm({...e,password:""});
              requestAnimationFrame(()=>document.getElementById("account-editor")?.scrollIntoView({block:"start"}));
            }}>{e.role==="stranka"?"Uredi dostop stranke":"Uredi"}</button>}</div></div>)}</section>}
        {tab === "audit" && <section className="space-y-4"><h1 className="text-2xl font-bold">Revizijska sled</h1><select className={inp} value={auditActor} onChange={e=>{setEvents([]);setAuditActor(e.target.value);}}><option value="">Vsi zaposleni</option>{team.map(e=><option key={e.id} value={e.id}>{e.name}</option>)}</select><p className="text-sm text-slate-500">Zadnjih 500 zabeleženih dogodkov za izbrani filter.</p>{!events.length&&<p>Ni zabeleženih dogodkov.</p>}{events.map(e=><div key={e.id} className={`${card} p-4`}><b>{e.action.replaceAll("_"," ")}</b><p className="text-sm text-slate-500">{new Date(e.created+"Z").toLocaleString("sl-SI")} · {e.user_name || `Uporabnik #${e.user_id}`} · račun #{e.invoice_id||"—"}</p><p className="text-xs break-all">{JSON.stringify(e.details)}</p></div>)}</section>}
        {tab === "minimax" && (
          <section className="space-y-6">
            <div><h1 className="text-2xl font-bold tracking-tight">Minimax</h1><p className="text-sm text-slate-500 mt-1">Stanje povezave, pregled prenosov in zgodovina.</p></div>
            <div className={`${card} p-5 flex flex-wrap items-center justify-between gap-4`}>
              <div className="flex items-start gap-3">
                <span className={`mt-1.5 h-2.5 w-2.5 rounded-full ${!dash ? "bg-slate-300" : dash.st.povezano ? "bg-emerald-500 shadow-[0_0_0_4px_rgba(16,185,129,0.2)]" : "bg-amber-500 shadow-[0_0_0_4px_rgba(245,158,11,0.2)]"}`} />
                <div className="space-y-1">
                  <div className="font-semibold">Povezava z Minimaxom</div>
                  <div className="text-sm text-slate-600 dark:text-slate-400">
                    {!dash ? "Preverjam …" : dash.st.povezano ? `Povezano${dash.st.organizacija ? ": " + dash.st.organizacija : ""}` : dash.st.sporocilo || "Ni povezano"}
                  </div>
                  {dash?.st?.sporocilo && dash.st.povezano && <div className="text-sm text-amber-600">{dash.st.sporocilo}</div>}
                  {admin && dash?.st?.povezano && (dash.st.organizacije || []).map((o: any) => (
                    <div key={o.id} className="text-sm text-slate-600 dark:text-slate-400">{o.ime}: <code className="rounded bg-slate-100 px-1.5 py-0.5 dark:bg-slate-800">{o.id}</code></div>))}
                </div>
              </div>
              <button className={btnS} onClick={loadDash}><Ico n="refresh" c="w-4 h-4" />Preveri povezavo</button>
            </div>
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
              {dash && ([["Prepoznani računi", "prepoznani", "file", "text-blue-600 bg-blue-50 dark:bg-blue-500/10 dark:text-blue-300"], ["Prejeti", "prejeti", "download", "text-indigo-600 bg-indigo-50 dark:bg-indigo-500/10 dark:text-indigo-300"],
                ["Izdani", "izdani", "upload", "text-violet-600 bg-violet-50 dark:bg-violet-500/10 dark:text-violet-300"], ["Preneseni osnutki", "knjizeni", "check", "text-emerald-600 bg-emerald-50 dark:bg-emerald-500/10 dark:text-emerald-300"],
                ["Čakajo na potrditev", "cakajo", "refresh", "text-amber-600 bg-amber-50 dark:bg-amber-500/10 dark:text-amber-300"], ["Neuspešni prenosi", "neuspesni", "alert", "text-red-600 bg-red-50 dark:bg-red-500/10 dark:text-red-300"]] as const).map(([l, k, ic, tone]) => (
                <div key={k} className={`${card} p-4 flex items-center gap-4`}>
                  <div className={`grid h-11 w-11 place-items-center rounded-xl ${tone}`}><Ico n={ic} /></div>
                  <div><div className="text-2xl font-bold leading-none tracking-tight">{dash.stats[k]}</div><div className="mt-1 text-xs text-slate-500">{l}</div></div>
                </div>))}
            </div>
            <div className={`${card} overflow-hidden`}>
              <div className="border-b border-slate-200/80 dark:border-slate-800 px-5 py-3.5 font-semibold">Zgodovina prenosov</div>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead><tr className="bg-slate-50 text-left text-[11px] uppercase tracking-wide text-slate-500 dark:bg-slate-800/50"><th className="px-5 py-2.5 font-semibold">Čas</th><th className="px-3 font-semibold">Račun</th><th className="px-3 font-semibold">Stanje</th><th className="px-3 font-semibold">Opomba</th></tr></thead>
                  <tbody>{(dash?.hist || []).map((h: any) => (
                    <tr key={h.id} className="border-t border-slate-100 dark:border-slate-800">
                      <td className="whitespace-nowrap px-5 py-3 text-slate-600 dark:text-slate-400">{new Date(h.cas + "Z").toLocaleString("sl-SI")}</td>
                      <td className="px-3 break-all">{h.racun}</td>
                      <td className="px-3"><Chip s={h.status === "ok" ? "Osnutek v Minimaxu" : "Napaka"} /></td>
                      <td className="px-3 break-words text-slate-600 dark:text-slate-400">{h.napaka || (h.minimax_id ? `Minimax ID ${h.minimax_id}` : "")}</td></tr>))}
                  </tbody>
                </table>
                {dash && !dash.hist.length && <p className="px-5 py-8 text-center text-sm text-slate-500">Prenosov še ni.</p>}
              </div>
            </div>
          </section>)}

        {tab === "racuni" && (<>
          <div className={`${card} p-4 grid sm:grid-cols-3 gap-3`}><input className={inp} placeholder="Išči račun, kupca, dobavitelja" value={search} onChange={e=>setSearch(e.target.value)}/><select className={inp} value={clientId} onChange={e=>setClientId(e.target.value)}><option value="">Vse stranke / samodejni predlog</option>{clients.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select><select className={inp} value={statusFilter} onChange={e=>setStatusFilter(e.target.value)}><option value="">Vsi statusi</option>{Array.from(new Set(list.map(i=>i.stanje))).map(x=><option key={x}>{x}</option>)}</select><input className={inp} type="month" value={month} onChange={e=>setMonth(e.target.value)}/><select className={inp} value={employeeFilter} onChange={e=>setEmployeeFilter(e.target.value)}><option value="">Vsi zaposleni</option>{team.map(e=><option key={e.id} value={e.id}>{e.name}</option>)}</select><select aria-label="Vrsta računa" className={inp} value={kindFilter} onChange={e=>setKindFilter(e.target.value)}><option value="">Vse vrste računov</option><option value="prejeti">Prejeti</option><option value="izdani">Izdani</option><option value="dokument">Drugi dokumenti</option><option value="bancni_izpisek">Bančni izpiski</option><option value="neznano">Nejasna vrsta</option><option value="neznan">Nerazvrščeni</option></select><button className={btnS} onClick={downloadCsv}>Izvoz Excel (.xlsx)</button></div>
          <div><h1 className="text-2xl font-bold tracking-tight">Računi</h1><p className="text-sm text-slate-500 mt-1">Naložite račun, preverite podatke in ga prenesite v Minimax.</p></div>
          <section
            onDragOver={e => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)}
            onDrop={e => { e.preventDefault(); setOver(false); upload(e.dataTransfer.files); }}
            className={`${card} border-2 border-dashed p-8 text-center transition ${over ? "border-blue-500 bg-blue-50/60 dark:bg-blue-500/5" : "border-slate-300 dark:border-slate-700"}`}>
            <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-blue-50 text-blue-600 dark:bg-blue-500/10 dark:text-blue-300"><Ico n="upload" c="w-7 h-7" /></div>
            <p className="mt-4 font-semibold">{batchActive ? "Branje računov …" : "Povlecite račune sem ali jih izberite"}</p>
            <p className="mt-1 text-sm text-slate-500">Do {MAX_BATCH} datotek naenkrat · PDF, JPG, PNG ali WEBP · do 50 MB na datoteko</p>
            <div className="mt-5 flex flex-wrap justify-center gap-2">
              <label className={btnP}><Ico n="file" c="w-4 h-4" />Izberi datoteke<input hidden type="file" multiple accept="application/pdf,image/*" disabled={batchActive || !canEdit} onChange={e => { upload(e.currentTarget.files); e.currentTarget.value = ""; }} /></label>
              <label className={btnS}><Ico n="camera" c="w-4 h-4" />Fotografiraj<input hidden type="file" accept="image/*" capture="environment" disabled={batchActive || !canEdit} onChange={e => { upload(e.currentTarget.files); e.currentTarget.value = ""; }} /></label>
            </div>
            {canEdit&&<MultiPageScan key={tok} disabled={batchActive||!canEdit} onPDF={pdf=>{if(localStorage.getItem("tok")===tok&&!processing.current)upload([pdf]);}}/>}
            <label className="mt-4 inline-flex items-center gap-2 text-sm"><input type="checkbox" checked={backgroundOCR} disabled={batchActive} onChange={e=>setBackgroundOCR(e.target.checked)}/> OCR na strežniku po nalaganju</label>
            {backgroundOCR&&<p className="text-xs text-slate-500 mt-1">Ko so vsi dokumenti sprejeti, lahko zapreš brskalnik. Rezultati se prikažejo v seznamu računov.</p>}
            {batch.length > 0 && <div className="mt-4 text-sm">
              <p role="status">{backgroundOCR ? "Sprejetih na strežnik" : "Prebranih"} {batch.filter(item => item.state === "done").length} od {batch.length}
                {batchActive && " · Med nalaganjem pustite zavihek odprt."}</p>
              {batch.map((item, index) => item.state === "failed" && <div key={index} className="mt-2">
                <span>{item.file.name} — {item.error}</span>{" "}
                <button className={btnS} disabled={batchActive || !canEdit} onClick={() => processBatch(batch, [index])}>Poskusi ponovno</button>
              </div>)}
            </div>}
          </section>

          <div className="grid items-start gap-6 lg:grid-cols-[16rem_1fr]">
            <div className="min-w-0 space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <button type="button" className={btnS} disabled={busy || downloading || !filtered.length} onClick={toggleVisibleDocuments}>
                  {allVisibleChecked ? "Odstrani vse kljukice" : "Izberi vse dokumente"}
                </button>
                <button type="button" className={btnP} disabled={busy || downloading || !selectedDocuments.length} onClick={downloadSelected}>
                <Ico n="download" c="w-4 h-4" />{downloading ? "Pripravljam ZIP …" : `Prenesi izbrane dokumente (${selectedDocuments.length})`}
                </button>
                {canApprove && <button type="button" className={`${btnS} text-red-700 dark:text-red-400`} disabled={busy || downloading || batchActive || !selectedDocuments.length} onClick={deleteSelected}>
                  Trajno izbriši izbrane
                </button>}
              </div>
            <ul className="space-y-2">
              {!filtered.length && <li className={`${card} p-6 text-center text-sm text-slate-500`}>Za izbrane filtre ni računov.</li>}
              {filtered.map(i => (
                <li key={i.id} className="flex items-center gap-2"><input type="checkbox" className="h-5 w-5 shrink-0" aria-label={`Izberi dokument ${i.filename} (#${i.id})`} checked={checked.has(i.id)} disabled={busy || downloading} onChange={e => {
                  const selected = e.currentTarget.checked;
                  setChecked(previous => {
                    const next = new Set(previous);
                    if (selected) next.add(i.id); else next.delete(i.id);
                    return next;
                  });
                }} /><button onClick={() => pick(i)} className={`flex w-full items-center gap-3 rounded-2xl border bg-white p-3.5 text-left shadow-sm transition hover:shadow dark:bg-slate-900 ${sel?.id === i.id ? "border-blue-500 ring-2 ring-blue-500/20" : "border-slate-200/80 dark:border-slate-800"}`}>
                  <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-slate-100 text-sm font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-300">{ini(get(i.data, "dobavitelj.naziv"))}</div>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-semibold">{get(i.data, "dobavitelj.naziv") || i.filename}</div>
                    <div className="mt-0.5 flex items-center justify-between gap-2 text-xs text-slate-500"><span className="truncate">{get(i.data, "stevilka_racuna") || "brez številke"}</span><span className="font-medium text-slate-700 dark:text-slate-300">{eur(get(i.data, "skupaj_bruto"))}</span></div>
                    <p className="text-xs text-slate-500 mt-1">Naložil: {i.user_name||`Uporabnik #${i.user_id}`}</p>{!i.client_id&&i.suggested_client&&<p className="text-xs text-blue-700 dark:text-blue-300">Predlog stranke: {i.suggested_client.name}</p>}<div className="mt-2"><Chip s={i.stanje} /></div>
                  </div>
                </button></li>))}
            </ul>
            </div>

            {sel ? (
              <section className={`${card} space-y-5 p-5 sm:p-6`}>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0"><h2 className="text-lg font-bold tracking-tight">{get(d, "dobavitelj.naziv") || typeNames[documentKind]}</h2><p className="mt-0.5 break-all text-xs text-slate-500">{sel.filename} · Naložil: {sel.user_name||`Uporabnik #${sel.user_id}`}</p></div>
                  <Chip s={sel.stanje} />
                </div>
                {stale&&<div className="rounded-xl bg-amber-50 p-3 text-amber-800 text-sm">Sodelavec je medtem spremenil račun. Tvoje spremembe niso prepisane. <button className={btnS} onClick={()=>{if(latest&&(!dirty||window.confirm("Zavrzi svoje neshranjene spremembe in naloži trenutno verzijo?"))){setDirty(false);setSel(latest);setPrev(null);}}}>Naloži zadnjo verzijo</button></div>}
                {duplicates.length>0&&<div role="status" className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
                  <strong>Možen dvojnik</strong>
                  <p>Isti dobavitelj in številka računa sta tudi na: {duplicates.map(item=>`#${item.id} ${item.filename}${item.status==="arhiviran"?" (arhiviran)":""}`).join(", ")}.</p>
                </div>}
                {sel.napaka && <div className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700 dark:bg-red-500/10 dark:text-red-300">Zadnja napaka: {sel.napaka}</div>}
                {sel.warnings.length > 0 && (
                  <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
                    <div className="mb-1 flex items-center gap-2 font-semibold"><Ico n="alert" c="w-4 h-4" />Za pregled</div>
                    <ul className="list-disc space-y-0.5 pl-5">{sel.warnings.map(w => <li key={w}>{w}</li>)}</ul>
                  </div>)}
                {canEdit && !sel.client_id && !locked && !dirty && suggestion && suggestion.invoiceId===sel.id && <div className="rounded-lg border border-blue-200 bg-blue-50 text-blue-900 p-3 space-y-2"><p className="font-semibold">Predlagana poslovna stranka: {suggestion.name}</p><p className="text-sm">Davčna številka: {suggestion.tax}. Pred dodelitvijo preveri original in kupca/dobavitelja.</p><button className={btnP} disabled={busy} onClick={async()=>{if(!window.confirm("Potrjuješ dodelitev dokumenta tej stranki?"))return;setBusy(true);try{const result=await (await jpost(`/invoices/${sel.id}/assign`,{client_id:suggestion.id,revision:sel.revision})).json();setSel(result);setSuggestion(null);await load();}catch(e:any){setMsg(e.message);}finally{setBusy(false);}}}>Potrdi predlagano stranko</button></div>}
                {admin && !sel.client_id && !locked && clients.length>0 && <select className={inp} defaultValue="" onChange={async e=>{if(!e.target.value)return;try{setSel(await (await jpost(`/invoices/${sel.id}/assign`,{client_id:Number(e.target.value),revision:sel.revision})).json());await load();}catch(e:any){setMsg(e.message);}}}><option value="">Dodeli obstoječi račun poslovni stranki</option>{clients.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select>}
                {documentKind==="racun"&&canApprove&&sel.client_id&&<div className="rounded-lg border border-slate-200 p-3 space-y-2 dark:border-slate-700"><label className={lbl}>Interni predlog konta (ni knjiženje)</label><input className={inp} inputMode="numeric" maxLength={12} value={String(d.interni_konto||"")} disabled={locked||busy} onChange={e=>{setDirty(true);setSel({...sel,data:set(d,"interni_konto",e.target.value.replace(/[^0-9]/g,""))});setPrev(null);}}/><p className="text-xs text-slate-500">Ročni računovodski predlog za ta račun. Ne pošilja se v Minimax.</p></div>}
                {documentKind==="racun"&&canEdit&&!locked&&hints.some(h=>h.invoiceId===sel.id&&h.revision===sel.revision)&&<div className="rounded-lg border border-blue-200 p-3 space-y-2"><h3 className="font-semibold">Predlogi iz potrjenih računov istega dobavitelja</h3><p className="text-xs text-slate-500">Predlog ni dokaz za trenutni račun. Preveri original; nič se ne spremeni samodejno.</p>{hints.filter(h=>h.invoiceId===sel.id&&h.revision===sel.revision&&(h.field!=="interni_konto"||canApprove)).map(h=><div key={h.field} className="flex flex-wrap gap-2 items-center text-sm"><span>{FIELDS.find(([p])=>p===h.field)?.[1]||"Interni konto"}: <b>{h.value}</b> · {h.samples} potrjenih računov</span><button className={btnS} disabled={busy} onClick={()=>{setSel({...sel,data:set(d,h.field,h.value)});setDirty(true);setPrev(null);setHints(old=>old.filter(x=>x.field!==h.field));}}>Uporabi predlog</button></div>)}</div>}
                <label className="block max-w-xs">Vrsta dokumenta
                  <select className={inp} value={documentKind} disabled={locked||busy} onChange={e=>{
                    setSel({...sel,data:{...d,vrsta_dokumenta:e.target.value}});
                    setDirty(true);setPrev(null);
                  }}>{Object.entries(typeNames).map(([key,label])=><option key={key} value={key}>{label}</option>)}</select>
                </label>
                <div className="grid gap-4 xl:grid-cols-2 items-start">
                {docUrl&&<div className="rounded-xl overflow-hidden border border-slate-200"><p className="p-2 text-sm font-semibold">Originalni dokument</p>{sel.mime==="application/pdf"?<iframe title="Originalni račun" src={docUrl} className="w-full h-[620px]"/>:<img src={docUrl} alt="Originalni račun" className="max-h-[450px] w-full object-contain"/>}</div>}
                {documentKind==="racun"&&<div className="grid gap-4 sm:grid-cols-2">
                  {FIELDS.map(([p, l]) => (
                    <div key={p}><label className={lbl}>{l}</label>
                      <input className={inp} value={String(get(d, p))} disabled={locked||busy} onChange={e => {setDirty(true);setPrev(null);setSel({ ...sel, data: set(sel.data, p, e.target.value) });}} />{d.ocr_polja?.[p]&&<p className="text-xs text-slate-500">AI ocena: {d.ocr_polja[p].zaupanje} · stran {d.ocr_polja[p].stran||"?"}{d.ocr_polja[p].izvor && <span className="block break-words">Vir po oceni AI: {String(d.ocr_polja[p].izvor)}</span>}</p>}</div>))}
                </div>}
                </div>
                {documentKind==="racun"&&<>
                <div className="grid gap-3 rounded-2xl bg-slate-50 p-4 dark:bg-slate-800/50 sm:grid-cols-3">
                  {AMOUNTS.map(([p, l]) => (
                    <div key={p}><label className={lbl}>{l}</label>
                      <input className={`${inp} font-semibold tabular-nums`} value={String(get(d, p))} disabled={locked||busy} onChange={e => {setDirty(true);setPrev(null);setSel({ ...sel, data: set(sel.data, p, e.target.value) });}} /></div>))}
                </div>
                {[["ddv_razclenitev",["stopnja","osnova","ddv"]],["postavke",["opis","kolicina","cena","znesek","ddv_stopnja"]]].map(([key,fields])=>{const k=key as string;const fs=fields as string[];return <div key={k} className="space-y-2"><h3 className="font-bold">{k==="postavke"?"Postavke računa":"Razčlenitev DDV"}</h3>{(d[k]||[]).map((r:any,n:number)=><div key={n} className="grid sm:grid-cols-2 gap-2 border rounded-xl p-2">{fs.map(f=><label key={f} className="text-xs">{f}<input className={inp} disabled={locked||busy} value={r[f]??""} onChange={e=>{const a=structuredClone(d[k]);a[n][f]=e.target.value;setDirty(true);setSel({...sel,data:{...d,[k]:a}});setPrev(null);}}/></label>)}{!locked&&<button className={btnS} onClick={()=>{setDirty(true);setSel({...sel,data:{...d,[k]:d[k].filter((_:any,j:number)=>j!==n)}});setPrev(null);}}>Odstrani vrstico</button>}</div>)}{!locked&&<button className={btnS} onClick={()=>{setDirty(true);setSel({...sel,data:{...d,[k]:[...(d[k]||[]),{}]}});setPrev(null);}}>Dodaj vrstico</button>}</div>;})}
                </>}
                {documentKind==="bancni_izpisek"&&<StatementEditor value={d.izpisek} disabled={locked||busy} onChange={value=>{
                  setDirty(true);setSel({...sel,data:{...d,izpisek:value}});
                }}/>}
                <div className="flex flex-wrap gap-2 border-t border-slate-100 pt-4 dark:border-slate-800">
                  <button className={btnS} disabled={locked||busy} onClick={() => save(false).catch(e => setMsg(e.message))}><Ico n="save" c="w-4 h-4" />Shrani</button>
                  {documentKind==="racun" && !locked && canApprove && <button className={btnP} disabled={busy} onClick={openPreview}><Ico n="send" c="w-4 h-4" />Pregled pred prenosom v Minimax</button>}
                  {!locked&&<button className={btnS} disabled={busy} onClick={()=>{if(window.confirm("Ponovni OCR prepiše trenutne podatke. Nadaljujem?"))invoiceAction("retry");}}>Ponovni OCR</button>}
                  {documentKind==="racun"&&!locked&&canApprove&&<button className={btnS} onClick={()=>{if(window.confirm("Potrjujem pregled originala, podatkov in opozoril."))save(true).catch(e=>setMsg(e.message));}}>Potrdi račun</button>}
                  <button className={btnS} disabled={dirty} onClick={()=>exportZip().catch(e=>setMsg(e.message))}><Ico n="download" c="w-4 h-4" />{documentKind==="dokument"?"Prenesi PDF":"Izvozi PDF in XML"}</button>
                  {canApprove&&sel.status==="arhiviran"?<button className={btnS} onClick={()=>invoiceAction("restore")}>Obnovi</button>:canApprove&&<button className="ml-auto inline-flex items-center gap-2 rounded-xl px-3 py-2.5 text-sm font-medium text-red-600 hover:bg-red-50 dark:hover:bg-red-500/10" onClick={()=>remove().catch(e=>setMsg(e.message))}><Ico n="trash" c="w-4 h-4" />Arhiviraj</button>}
                </div>

                {prev && (
                  <div className="space-y-4 rounded-2xl border border-indigo-200 bg-indigo-50/50 p-5 dark:border-indigo-500/30 dark:bg-indigo-500/5">
                    <div className="flex items-center gap-2 font-semibold"><Ico n="link" c="w-5 h-5 text-indigo-600" />Pregled pred prenosom</div>
                    <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
                      {([["Vrsta računa", prev.vrsta], ["Dobavitelj", get(d, "dobavitelj.naziv")], ["Številka", get(d, "stevilka_racuna")],
                        ["Datum / zapadlost", `${get(d, "datum_racuna")} / ${get(d, "datum_zapadlosti") || "—"}`], ["Neto", eur(get(d, "skupaj_neto"))],
                        ["DDV", eur(get(d, "skupaj_ddv"))], ["Skupaj", eur(get(d, "skupaj_bruto"))],
                        ["Stranka v Minimaxu", stranka?.customer ? `najdena (${stranka.customer.Name})` : stranka ? "ni najdena" : "—"]] as [string, string][]).map(([k, v]) => (
                        <div key={k} className="flex justify-between gap-3 border-b border-indigo-100 py-1.5 dark:border-indigo-500/10"><dt className="text-slate-500">{k}</dt><dd className="text-right font-medium">{v}</dd></div>))}
                    </dl>
                    {prev.akcija && <p className="text-sm text-slate-700 dark:text-slate-300">Predvidena akcija: {prev.akcija}</p>}
                    {prev.podvojen && <div className="flex gap-2 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700 dark:bg-red-500/10 dark:text-red-300"><Ico n="alert" c="w-4 h-4 mt-0.5 shrink-0" />{prev.podvojen}</div>}
                    {prev.opozorila?.map((o: string) => <div key={o} className="flex gap-2 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-800 dark:bg-amber-500/10 dark:text-amber-200"><Ico n="alert" c="w-4 h-4 mt-0.5 shrink-0" />{o}</div>)}
                    {needPartner && !blocked && (
                      <div className="space-y-2">
                        {(stranka?.kandidati || []).map((c: any) => (
                          <label key={c.CustomerId} className={`flex cursor-pointer items-start gap-3 rounded-xl border bg-white p-3 text-sm dark:bg-slate-900 ${choice.id === c.CustomerId ? "border-blue-500 ring-2 ring-blue-500/20" : "border-slate-200 dark:border-slate-700"}`}>
                            <input type="radio" name="st" className="mt-1" checked={choice.id === c.CustomerId} onChange={() => setChoice({ create: false, id: c.CustomerId })} />
                            <span>Uporabi obstoječo: <b>{c.Name}</b> <span className="text-slate-500">({c.TaxNumber || "brez dav. št."}, {c.City})</span></span></label>))}
                        <label className={`flex cursor-pointer items-start gap-3 rounded-xl border bg-white p-3 text-sm dark:bg-slate-900 ${choice.create ? "border-blue-500 ring-2 ring-blue-500/20" : "border-slate-200 dark:border-slate-700"}`}>
                          <input type="radio" name="st" className="mt-1" checked={choice.create} onChange={() => setChoice({ create: true, id: null })} />
                          <span>Ustvari novo stranko v Minimaxu <span className="text-slate-500">(po davčni številki)</span></span></label>
                      </div>)}
                    <p className="text-xs text-slate-500">Račun se v Minimaxu ustvari kot osnutek. Vrstice, konte in DDV nastavitve dopolni računovodja.</p>
                    <div className="flex flex-wrap gap-2">
                      <button className={btnP} disabled={!canPush || busy} onClick={push}><Ico n="check" c="w-4 h-4" />Potrdi in prenesi osnutek</button>
                      <button className={btnS} onClick={() => setPrev(null)}>Uredi podatke</button>
                    </div>
                  </div>)}
              </section>
            ) : (
              <section className={`${card} hidden place-items-center p-12 text-center text-sm text-slate-500 lg:grid`}>
                <div><div className="mx-auto mb-3 grid h-12 w-12 place-items-center rounded-2xl bg-slate-100 text-slate-400 dark:bg-slate-800"><Ico n="file" /></div>Izberite račun s seznama, da vidite podrobnosti.</div>
              </section>)}
          </div>
        </>)}
      </main>
      <Footer />
    </div>);
}
